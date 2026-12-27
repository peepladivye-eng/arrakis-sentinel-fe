export interface BudgetsConfig {
  /** Maximum total gzipped bytes for initial JS scripts referenced by dist/index.html. */
  readonly initialJsGzipMaxBytes: number;
  /** Maximum gzipped bytes allowed for any single recorded tape archive. */
  readonly tapeGzipMaxBytes: number;
  /** Maximum allowed draw-call budget declared in quality config or report file. */
  readonly drawCallMax: number;
  /** Build output directory relative to project root. */
  readonly distDir: string;
  /** Recorded tapes directory relative to project root. */
  readonly tapesDir: string;
  /** Path to draw-call budget source file relative to project root. */
  readonly drawCallBudgetFile: string;
  /** Export or JSON property name containing the numeric draw-call budget. */
  readonly drawCallBudgetKey: string;
}

/**
 * Performance and bundle budget thresholds enforced by scripts/check-budgets.ts.
 * Decimal MB limits are conservative (1.2 MB = 1,200,000 B; 10 MB = 10,000,000 B).
 */
export const budgetsConfig: BudgetsConfig = {
  initialJsGzipMaxBytes: 1_200_000,
  tapeGzipMaxBytes: 10_000_000,
  drawCallMax: 150,
  distDir: 'dist',
  tapesDir: 'public/tapes',
  drawCallBudgetFile: 'src/config/quality.config.ts',
  drawCallBudgetKey: 'drawCallBudget',
};
