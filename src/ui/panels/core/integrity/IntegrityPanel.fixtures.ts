import { createSeededRng } from '../shared/seeded';
import type {
  IntegrityFlaggedTx,
  LedgerBlockItem,
  TrustLeaderboardRow,
} from './IntegrityPanel';

export interface IntegrityPanelFixture {
  blocks: readonly LedgerBlockItem[];
  headHash: string;
  firstBadIndex: number | null;
  flaggedTransactions: readonly IntegrityFlaggedTx[];
  leaderboard: readonly TrustLeaderboardRow[];
  breakAlert: string | null;
}

function makeHash(rng: () => number): string {
  let out = '';
  const alphabet = '0123456789abcdef';
  for (let i = 0; i < 12; i += 1) {
    out += alphabet[Math.floor(rng() * alphabet.length)] ?? '0';
  }
  return out;
}

export function createIntegrityPanelFixture(
  seed = 2027,
  options: { broken?: boolean } = {},
): IntegrityPanelFixture {
  const rng = createSeededRng(seed);
  const broken = options.broken ?? true;
  const startBlock = 408;
  const blocks: LedgerBlockItem[] = Array.from({ length: 8 }, (_, idx) => ({
    index: startBlock + idx,
    hash: makeHash(rng),
  }));
  const firstBadIndex = broken ? 412 : null;
  const headHash = blocks[blocks.length - 1]?.hash ?? '000000000000';

  const flaggedTransactions: IntegrityFlaggedTx[] = [
    {
      id: 'TX-8841',
      entityLabel: 'Vendor K7',
      score: 0.91,
      reasons: ['phantom_harvest', 'mass_balance'],
      tick: 152,
      amountSolari: 4200,
    },
    {
      id: 'TX-8837',
      entityLabel: 'Broker M2',
      score: 0.74,
      reasons: ['wash_cycle', 'ring'],
      tick: 149,
      amountSolari: 1950,
    },
    {
      id: 'TX-8829',
      entityLabel: 'Harvester H4',
      score: 0.63,
      reasons: ['fuel_theft'],
      tick: 144,
      amountSolari: 680,
    },
  ];

  const leaderboard: TrustLeaderboardRow[] = [
    {
      id: 'ent-dep-1',
      label: 'Depot Alpha',
      trust: 0.94,
      status: 'ok',
      history: [0.9, 0.91, 0.92, 0.92, 0.93, 0.94],
    },
    {
      id: 'ent-ref-2',
      label: 'Refinery North',
      trust: 0.87,
      status: 'ok',
      history: [0.88, 0.87, 0.86, 0.87, 0.87, 0.87],
    },
    {
      id: 'ent-h4',
      label: 'Harvester H4',
      trust: 0.51,
      status: 'degraded',
      history: [0.85, 0.81, 0.74, 0.66, 0.57, 0.51],
    },
    {
      id: 'ent-k7',
      label: 'Vendor K7',
      trust: 0.24,
      status: 'quarantined',
      history: [0.86, 0.79, 0.62, 0.45, 0.31, 0.24],
    },
  ];

  return {
    blocks,
    headHash,
    firstBadIndex,
    flaggedTransactions,
    leaderboard,
    breakAlert: broken ? 'Ledger break at block 412, Vendor K7 quarantined' : null,
  };
}

export const integrityPanelFixture: IntegrityPanelFixture = createIntegrityPanelFixture();
