import type { Snapshot } from '../../../api/types';
import { connectCopy } from '../../../config/copy/connect.en';
import type { ImpactAssumption, ImpactPanelProps, PolicyImpactMetrics } from '../../../ui/panels/extra/impact/ImpactPanel';
import type { LedgerBlock, LedgerEditorProps } from '../../../ui/panels/extra/ledger-editor/LedgerEditor';
import type { ParetoPanelProps, ParetoPlan } from '../../../ui/panels/extra/pareto/ParetoPanel';
import type { ReplayPanelProps, ReplayTickEntry } from '../../../ui/panels/extra/replay/ReplayPanel';
import type { RescueAssignment, RescuePanelProps, UnsavedHarvester } from '../../../ui/panels/extra/rescue/RescuePanel';

function emptyMetrics(policy: Snapshot['policy']): PolicyImpactMetrics {
  return {
    policy,
    netProfit: 0,
    grossYield: 0,
    projectedCost: 0,
    waterKl: 0,
    lossAvoided: 0,
    lossAvoidedCi95: null,
    harvestersLost: 0,
    harvestersSaved: 0,
    fraudLoss: 0,
    shortageExposure: 0,
  };
}

export function mapImpactPanelProps(
  frame: Snapshot | null,
  frames: readonly Snapshot[],
  isMock: boolean,
): Omit<ImpactPanelProps, 'className'> {
  const finalFrame = frames[frames.length - 1] ?? frame;
  const activePolicy = finalFrame?.policy ?? 'sentinel_full';
  const ks = finalFrame?.kpis_solari;
  const kpis = finalFrame?.kpis;

  const activeNet = ks?.net_profit ?? 0;
  const activeLost = kpis?.harvesters_lost ?? 0;
  const activeSaved = ks?.harvesters_saved ?? kpis?.harvesters_saved ?? 0;
  const activeFraud = kpis?.fraud_loss ?? 0;
  const activeShortage = kpis?.water_shortage_hours ?? 0;

  // Only the loaded policy renders measured values; other columns stay empty
  // rather than showing invented counterfactuals (AGENTS.md F7 / F11).
  const activeGross = ks?.revenue ?? 0;
  const activeCost = (ks?.fuel ?? 0) + (ks?.replacement ?? 0) + (ks?.thumpers ?? 0) + (ks?.water_purchase ?? 0) + (ks?.shortage_penalty ?? 0) + (ks?.rescue ?? 0);
  const activeWater = (ks?.water_per_kg ?? 0) * (kpis?.spice_delivered_t ?? 0) * 1000;

  const activeMetrics: PolicyImpactMetrics = {
    policy: activePolicy,
    netProfit: activeNet,
    grossYield: activeGross,
    projectedCost: activeCost,
    waterKl: activeWater,
    lossAvoided: 0,
    lossAvoidedCi95: null,
    harvestersLost: activeLost,
    harvestersSaved: activeSaved,
    fraudLoss: activeFraud,
    shortageExposure: activeShortage,
  };

  const policies = [
    activePolicy === 'baseline' ? activeMetrics : emptyMetrics('baseline'),
    activePolicy === 'sentinel_no_trust' ? activeMetrics : emptyMetrics('sentinel_no_trust'),
    activePolicy === 'sentinel_full' ? activeMetrics : emptyMetrics('sentinel_full'),
  ] as const;

  const a = connectCopy.connect.impact.defaultAssumptions;
  const assumptionsSource = finalFrame?.assumptions;
  const assumptions: ImpactAssumption[] = [
    {
      id: 'spice-price',
      label: a.spicePriceLabel,
      value: assumptionsSource ? assumptionsSource.spice_price.toFixed(0) : a.spicePriceValue,
    },
    {
      id: 'replacement',
      label: a.replacementLabel,
      value: assumptionsSource ? assumptionsSource.machine_value.toFixed(0) : a.replacementValue,
    },
    {
      id: 'shortage',
      label: a.shortageLabel,
      value: assumptionsSource
        ? assumptionsSource.shortage_penalty_per_hour.toFixed(0)
        : a.shortageValue,
    },
    {
      id: 'recycling',
      label: a.recyclingLabel,
      value: assumptionsSource
        ? assumptionsSource.recycling_index.toFixed(2)
        : a.recyclingValue,
    },
    {
      id: 'rho',
      label: a.riskBlendLabel,
      value: assumptionsSource ? assumptionsSource.gamma.toFixed(4) : a.riskBlendValue,
    },
    {
      id: 'horizon',
      label: a.horizonLabel,
      value: a.horizonValue,
    },
  ];

  return {
    policies,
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
    const sensor =
      f.entities.find((e) => e.kind === 'sensor') ?? f.entities.find((e) => e.kind === 'sensor');
    const harv =
      (harvesterId ? f.entities.find((e) => e.id === harvesterId) : undefined) ??
      f.entities.find((e) => e.kind === 'harvester');
    const routeKey = JSON.stringify(harv?.route ?? []);
    const replanned =
      (i > startIdx && routeKey !== prevRouteKey) || harv?.replanned_at === f.tick;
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

  const unit =
    frame.entities.find((e) => e.id === harvesterId) ??
    frame.entities.find((e) => e.kind === 'harvester');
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
  const blocks: LedgerBlock[] = [];

  if (frame.chain.length > 0) {
    const chain = frame.chain.slice(-6);
    chain.forEach((block, i) => {
      const prev = chain[i - 1];
      const edited = Object.prototype.hasOwnProperty.call(editedBlocks, block.index);
      const bad = firstBad !== null && block.index >= firstBad;
      blocks.push({
        index: block.index,
        hash: block.hash,
        prevHash: prev?.hash ?? '0'.repeat(16),
        ownerId: bad ? (frame?.entities.find(e => e.kind === 'vendor')?.id ?? 'vendor') : (frame?.entities.find(e => e.kind === 'sensor')?.id ?? 'sensor'),
        payloadSummary:
          editedBlocks[block.index] ??
          (bad ? connectCopy.connect.ledger.tamperedSummary : connectCopy.connect.ledger.verifiedSummary),
        valid: block.ok && !bad && !edited,
        edited,
      });
    });
  } else {
    const endIdx = Math.min(frames.length - 1, frame.ledger_head.index);
    const startIdx = Math.max(0, endIdx - 5);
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
        ownerId: bad ? (frame?.entities.find(e => e.kind === 'vendor')?.id ?? 'vendor') : (frame?.entities.find(e => e.kind === 'sensor')?.id ?? 'sensor'),
        payloadSummary:
          editedBlocks[f.ledger_head.index] ??
          (bad ? connectCopy.connect.ledger.tamperedSummary : connectCopy.connect.ledger.verifiedSummary),
        valid: !bad && !edited,
        edited,
      });
    }
  }

  return {
    blocks,
    judgeMode,
    firstBadIndex: firstBad,
    dataSource: isMock ? 'mock' : 'measured',
  };
}

