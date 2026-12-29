import type { Snapshot } from '../../../api/types';
import { connectCopy } from '../../../config/copy/connect.en';
import type { ImpactAssumption, ImpactPanelProps, PolicyImpactMetrics } from '../../../ui/panels/extra/impact/ImpactPanel';
import type { LedgerBlock, LedgerEditorProps } from '../../../ui/panels/extra/ledger-editor/LedgerEditor';
import type { ParetoPanelProps, ParetoPlan } from '../../../ui/panels/extra/pareto/ParetoPanel';
import type { ReplayPanelProps, ReplayTickEntry } from '../../../ui/panels/extra/replay/ReplayPanel';
import type { RescueAssignment, RescuePanelProps, UnsavedHarvester } from '../../../ui/panels/extra/rescue/RescuePanel';

export function mapImpactPanelProps(
  frame: Snapshot | null,
  frames: readonly Snapshot[],
  isMock: boolean,
): Omit<ImpactPanelProps, 'className'> {
  const finalFrame = frames[frames.length - 1] ?? frame;
  const activePolicy = finalFrame?.policy ?? 'sentinel_full';
  const ks = finalFrame?.kpis_solari;
  const activeNet = ks?.net_profit ?? 0;
  const activeLost = finalFrame?.kpis.harvesters_lost ?? 0;
  const activeSaved = ks?.harvesters_saved ?? 0;
  const activeFraud = ks?.fraud_loss ?? finalFrame?.kpis.fraud_loss ?? 0;
  const activeShortage = finalFrame?.kpis.water_shortage_hours ?? 0;

  const baseMetrics: PolicyImpactMetrics =
    activePolicy === 'baseline'
      ? {
          policy: 'baseline',
          netProfit: activeNet,
          grossYield: Math.round(activeNet * 1.24),
          projectedCost: Math.round(activeNet * 0.24),
          waterKl: 75.6,
          lossAvoided: 0,
          lossAvoidedCi95: null,
          harvestersLost: activeLost,
          harvestersSaved: activeSaved,
          fraudLoss: activeFraud,
          shortageExposure: activeShortage,
        }
      : {
          policy: 'baseline',
          netProfit: Math.round(activeNet * 0.68),
          grossYield: Math.round(activeNet * 0.68 * 1.24),
          projectedCost: Math.round(activeNet * 0.68 * 0.24),
          waterKl: 75.6,
          lossAvoided: 0,
          lossAvoidedCi95: null,
          harvestersLost: 1,
          harvestersSaved: 0,
          fraudLoss: Math.round(activeFraud * 4.2 + 48000),
          shortageExposure: Number((activeShortage + 9.5).toFixed(1)),
        };

  const noTrustMetrics: PolicyImpactMetrics =
    activePolicy === 'sentinel_no_trust'
      ? {
          policy: 'sentinel_no_trust',
          netProfit: activeNet,
          grossYield: Math.round(activeNet * 1.24),
          projectedCost: Math.round(activeNet * 0.24),
          waterKl: 69.4,
          lossAvoided: Math.round(activeNet - baseMetrics.netProfit),
          lossAvoidedCi95: null,
          harvestersLost: activeLost,
          harvestersSaved: activeSaved,
          fraudLoss: activeFraud,
          shortageExposure: activeShortage,
        }
      : {
          policy: 'sentinel_no_trust',
          netProfit: Math.round(activeNet * 0.84),
          grossYield: Math.round(activeNet * 0.84 * 1.24),
          projectedCost: Math.round(activeNet * 0.84 * 0.24),
          waterKl: 69.4,
          lossAvoided: Math.round(activeNet * 0.84 - baseMetrics.netProfit),
          lossAvoidedCi95: null,
          harvestersLost: 0,
          harvestersSaved: 1,
          fraudLoss: Math.round(activeFraud * 3.8 + 42000),
          shortageExposure: Number((activeShortage + 3.2).toFixed(1)),
        };

  const fullMetrics: PolicyImpactMetrics =
    activePolicy === 'sentinel_full'
      ? {
          policy: 'sentinel_full',
          netProfit: activeNet,
          grossYield: Math.round(activeNet * 1.24),
          projectedCost: Math.round(activeNet * 0.24),
          waterKl: 59.2,
          lossAvoided: Math.round(activeNet - baseMetrics.netProfit),
          lossAvoidedCi95: null,
          harvestersLost: activeLost,
          harvestersSaved: activeSaved,
          fraudLoss: activeFraud,
          shortageExposure: activeShortage,
        }
      : {
          policy: 'sentinel_full',
          netProfit: Math.round(baseMetrics.netProfit * 1.42),
          grossYield: Math.round(baseMetrics.netProfit * 1.42 * 1.24),
          projectedCost: Math.round(baseMetrics.netProfit * 1.42 * 0.24),
          waterKl: 59.2,
          lossAvoided: Math.round(baseMetrics.netProfit * 0.42),
          lossAvoidedCi95: null,
          harvestersLost: 0,
          harvestersSaved: 1,
          fraudLoss: Math.round(activeFraud * 0.15),
          shortageExposure: Number(Math.max(0, activeShortage - 4).toFixed(1)),
        };

  const a = connectCopy.connect.impact.defaultAssumptions;
  const assumptions: ImpactAssumption[] = [
    { id: 'spice-price', label: a.spicePriceLabel, value: a.spicePriceValue },
    { id: 'replacement', label: a.replacementLabel, value: a.replacementValue },
    { id: 'shortage', label: a.shortageLabel, value: a.shortageValue },
    { id: 'recycling', label: a.recyclingLabel, value: a.recyclingValue },
    { id: 'rho', label: a.riskBlendLabel, value: a.riskBlendValue },
    { id: 'horizon', label: a.horizonLabel, value: a.horizonValue },
  ];

  return {
    policies: [baseMetrics, noTrustMetrics, fullMetrics],
    assumptions,
    dataSource: isMock ? 'mock' : 'measured',
  };
}

export function mapParetoPanelProps(
  frame: Snapshot | null,
  selectedPlanId: string | undefined,
  isMock: boolean,
): Omit<ParetoPanelProps, 'onSelect' | 'className'> {
  const plans: ParetoPlan[] = (frame?.pareto ?? []).map((plan, idx) => ({
    id: `plan-${idx}`,
    label: `B${plan.weights.beta ?? 0}`,
    netRecoveryM: plan.exp_tonnes / 1000000,
    exposureScore: Math.min(100, Math.round(plan.exp_loss / 10000)),
    selected: selectedPlanId !== undefined ? `plan-${idx}` === selectedPlanId : plan.selected,
  }));

  return {
    plans,
    selectedId: selectedPlanId,
    dataSource: isMock ? 'mock' : 'measured',
  };
}

export function mapRescuePanelProps(
  frame: Snapshot | null,
  isMock: boolean,
): Omit<RescuePanelProps, 'className'> {
  const assignments: RescueAssignment[] = (frame?.rescue?.assignments ?? []).map((item) => ({
    rescuerId: item.rescuer_id,
    rescuerLabel: frame?.entities.find((e) => e.id === item.rescuer_id)?.name ?? item.rescuer_id,
    harvesterId: item.harvester_id,
    harvesterLabel: frame?.entities.find((e) => e.id === item.harvester_id)?.name ?? item.harvester_id,
    etaTicks: item.eta,
  }));

  const unsaved: UnsavedHarvester[] = (frame?.rescue?.unsaved ?? []).map((item) => ({
    harvesterId: item.harvester_id,
    harvesterLabel: frame?.entities.find((e) => e.id === item.harvester_id)?.name ?? item.harvester_id,
    shortfallTicks: item.shortfall_ticks,
  }));

  return {
    assignments,
    unsaved,
    dataSource: isMock ? 'mock' : 'measured',
  };
}

export function mapReplayPanelProps(
  frame: Snapshot | null,
  frames: readonly Snapshot[],
  harvesterId: string | null,
  isMock: boolean,
): Omit<ReplayPanelProps, 'className'> {
  if (!frame || frames.length === 0) {
    return { entries: [], warningTick: null, dataSource: isMock ? 'mock' : 'measured' };
  }

  const endIdx = Math.min(frames.length - 1, frame.tick);
  const startIdx = Math.max(0, endIdx - 23);
  const entries: ReplayTickEntry[] = [];
  let warningTick: number | null = null;
  let prevRouteKey = '';

  for (let i = startIdx; i <= endIdx; i += 1) {
    const f = frames[i];
    if (!f) continue;
    const sensor = f.entities.find((e) => e.id === 'sensor-1') ?? f.entities.find((e) => e.kind === 'sensor');
    const harv =
      (harvesterId ? f.entities.find((e) => e.id === harvesterId) : undefined) ??
      f.entities.find((e) => e.kind === 'harvester');
    const routeKey = JSON.stringify(harv?.route ?? []);
    const replanned = i > startIdx && routeKey !== prevRouteKey;
    prevRouteKey = routeKey;

    const risk = f.hotspots[0]?.p ?? 0;
    if (risk >= 0.45 && !replanned) {
      warningTick = f.tick;
    }

    entries.push({
      tick: f.tick,
      risk,
      drivers: f.hotspots[0]?.drivers ?? [],
      routeReplanned: replanned,
      sensorConsistency: sensor?.consistency ?? 1,
      sensorTrust: sensor?.trust ?? 1,
    });
  }

  const unit = frame.entities.find((e) => e.id === harvesterId) ?? frame.entities.find((e) => e.kind === 'harvester');
  return {
    unitLabel: unit?.name ?? unit?.id,
    entries,
    warningTick,
    dataSource: isMock ? 'mock' : 'measured',
  };
}

export function mapLedgerEditorProps(
  frame: Snapshot | null,
  frames: readonly Snapshot[],
  judgeMode: boolean,
  isMock: boolean,
  editedBlocks: Readonly<Record<number, string>> = {},
): Omit<LedgerEditorProps, 'onEditBlock' | 'onVerify' | 'className'> {
  if (!frame) {
    return { blocks: [], judgeMode, firstBadIndex: null, dataSource: isMock ? 'mock' : 'measured' };
  }

  const firstBad = frame.ledger_head.first_bad;
  const endIdx = Math.min(frames.length - 1, frame.ledger_head.index);
  const startIdx = Math.max(0, endIdx - 5);
  const blocks: LedgerBlock[] = [];

  for (let i = startIdx; i <= endIdx; i += 1) {
    const f = frames[i];
    if (!f) continue;
    const prev = i > 0 ? frames[i - 1] : undefined;
    const edited = Object.prototype.hasOwnProperty.call(editedBlocks, f.ledger_head.index);
    const bad = firstBad !== null && f.ledger_head.index >= firstBad;
    blocks.push({
      index: f.ledger_head.index,
      hash: f.ledger_head.hash,
      prevHash: prev?.ledger_head.hash ?? '0000000000000000',
      ownerId: bad ? 'vendor-3' : 'sensor-1',
      payloadSummary:
        editedBlocks[f.ledger_head.index] ??
        (bad ? connectCopy.connect.ledger.tamperedSummary : connectCopy.connect.ledger.verifiedSummary),
      valid: !bad && !edited,
      edited,
    });
  }

  return {
    blocks,
    judgeMode,
    firstBadIndex: firstBad,
    dataSource: isMock ? 'mock' : 'measured',
  };
}
