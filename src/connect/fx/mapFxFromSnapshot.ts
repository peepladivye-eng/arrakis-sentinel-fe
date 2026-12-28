import type { ActiveEvent, EntityBase, Snapshot } from '../../api/types';
import { GRID_SIZE } from '../../api/decode';
import { cellToWorld } from '../../scene/entities/coords';
import type { HeightSampler } from '../../scene/entities/types';
import type { FraudRingLink, FxVec3 } from '../../scene/fx/types';

export interface SpoofFxItem {
  readonly id: string;
  readonly entityId: string;
  readonly position: FxVec3;
  readonly intensity: number;
  readonly flagged: boolean;
  readonly progress: number;
}

export interface TamperPulseFxItem {
  readonly id: string;
  readonly block: number | null;
  readonly entityId: string | null;
  readonly position: FxVec3;
  readonly progress: number;
}

export interface QuarantineDomeFxItem {
  readonly id: string;
  readonly entityId: string;
  readonly position: FxVec3;
  readonly radius: number;
  readonly progress: number;
}

export interface RescueBeaconFxItem {
  readonly id: string;
  readonly rescuerId: string;
  readonly harvesterId: string;
  readonly from: FxVec3;
  readonly to: FxVec3;
  readonly eta: number;
  readonly progress: number;
}

export interface FxSceneState {
  readonly tick: number;
  readonly spoofs: readonly SpoofFxItem[];
  readonly tamperPulses: readonly TamperPulseFxItem[];
  readonly fraudLinks: readonly FraudRingLink[];
  readonly quarantineDomes: readonly QuarantineDomeFxItem[];
  readonly rescueBeacons: readonly RescueBeaconFxItem[];
}

export const EMPTY_FX_SCENE_STATE: FxSceneState = {
  tick: -1,
  spoofs: [],
  tamperPulses: [],
  fraudLinks: [],
  quarantineDomes: [],
  rescueBeacons: [],
};

const DEFAULT_DOME_RADIUS = 2.8;
const DEFAULT_EVENT_SPAN_TICKS = 26;
const MAX_SINGLE_VENDOR_PEERS = 3;
const MIN_OPEN_PROGRESS = 0.02;
const MAX_OPEN_PROGRESS = 0.98;
const SENSOR_LOW_CONSISTENCY_THRESHOLD = 0.3;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Pure tick-age progress strictly in (0, 1) while the event is active.
 * Adding 0.5 ticks keeps exact start_tick (age = 0) and exact end_tick visible
 * so FX components do not hide on boundary ticks. Returns null outside window.
 */
export function computeEventTickProgress(
  tick: number,
  startTick: number | undefined,
  endTick: number | undefined,
  fallbackSpanTicks = DEFAULT_EVENT_SPAN_TICKS,
): number | null {
  if (startTick === undefined || !Number.isFinite(startTick)) return null;
  if (tick < startTick) return null;
  if (endTick !== undefined && Number.isFinite(endTick) && tick > endTick) return null;

  const span =
    endTick !== undefined && Number.isFinite(endTick)
      ? Math.max(1, endTick - startTick)
      : Math.max(1, fallbackSpanTicks);
  const age = tick - startTick;
  if (endTick === undefined && age > span) return null;

  const raw = (age + 0.5) / (span + 1);
  return clamp(raw, MIN_OPEN_PROGRESS, MAX_OPEN_PROGRESS);
}

function findActiveEvent(snapshot: Snapshot, type: string): ActiveEvent | undefined {
  return snapshot.active_events.find((ev) => ev.type === type);
}

function toWorldVec3(
  cell: readonly [number, number],
  gridSize: number,
  sampleHeight?: HeightSampler,
): FxVec3 {
  const [wx, wy, wz] = cellToWorld(cell[0], cell[1], gridSize, 0, sampleHeight);
  return [wx, wy, wz];
}

function findEntityById(snapshot: Snapshot, entityId: string): EntityBase | undefined {
  return snapshot.entities.find((entry) => entry.id === entityId);
}

function resolveSpoofs(
  snapshot: Snapshot,
  gridSize: number,
  sampleHeight?: HeightSampler,
): SpoofFxItem[] {
  const spoofEvent = findActiveEvent(snapshot, 'sensor_spoof');
  const spoofProgress = spoofEvent
    ? computeEventTickProgress(snapshot.tick, spoofEvent.start_tick, spoofEvent.end_tick) ?? 0.5
    : null;
  const eventSensorId =
    spoofEvent && typeof spoofEvent.params.sensor_id === 'string'
      ? spoofEvent.params.sensor_id
      : null;

  const items: SpoofFxItem[] = [];
  for (const entity of snapshot.entities) {
    if (entity.kind !== 'sensor') continue;
    const isEventTarget = eventSensorId !== null && entity.id === eventSensorId;
    const isQuarantined = entity.status === 'quarantined';
    const hasLowConsistency =
      typeof entity.consistency === 'number' &&
      entity.consistency < SENSOR_LOW_CONSISTENCY_THRESHOLD;

    if (!isEventTarget && !isQuarantined && !hasLowConsistency) continue;

    const progress = spoofProgress ?? (isQuarantined ? 0.55 : 0.45);
    const wave = 1 - Math.abs(progress * 2 - 1) * 0.35;
    const intensity = clamp(
      isQuarantined ? Math.max(0.75, wave) : Math.max(0.55, wave * (1 - (entity.consistency ?? 0.2) * 0.5)),
      0.35,
      1,
    );

    items.push({
      id: `spoof-${entity.id}`,
      entityId: entity.id,
      position: toWorldVec3(entity.pos, gridSize, sampleHeight),
      intensity,
      flagged: true,
      progress,
    });
  }
  return items;
}

function resolveTamperPulses(
  snapshot: Snapshot,
  gridSize: number,
  sampleHeight?: HeightSampler,
): TamperPulseFxItem[] {
  const tamperEvent = findActiveEvent(snapshot, 'ledger_tamper');
  const ledgerBroken = !snapshot.ledger_head.ok;
  if (!tamperEvent && !ledgerBroken) return [];

  let progress: number | null = null;
  if (tamperEvent) {
    progress = computeEventTickProgress(
      snapshot.tick,
      tamperEvent.start_tick,
      tamperEvent.end_tick,
    );
  }
  if (progress === null && ledgerBroken) {
    const startRef = snapshot.ledger_head.first_bad ?? snapshot.tick;
    const age = Math.max(0, snapshot.tick - startRef);
    progress = clamp((age + 0.5) / (DEFAULT_EVENT_SPAN_TICKS + 1), MIN_OPEN_PROGRESS, MAX_OPEN_PROGRESS);
  }
  if (progress === null) return [];

  const blockParam =
    tamperEvent && typeof tamperEvent.params.block === 'number'
      ? tamperEvent.params.block
      : snapshot.ledger_head.first_bad;
  const vendorId =
    tamperEvent && typeof tamperEvent.params.vendor_id === 'string'
      ? tamperEvent.params.vendor_id
      : null;

  const targetEntity = vendorId ? findEntityById(snapshot, vendorId) : undefined;
  const cell: readonly [number, number] = targetEntity
    ? targetEntity.pos
    : [gridSize * 0.5, gridSize * 0.5];

  return [
    {
      id: `tamper-${blockParam ?? 'head'}`,
      block: blockParam ?? null,
      entityId: targetEntity?.id ?? null,
      position: toWorldVec3(cell, gridSize, sampleHeight),
      progress,
    },
  ];
}

function resolveFlaggedVendors(
  snapshot: Snapshot,
): { flagged: EntityBase[]; progress: number; fraudActive: boolean } {
  const fraudEvent = findActiveEvent(snapshot, 'fraud_burst');
  const tamperEvent = findActiveEvent(snapshot, 'ledger_tamper');

  const fraudProgress = fraudEvent
    ? computeEventTickProgress(snapshot.tick, fraudEvent.start_tick, fraudEvent.end_tick)
    : null;
  const tamperProgress = tamperEvent
    ? computeEventTickProgress(snapshot.tick, tamperEvent.start_tick, tamperEvent.end_tick)
    : null;

  const flaggedIds = new Set<string>();
  const vendors = snapshot.entities.filter((e) => e.kind === 'vendor');

  for (const vendor of vendors) {
    if (vendor.status === 'quarantined' || vendor.status === 'degraded') {
      flaggedIds.add(vendor.id);
    }
  }

  if (tamperEvent && typeof tamperEvent.params.vendor_id === 'string') {
    flaggedIds.add(tamperEvent.params.vendor_id);
  }

  if (fraudEvent) {
    if (typeof fraudEvent.params.vendor_id === 'string') {
      flaggedIds.add(fraudEvent.params.vendor_id);
    }
    for (const alert of snapshot.alerts) {
      if (
        alert.id.startsWith('alert-fraud-') ||
        alert.text.toLowerCase().includes('fraud')
      ) {
        flaggedIds.add(alert.entity_id);
      }
    }
  }

  const flagged = vendors.filter((v) => flaggedIds.has(v.id));
  const progress = fraudProgress ?? tamperProgress ?? 0.5;
  return {
    flagged,
    progress,
    fraudActive: fraudEvent !== undefined || flagged.length > 0,
  };
}

function resolveFraudLinks(
  snapshot: Snapshot,
  flaggedVendors: readonly EntityBase[],
  fraudProgress: number,
  gridSize: number,
  sampleHeight?: HeightSampler,
): FraudRingLink[] {
  if (flaggedVendors.length === 0) return [];

  const links: FraudRingLink[] = [];
  const baseStrength = clamp(0.45 + 0.5 * (1 - Math.abs(fraudProgress * 2 - 1) * 0.6), 0.25, 1);

  if (flaggedVendors.length >= 2) {
    for (let i = 0; i < flaggedVendors.length; i += 1) {
      const a = flaggedVendors[i];
      const b = flaggedVendors[(i + 1) % flaggedVendors.length];
      if (!a || !b || a.id === b.id) continue;
      links.push({
        from: toWorldVec3(a.pos, gridSize, sampleHeight),
        to: toWorldVec3(b.pos, gridSize, sampleHeight),
        strength: clamp(baseStrength - (i % 3) * 0.08, 0.2, 1),
      });
    }
    return links;
  }

  const primary = flaggedVendors[0];
  if (!primary) return [];
  const primaryPos = toWorldVec3(primary.pos, gridSize, sampleHeight);

  const peers = snapshot.entities
    .filter((e) => e.kind === 'vendor' && e.id !== primary.id)
    .map((peer) => ({
      entity: peer,
      dist: Math.hypot(peer.pos[0] - primary.pos[0], peer.pos[1] - primary.pos[1]),
    }))
    .sort((a, b) => a.dist - b.dist || a.entity.id.localeCompare(b.entity.id))
    .slice(0, MAX_SINGLE_VENDOR_PEERS);

  for (let i = 0; i < peers.length; i += 1) {
    const peer = peers[i];
    if (!peer) continue;
    links.push({
      from: primaryPos,
      to: toWorldVec3(peer.entity.pos, gridSize, sampleHeight),
      strength: clamp(baseStrength - i * 0.12, 0.2, 1),
    });
  }

  return links;
}

function resolveRescueBeacons(
  snapshot: Snapshot,
  gridSize: number,
  sampleHeight?: HeightSampler,
): RescueBeaconFxItem[] {
  const assignments = snapshot.rescue?.assignments ?? [];
  if (assignments.length === 0) return [];

  const wormEvent = findActiveEvent(snapshot, 'worm_surge');
  const wormProgress = wormEvent
    ? computeEventTickProgress(snapshot.tick, wormEvent.start_tick, wormEvent.end_tick, 16)
    : null;

  const items: RescueBeaconFxItem[] = [];
  for (const assignment of assignments) {
    const rescuer = findEntityById(snapshot, assignment.rescuer_id);
    const harvester = findEntityById(snapshot, assignment.harvester_id);
    if (!rescuer || !harvester) continue;

    const progress =
      wormProgress ?? clamp(1 / (1 + Math.max(0.25, assignment.eta * 0.25)), 0.08, 0.92);

    items.push({
      id: `rescue-${assignment.rescuer_id}-${assignment.harvester_id}`,
      rescuerId: assignment.rescuer_id,
      harvesterId: assignment.harvester_id,
      from: toWorldVec3(rescuer.pos, gridSize, sampleHeight),
      to: toWorldVec3(harvester.pos, gridSize, sampleHeight),
      eta: assignment.eta,
      progress,
    });
  }
  return items;
}

/**
 * Pure snapshot -> FX scene state mapper.
 * Zero state kept between frames so scrubbing backwards/forwards is exact.
 */
export function mapFxFromSnapshot(
  snapshot: Snapshot | null,
  gridSize: number = GRID_SIZE,
  sampleHeight?: HeightSampler,
): FxSceneState {
  if (!snapshot) return EMPTY_FX_SCENE_STATE;

  const spoofs = resolveSpoofs(snapshot, gridSize, sampleHeight);
  const tamperPulses = resolveTamperPulses(snapshot, gridSize, sampleHeight);
  const { flagged, progress: vendorProgress, fraudActive } = resolveFlaggedVendors(snapshot);
  const fraudLinks = fraudActive
    ? resolveFraudLinks(snapshot, flagged, vendorProgress, gridSize, sampleHeight)
    : [];
  const quarantineDomes: QuarantineDomeFxItem[] = flagged.map((vendor) => ({
    id: `quarantine-${vendor.id}`,
    entityId: vendor.id,
    position: toWorldVec3(vendor.pos, gridSize, sampleHeight),
    radius: DEFAULT_DOME_RADIUS,
    progress: vendorProgress,
  }));
  const rescueBeacons = resolveRescueBeacons(snapshot, gridSize, sampleHeight);

  return {
    tick: snapshot.tick,
    spoofs,
    tamperPulses,
    fraudLinks,
    quarantineDomes,
    rescueBeacons,
  };
}
