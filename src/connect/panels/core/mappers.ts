import type { Alert, EntityBase, EntityStatus, PolicyName, Snapshot } from '../../../api/types';
import type { ClockSlice } from '../../../app/store';
import { coreCopy } from '../../../config/copy/core.en';
import { runtimeConfig } from '../../../config/runtime.config';
import type { EntityCardData, EntityCardProps, EntityTelemetryField } from '../../../ui/panels/core/entity-card/EntityCard';
import type { EventDockItem, EventDockProps } from '../../../ui/panels/core/event-dock/EventDock';
import type {
  IntegrityFlaggedTx,
  IntegrityPanelProps,
  LedgerBlockItem,
  TrustLeaderboardRow,
} from '../../../ui/panels/core/integrity/IntegrityPanel';
import type { ThreatAlert, ThreatHotspot, ThreatPanelProps } from '../../../ui/panels/core/threat-oracle/ThreatPanel';
import type { TimelineEventMarker, TimelineLanePoint, TimelineProps } from '../../../ui/panels/core/timeline/Timeline';
import type { TopBarKpi, TopBarProps, TopBarSpeed } from '../../../ui/panels/core/top-bar/TopBar';
import type { OutpostWaterRow, WaterPanelProps } from '../../../ui/panels/core/water-ledger/WaterPanel';

type CoreStatus = 'ok' | 'degraded' | 'quarantined' | 'lost';

function toCoreStatus(status: EntityStatus): CoreStatus {
  return status === 'offline' ? 'degraded' : status;
}
const TICK_MINUTES = runtimeConfig.tickMinutes;
const HISTORY_WINDOW = 16;

function toSpeed(speed: number): TopBarSpeed {
  if (speed >= 8) return 8;
  if (speed >= 4) return 4;
  if (speed >= 2) return 2;
  return 1;
}

function entityLabel(frame: Snapshot | null, entityId: string | null): string {
  if (!entityId) return '';
  const entity = frame?.entities.find((item) => item.id === entityId);
  return entity ? entity.name : entityId;
}

export function mapTopBarProps(
  frame: Snapshot | null,
  clock: ClockSlice,
  policy: PolicyName,
  role: string,
  fallbackTick: number,
  isMock: boolean,
): Omit<TopBarProps, 'onTogglePlay' | 'onSpeedChange' | 'onPolicyChange' | 'actionsSlot' | 'testId' | 'tickTestId'> {
  if (!frame) {
    return {
      missionHealth: 100,
      kpis: [
        { id: 'spice', label: coreCopy.core.topBar.spiceLabel, value: '0t', tone: 'spice' },
        { id: 'harvesters', label: coreCopy.core.topBar.harvestersLabel, value: '0/0', tone: 'trust' },
        { id: 'waterMin', label: coreCopy.core.topBar.waterMinLabel, value: '0%', tone: 'water' },
        { id: 'flagged', label: coreCopy.core.topBar.flaggedLabel, value: 0, tone: 'neutral' },
      ],
      simTime: clock.simTime,
      tick: fallbackTick,
      speed: toSpeed(clock.speed),
      playing: clock.playing,
      policy,
      role,
      isMock,
    };
  }

  const harvesters = frame.entities.filter((e) => e.kind === 'harvester');
  const activeHarvesters = harvesters.filter((e) => e.status !== 'lost').length;
  const outposts = frame.entities.filter((e) => e.kind === 'outpost');
  const minWaterPct =
    outposts.length > 0
      ? Math.round(
          Math.min(
            ...outposts.map((o) => ((o.tank_l ?? 0) / Math.max(1, o.cap_l ?? 1)) * 100),
          ),
        )
      : 0;

  const kpis: TopBarKpi[] = [
    {
      id: 'spice',
      label: coreCopy.core.topBar.spiceLabel,
      value: `${frame.kpis.spice_delivered_t.toFixed(1)}${coreCopy.core.common.tonnesSuffix}`,
      tone: 'spice',
    },
    {
      id: 'harvesters',
      label: coreCopy.core.topBar.harvestersLabel,
      value: `${activeHarvesters}/${harvesters.length}`,
      tone: activeHarvesters === harvesters.length ? 'trust' : 'threat',
    },
    {
      id: 'waterMin',
      label: coreCopy.core.topBar.waterMinLabel,
      value: `${minWaterPct}${coreCopy.core.common.percentSuffix}`,
      tone: minWaterPct < 20 ? 'threat' : minWaterPct < 35 ? 'warn' : 'water',
    },
    {
      id: 'flagged',
      label: coreCopy.core.topBar.flaggedLabel,
      value: frame.kpis.flagged,
      tone: frame.kpis.flagged > 0 ? 'warn' : 'neutral',
    },
  ];

  return {
    missionHealth: frame.kpis.mission_health,
    kpis,
    simTime: clock.simTime,
    tick: frame.tick,
    speed: toSpeed(clock.speed),
    playing: clock.playing,
    policy: frame.policy as import('../../../ui/panels/core/top-bar/TopBar').TopBarPolicy,
    role,
    isMock,
  };
}

export function mapThreatPanelProps(
  frame: Snapshot | null,
  showUpperBound: boolean,
  selectedHotspotId: string | null,
  isMock: boolean,
): Omit<ThreatPanelProps, 'onToggleCalibration' | 'onSelectHotspot' | 'testId'> & {
  hotspotCells: Record<string, [number, number]>;
} {
  if (!frame) {
    return {
      hotspots: [],
      storm: { active: false, etaMinutes: null },
      calibrated: !showUpperBound,
      selectedHotspotId,
      alerts: [],
      isMock,
      upperBound: true,
      hotspotCells: {},
    };
  }

  const hotspotCells: Record<string, [number, number]> = {};
  const hotspots: ThreatHotspot[] = frame.hotspots.map((hs, idx) => {
    const id = `hotspot-${idx}-${hs.cell[0]}-${hs.cell[1]}`;
    hotspotCells[id] = [hs.cell[0], hs.cell[1]];
    return {
      id,
      cellLabel: hs.label ?? `C${hs.cell[0]}:${hs.cell[1]}`,
      probability: hs.p,
      etaMinutes: hs.eta_ticks * TICK_MINUTES,
      drivers: hs.drivers,
      score: 0,
    };
  });

  const stormEvent = frame.active_events.find((ev) => ev.type === 'storm_front');
  const stormEta = stormEvent
    ? Math.max(0, (stormEvent.end - frame.tick) * TICK_MINUTES)
    : null;

  const alerts: ThreatAlert[] = frame.alerts.slice(0, 4).map((alert) => ({
    id: alert.id,
    severity: alert.severity,
    text: alert.text,
  }));

  return {
    hotspots,
    storm: {
      active: Boolean(stormEvent),
      etaMinutes: stormEta,
      heading: typeof stormEvent?.params.edge === 'string' ? stormEvent.params.edge : undefined,
    },
    calibrated: !showUpperBound,
    selectedHotspotId,
    alerts,
    isMock,
    hotspotCells,
  };
}

export function mapWaterPanelProps(
  frame: Snapshot | null,
  selectedEntityId: string | null,
  isMock: boolean,
): Omit<WaterPanelProps, 'onSelectOutpost' | 'testId'> {
  if (!frame) {
    return {
      outposts: [],
      selectedOutpostId: selectedEntityId,
      isMock,
    };
  }

  const outposts: OutpostWaterRow[] = frame.entities
    .filter((entity) => entity.kind === 'outpost')
    .map((entity) => ({
      id: entity.id,
      label: entity.name,
      tankKl: entity.tank_l ?? 0,
      capacityKl: entity.cap_l ?? 1000,
      p10: entity.forecast?.p10 ?? 0.5,
      p50: entity.forecast?.p50 ?? 0.5,
      p90: entity.forecast?.p90 ?? 0.5,
      shortage: entity.shortage ?? false,
    }));

  return {
    outposts,
    selectedOutpostId: selectedEntityId,
    isMock,
  };
}

export interface IntegrityMappedResult
  extends Omit<IntegrityPanelProps, 'onSelectBlock' | 'onSelectEntity' | 'testId'> {
  activeAlerts: readonly Alert[];
}

function collectEntityTrustHistory(
  frames: readonly Snapshot[],
  currentTick: number,
  entityId: string,
  currentTrust: number,
): number[] {
  if (frames.length === 0) return [currentTrust];
  const endIdx = Math.min(frames.length - 1, currentTick);
  const startIdx = Math.max(0, endIdx - HISTORY_WINDOW + 1);
  const series: number[] = [];
  for (let i = startIdx; i <= endIdx; i += 1) {
    const f = frames[i];
    const entity = f?.entities.find((e) => e.id === entityId);
    if (entity) series.push(entity.trust);
  }
  return series.length > 0 ? series : [currentTrust];
}

function isIntegrityAlert(alert: Alert): boolean {
  const lower = `${alert.id} ${alert.text}`.toLowerCase();
  return (
    lower.includes('spoof') ||
    lower.includes('ledger') ||
    lower.includes('tamper') ||
    lower.includes('fraud') ||
    lower.includes('flagged') ||
    lower.includes('quarantined')
  );
}

export function mapIntegrityPanelProps(
  frame: Snapshot | null,
  frames: readonly Snapshot[],
  isMock: boolean,
): IntegrityMappedResult {
  if (!frame) {
    return {
      blocks: [],
      headHash: '',
      firstBadIndex: null,
      flaggedTransactions: [],
      leaderboard: [],
      breakAlert: null,
      isMock,
      activeAlerts: [],
    };
  }

  const blocks: LedgerBlockItem[] =
    frame.chain.length > 0
      ? frame.chain.slice(-10).map((block) => ({ index: block.index, hash: block.hash }))
      : [];
  if (blocks.length === 0 && frames.length > 0) {
    const endIdx = Math.min(frames.length - 1, frame.ledger_head.index);
    const startIdx = Math.max(0, endIdx - 9);
    for (let i = startIdx; i <= endIdx; i += 1) {
      const f = frames[i];
      if (f) {
        blocks.push({ index: f.ledger_head.index, hash: f.ledger_head.hash });
      }
    }
  } else if (blocks.length === 0) {
    blocks.push({ index: frame.ledger_head.index, hash: frame.ledger_head.hash });
  }

  if (
    frame.ledger_head.first_bad !== null &&
    !blocks.some((b) => b.index === frame.ledger_head.first_bad)
  ) {
    const badFrame = frames[frame.ledger_head.first_bad];
    blocks.unshift({
      index: frame.ledger_head.first_bad,
      hash: badFrame?.ledger_head.hash ?? frame.ledger_head.hash,
    });
    blocks.sort((a, b) => a.index - b.index);
  }

  const flaggedTransactions: IntegrityFlaggedTx[] = frame.flagged_tx.slice(0, 6).map((tx) => ({
    id: tx.id,
    entityLabel:
      entityLabel(frame, tx.from_id) ||
      entityLabel(frame, tx.to_id) ||
      `${tx.from_id ?? tx.to_id ?? ''}`,
    score: tx.score,
    reasons: tx.reasons,
    tick: tx.tick,
    amountSolari: tx.amount_solari,
  }));

  const integrityAlerts = frame.alerts.filter(isIntegrityAlert);
  const breakAlert =
    integrityAlerts.find((a) => a.id.includes('tamper') || a.text.toLowerCase().includes('ledger break'))?.text ??
    integrityAlerts.find(
      (a) =>
        a.id.includes('spoof') ||
        a.text.toLowerCase().includes('spoof') ||
        a.text.toLowerCase().includes('flagged'),
    )?.text ??
    null;

  const rankedEntities = [...frame.entities]
    .filter((e) => e.kind === 'vendor' || e.kind === 'sensor' || e.kind === 'harvester')
    .sort((a, b) => a.trust - b.trust)
    .slice(0, 5);

  const leaderboard: TrustLeaderboardRow[] = rankedEntities.map((entity) => ({
    id: entity.id,
    label: entityLabel(frame, entity.id) || entity.name,
    trust: entity.trust,
    status: toCoreStatus(entity.status),
    history: collectEntityTrustHistory(frames, frame.tick, entity.id, entity.trust),
  }));

  return {
    blocks,
    headHash: frame.ledger_head.hash,
    firstBadIndex: frame.ledger_head.first_bad,
    flaggedTransactions,
    leaderboard,
    breakAlert,
    isMock,
    activeAlerts: integrityAlerts,
  };
}

export interface TimelineMappedResult
  extends Omit<TimelineProps, 'onSeek' | 'onTogglePlay' | 'onStepBack' | 'onStepForward' | 'onSelectMarker' | 'testId'> {
  markerMeta: Record<string, { tick: number; entityId: string | null }>;
}

export function mapTimelineProps(
  frame: Snapshot | null,
  frames: readonly Snapshot[],
  clock: ClockSlice,
  fallbackTick: number,
  isMock: boolean,
): TimelineMappedResult {
  const markerMeta: Record<string, { tick: number; entityId: string | null }> = {};
  const markers: TimelineEventMarker[] = [];
  const seenTicks = new Set<string>();

  if (frames.length > 0) {
    for (const f of frames) {
      for (const alert of f.alerts) {
        if (alert.tick === f.tick && !seenTicks.has(alert.id)) {
          seenTicks.add(alert.id);
          markers.push({
            id: alert.id,
            tick: alert.tick,
            label: alert.text,
            severity: alert.severity,
          });
          markerMeta[alert.id] = { tick: alert.tick, entityId: alert.entity_id };
        }
      }
    }
  } else if (frame) {
    for (const alert of frame.alerts) {
      markers.push({
        id: alert.id,
        tick: alert.tick,
        label: alert.text,
        severity: alert.severity,
      });
      markerMeta[alert.id] = { tick: alert.tick, entityId: alert.entity_id };
    }
  }

  const currentTick = frame?.tick ?? fallbackTick;
  const lane: TimelineLanePoint[] = [];
  if (frames.length > 0) {
    const stride = Math.max(1, Math.floor(frames.length / 48));
    for (let i = 0; i < frames.length; i += stride) {
      const f = frames[i];
      if (!f) continue;
      const peakRisk = f.hotspots[0]?.p ?? 0.2;
      lane.push({
        tick: f.tick,
        forecast: peakRisk,
        actual:
          f.tick <= currentTick
            ? Math.max(0, Math.min(1, peakRisk * 0.94 + (f.kpis.harvesters_lost > 0 ? 0.12 : 0)))
            : null,
      });
    }
  }

  return {
    minTick: clock.minTick,
    maxTick: Math.max(clock.maxTick, frames.length > 0 ? frames.length : currentTick),
    currentTick,
    playing: clock.playing,
    markers: markers.slice(0, 8),
    lane,
    isMock,
    markerMeta,
  };
}

export function mapEventDockProps(isTapeMode: boolean, isMock: boolean): Omit<EventDockProps, 'onInject' | 'testId'> {
  const events: EventDockItem[] = [
    {
      type: 'storm_front',
      label: coreCopy.core.eventDock.events.storm_front,
      shortcutAction: 'injectStorm',
      icon: 'alert-triangle',
      tone: 'warn',
      cooldownTicks: 0,
      maxCooldownTicks: 12,
    },
    {
      type: 'worm_surge',
      label: coreCopy.core.eventDock.events.worm_surge,
      shortcutAction: 'injectWorm',
      icon: 'activity',
      tone: 'threat',
      cooldownTicks: 0,
      maxCooldownTicks: 10,
    },
    {
      type: 'fraud_burst',
      label: coreCopy.core.eventDock.events.fraud_burst,
      shortcutAction: 'injectFraud',
      icon: 'spice',
      tone: 'spice',
      cooldownTicks: 0,
      maxCooldownTicks: 10,
    },
    {
      type: 'sensor_spoof',
      label: coreCopy.core.eventDock.events.sensor_spoof,
      shortcutAction: 'injectSpoof',
      icon: 'layers',
      tone: 'warn',
      cooldownTicks: 0,
      maxCooldownTicks: 8,
    },
    {
      type: 'ledger_tamper',
      label: coreCopy.core.eventDock.events.ledger_tamper,
      shortcutAction: 'injectTamper',
      icon: 'shield-x',
      tone: 'threat',
      cooldownTicks: 0,
      maxCooldownTicks: 16,
    },
  ];

  return {
    events,
    disabled: isTapeMode,
    disabledReason: coreCopy.core.eventDock.disabledTapeHint,
    isMock,
  };
}

function buildTelemetry(entity: EntityBase): EntityTelemetryField[] {
  const fields: EntityTelemetryField[] = [
    { label: 'POS X', value: entity.pos[0].toFixed(1) },
    { label: 'POS Y', value: entity.pos[1].toFixed(1) },
  ];
  if (entity.cargo_t !== undefined) {
    fields.push({ label: 'CARGO', value: entity.cargo_t.toFixed(1), unit: coreCopy.core.common.tonnesSuffix });
  }
  if (entity.fuel !== undefined) {
    fields.push({ label: 'FUEL', value: Math.round(entity.fuel), unit: coreCopy.core.common.percentSuffix });
  }
  if (entity.tank_l !== undefined && entity.cap_l !== undefined) {
    fields.push({ label: 'TANK', value: `${Math.round(entity.tank_l)}/${Math.round(entity.cap_l)}`, unit: coreCopy.core.common.kilolitresSuffix });
  }
  if (entity.stock_kl !== undefined) {
    fields.push({ label: 'STOCK', value: entity.stock_kl.toFixed(1), unit: coreCopy.core.common.kilolitresSuffix });
  }
  if (entity.reading !== undefined) {
    fields.push({ label: 'READING', value: entity.reading.toFixed(2) });
  }
  if (entity.consistency !== undefined) {
    fields.push({ label: 'CONSIST.', value: entity.consistency.toFixed(2) });
  }
  return fields;
}

export function mapEntityCardProps(
  frame: Snapshot | null,
  frames: readonly Snapshot[],
  entityId: string | null,
  isMock: boolean,
): Omit<EntityCardProps, 'onClose' | 'testId'> {
  if (!frame || !entityId) {
    return { entity: null, isMock };
  }
  const entity = frame.entities.find((item) => item.id === entityId);
  if (!entity) {
    return { entity: null, isMock };
  }

  const reasons = new Set<string>();
  for (const alert of frame.alerts) {
    if (alert.entity_id === entity.id) {
      if (alert.text.toLowerCase().includes('spoof')) reasons.add('sensor_spoof');
      if (alert.text.toLowerCase().includes('ledger')) reasons.add('ledger_break');
      if (alert.text.toLowerCase().includes('phantom')) reasons.add('phantom_harvest');
      if (alert.text.toLowerCase().includes('flagged')) reasons.add('flagged_tx');
    }
  }
  for (const tx of frame.flagged_tx) {
    if (tx.from_id === entity.id || tx.to_id === entity.id) {
      reasons.add(tx.type);
      for (const reason of tx.reasons) reasons.add(reason);
    }
  }

  const data: EntityCardData = {
    id: entity.id,
    name: entity.name,
    kindLabel: frame.preset?.aliases[entity.kind] ?? entity.kind,
    status: toCoreStatus(entity.status),
    trust: entity.trust,
    trustHistory: collectEntityTrustHistory(frames, frame.tick, entity.id, entity.trust),
    reasonCodes: Array.from(reasons),
    telemetry: buildTelemetry(entity),
  };

  return { entity: data, isMock };
}


