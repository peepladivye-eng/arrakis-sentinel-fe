import { createSeededRng } from '../shared/seeded';
import type {
  FraudPattern,
  IntegrityFlaggedTx,
  LedgerBlockItem,
} from './IntegrityPanel';

export interface IntegrityPanelFixture {
  blocks: readonly LedgerBlockItem[];
  headHash: string;
  firstBadIndex: number | null;
  flaggedTransactions: readonly IntegrityFlaggedTx[];
  fraudPatterns: readonly FraudPattern[];
  monitoredCount: number;
  flaggedCount: number;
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
  const startBlock = 180;
  const blocks: LedgerBlockItem[] = Array.from({ length: 5 }, (_, idx) => ({
    index: startBlock + idx,
    hash: makeHash(rng),
    ok: broken && idx >= 3 ? false : true,
  }));
  const firstBadIndex = broken ? 183 : null;
  const headHash = blocks[blocks.length - 1]?.hash ?? '000000000000';

  const fraudPatterns: FraudPattern[] = [
    { code: 'F01', label: 'Duplicate payout', state: 'flagged' },
    { code: 'F02', label: 'Ghost load', state: 'monitored' },
    { code: 'F03', label: 'Route mismatch', state: 'clear' },
    { code: 'F04', label: 'Fuel variance', state: 'monitored' },
    { code: 'F05', label: 'Sensor drift', state: 'flagged' },
    { code: 'F06', label: 'Mass imbalance', state: 'clear' },
    { code: 'F07', label: 'Escrow gap', state: 'clear' },
    { code: 'F08', label: 'Clock skew', state: 'monitored' },
    { code: 'F09', label: 'Ring collusion', state: 'clear' },
  ];

  const flaggedCount = fraudPatterns.filter((p) => p.state === 'flagged').length;
  const monitoredCount = fraudPatterns.filter((p) => p.state === 'monitored').length;

  const flaggedTransactions: IntegrityFlaggedTx[] = [
    { id: 'ESC-0183', entityLabel: 'Carrier C-12', score: 0.91, reasons: ['phantom_harvest', 'mass_balance'], tick: 260, amountSolari: 52000 },
    { id: 'RING-04', entityLabel: 'Louvain ring C-4', score: 0.74, reasons: ['ring', 'ledger_break'], tick: 248 },
    { id: 'MASS-06', entityLabel: 'Mass balance', score: 0.63, reasons: ['mass_balance'], tick: 241 },
  ];

  return {
    blocks,
    headHash,
    firstBadIndex,
    flaggedTransactions,
    fraudPatterns,
    monitoredCount,
    flaggedCount,
    breakAlert: broken ? 'ESC-0183 fails verification; publishing is blocked.' : null,
  };
}

export const integrityPanelFixture: IntegrityPanelFixture = createIntegrityPanelFixture();
