import type {
  ImpactAssumption,
  ImpactPolicyId,
  PolicyImpactMetrics,
} from './impact/ImpactPanel';
import type { LedgerBlock, EscrowEntry, RecordedEntry } from './ledger-editor/LedgerEditor';
import type { ParetoPlan } from './pareto/ParetoPanel';
import type { ReplayTickEntry } from './replay/ReplayPanel';
import type { RescueAssignment, UnsavedHarvester } from './rescue/RescuePanel';

export const impactPoliciesFixture: readonly [
  PolicyImpactMetrics,
  PolicyImpactMetrics,
  PolicyImpactMetrics,
] = [
  {
    policy: 'baseline',
    label: 'Conserve',
    netProfit: 1420000,
    grossYield: 1898650,
    projectedCost: 478650,
    waterKl: 75.6,
    deltaVsBase: undefined,
    lossAvoided: 0,
    lossAvoidedCi95: null,
    harvestersLost: 2.4,
    harvestersSaved: 0,
    fraudLoss: 31500,
    shortageExposure: 14.5,
  },
  {
    policy: 'sentinel_no_trust',
    label: 'Balanced',
    netProfit: 1940000,
    grossYield: 2418650,
    projectedCost: 478650,
    waterKl: 69.4,
    deltaVsBase: 520000,
    lossAvoided: 520000,
    lossAvoidedCi95: { low: 400000, high: 640000 },
    harvestersLost: 1.1,
    harvestersSaved: 1.3,
    fraudLoss: 29800,
    shortageExposure: 6.2,
  },
  {
    policy: 'sentinel_full',
    label: 'Extract',
    netProfit: 2426000,
    grossYield: 2938000,
    projectedCost: 512000,
    waterKl: 59.2,
    deltaVsBase: 1006000,
    lossAvoided: 1006000,
    lossAvoidedCi95: { low: 850000, high: 1162000 },
    harvestersLost: 0.4,
    harvestersSaved: 2.0,
    fraudLoss: 4200,
    shortageExposure: 2.8,
  },
];

export const impactPolicyOrder: readonly ImpactPolicyId[] = [
  'baseline',
  'sentinel_no_trust',
  'sentinel_full',
];

export const impactAssumptionsFixture: readonly ImpactAssumption[] = [
  { id: 'spice-price', label: 'Spice price (P)', value: '1,200 sol/t' },
  { id: 'harvester-value', label: 'Replacement value (M)', value: '72,000 sol' },
  { id: 'loss-slope', label: 'Expected-loss slope (gamma)', value: '0.02' },
  { id: 'risk-blend', label: 'Robust risk blend (rho)', value: '0.50' },
  { id: 'recycling-index', label: 'Water recycling index', value: '0.92' },
  { id: 'sim-horizon', label: 'Evaluation horizon', value: '20 seeds x 7 sim days' },
];

const REPLAY_RISK_SERIES: readonly number[] = [
  0.14, 0.16, 0.18, 0.21, 0.24, 0.26, 0.29, 0.33,
  0.37, 0.41, 0.44, 0.47, 0.51, 0.54, 0.58, 0.56,
  0.61, 0.65, 0.69, 0.72, 0.75, 0.78, 0.81, 0.84,
];

const REPLAY_CONSISTENCY_SERIES: readonly number[] = [
  0.94, 0.93, 0.92, 0.91, 0.9, 0.89, 0.88, 0.87,
  0.84, 0.81, 0.76, 0.72, 0.66, 0.61, 0.55, 0.48,
  0.42, 0.39, 0.35, 0.32, 0.29, 0.28, 0.27, 0.26,
];

const REPLAY_TRUST_SERIES: readonly number[] = [
  0.91, 0.91, 0.91, 0.9, 0.9, 0.9, 0.89, 0.89,
  0.88, 0.87, 0.85, 0.82, 0.78, 0.72, 0.65, 0.58,
  0.51, 0.44, 0.38, 0.33, 0.3, 0.28, 0.27, 0.26,
];

export const replayWarningTickFixture = 198;

export const replayEntriesFixture: readonly ReplayTickEntry[] = REPLAY_RISK_SERIES.map(
  (risk, idx) => {
    const tick = 177 + idx;
    const drivers: readonly string[] =
      idx >= 18 ? ['seismic spike', 'sensor spoof']
        : idx >= 11 ? ['seismic spike', 'storm front']
        : idx >= 6 ? ['storm front']
        : [];
    return {
      tick,
      risk,
      drivers,
      routeReplanned: idx === 14,
      sensorConsistency: REPLAY_CONSISTENCY_SERIES[idx] ?? 0.9,
      sensorTrust: REPLAY_TRUST_SERIES[idx] ?? 0.9,
    };
  },
);

export const paretoPlansFixture: readonly ParetoPlan[] = [
  { id: 'p-safe', label: 'Conservative', netRecoveryM: 0.9, exposureScore: 12, dominated: false },
  { id: 'p-cautious', label: 'Low Risk', netRecoveryM: 1.3, exposureScore: 24, dominated: false },
  { id: 'p-balanced', label: 'Balanced', netRecoveryM: 1.94, exposureScore: 38, selected: true, dominated: false },
  { id: 'p-output', label: 'High Output', netRecoveryM: 2.3, exposureScore: 55, dominated: false },
  { id: 'p-agg', label: 'Aggressive', netRecoveryM: 2.7, exposureScore: 74, dominated: true },
];

export const rescueAssignmentsFixture: readonly RescueAssignment[] = [
  { rescuerId: 'carryall-1', rescuerLabel: 'Carryall-01', harvesterId: 'harv-04', harvesterLabel: 'Harvester-04', etaTicks: 3, deadlineTicks: 5 },
];

export const rescueUnsavedFixture: readonly UnsavedHarvester[] = [
  { harvesterId: 'harv-09', harvesterLabel: 'Harvester-09', shortfallTicks: 2, etaTicks: 6, deadlineTicks: 4 },
];

export const ledgerBlocksFixture: readonly LedgerBlock[] = [
  { index: 253, hash: '9c1e4a7b2d0f81e5a3b6c9d2e4f1a0b3', prevHash: '4f8d2c1a9e7b3065d2c4a8f1b0e3c7a2', ownerId: 'harv-02', payloadSummary: 'DELIVERY 8.4t spice -> refinery-a', valid: true },
  { index: 254, hash: '7a3f1e9c5b2d4086e1a7f3c9d5b2048e', prevHash: '9c1e4a7b2d0f81e5a3b6c9d2e4f1a0b3', ownerId: 'sensor-07', payloadSummary: 'TELEMETRY seismic=0.12 storm=0.31', valid: true },
  { index: 255, hash: 'e5b2c8d1f4a79036b8e2d5c1a4f7093b', prevHash: '7a3f1e9c5b2d4086e1a7f3c9d5b2048e', ownerId: 'vendor-k7', payloadSummary: 'SALE 14.0t spice escrow=pending', valid: true },
];

export const escrowEntryFixture: EscrowEntry = {
  id: 'ESC-0183',
  beneficiary: 'Carrier C-12',
  amountSol: 52000,
  reasonCode: 'ESCROW-ADJ',
  checkpointHash: '6c3a21bd',
};

export const recordedEntryFixture: RecordedEntry = {
  amountSol: 50000,
  checkpointHash: 'b971..77aa',
};
