import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, Panel, Stat } from '../../../primitives';
import {
  reasonLabel,
  shortHash,
  type CoreEntityStatus,
} from '../shared/format';
import { PanelEmptyState, PanelErrorState } from '../shared/state';

export interface LedgerBlockItem {
  index: number;
  hash: string;
  ok?: boolean;
}

export interface IntegrityFlaggedTx {
  id: string;
  entityLabel: string;
  score: number;
  reasons: readonly string[];
  tick?: number;
  amountSolari?: number;
}

export interface FraudPattern {
  code: string;
  label: string;
  state: 'flagged' | 'monitored' | 'clear';
}

/** @deprecated – removed per design page 2 */
export interface TrustLeaderboardRow {
  id: string;
  label: string;
  trust: number;
  status: CoreEntityStatus;
  history: readonly number[];
}

export interface IntegrityPanelProps {
  title?: string;
  blocks: readonly LedgerBlockItem[];
  headHash: string;
  firstBadIndex: number | null;
  flaggedTransactions: readonly IntegrityFlaggedTx[];
  fraudPatterns?: readonly FraudPattern[];
  monitoredCount?: number;
  flaggedCount?: number;
  /** @deprecated */
  leaderboard?: readonly TrustLeaderboardRow[];
  breakAlert?: string | null;
  isMock?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectBlock?: (blockIndex: number) => void;
  onSelectEntity?: (entityId: string) => void;
  testId?: string;
}

export function IntegrityPanel({
  title = coreCopy.core.integrity.title,
  blocks,
  headHash,
  firstBadIndex,
  flaggedTransactions,
  fraudPatterns = [],
  monitoredCount = 0,
  flaggedCount = 0,
  breakAlert = null,
  isMock = false,
  error = null,
  onRetry,
  onSelectBlock,
  testId = 'panel-integrity',
}: IntegrityPanelProps) {
  const chainOk = firstBadIndex === null;
  const headIndex = blocks.length > 0 ? (blocks[blocks.length - 1]?.index ?? 0) : null;
  const isAllEmpty = blocks.length === 0 && flaggedTransactions.length === 0 && fraudPatterns.length === 0;

  const action = (
    <div className="flex items-center gap-1.5">
      {isMock && <Badge tone="neutral">{coreCopy.core.common.mockLabel}</Badge>}
      <Badge tone={chainOk ? 'trust' : 'threat'} icon={chainOk ? 'shield-check' : 'shield-x'}>
        {chainOk ? coreCopy.core.integrity.chainVerified : coreCopy.core.integrity.chainBroken}
      </Badge>
    </div>
  );

  return (
    <Panel title={title} action={action} data-testid={testId} className="h-full w-full">
      {error ? (
        <PanelErrorState message={error} onRetry={onRetry} testId="integrity-error" />
      ) : isAllEmpty ? (
        <PanelEmptyState message={coreCopy.core.integrity.empty} testId="integrity-empty" />
      ) : (
        <div className="flex flex-col gap-4">

          {/* Fraud pattern chips */}
          {fraudPatterns.length > 0 && (
            <section aria-label={coreCopy.core.integrity.fraudPatternsHeading}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
                  {coreCopy.core.integrity.fraudPatternsHeading}
                </h3>
                <div className="flex items-center gap-1.5">
                  <Badge tone="neutral">
                    <span className="tabular-nums">{monitoredCount}</span>
                    {' '}{coreCopy.core.integrity.monitoredLabel}
                  </Badge>
                  <Badge tone="threat" icon="shield-x">
                    <span className="tabular-nums">{flaggedCount}</span>
                    {' '}{coreCopy.core.integrity.flaggedLabel}
                  </Badge>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5" role="list" aria-label={coreCopy.core.integrity.fraudPatternsHeading}>
                {fraudPatterns.map((fp) => {
                  const tone = fp.state === 'flagged' ? 'threat' : fp.state === 'monitored' ? 'warn' : 'neutral';
                  const icon = fp.state === 'flagged' ? 'shield-x' : fp.state === 'monitored' ? 'alert-triangle' : undefined;
                  return (
                    <div
                      key={fp.code}
                      role="listitem"
                      data-testid={`fraud-pattern-${fp.code}`}
                      className={`flex flex-col gap-0.5 rounded border px-2 py-1.5 ${
                        fp.state === 'flagged'
                          ? 'border-threat/50 bg-threat/10'
                          : fp.state === 'monitored'
                          ? 'border-warn/40 bg-warn/8'
                          : 'border-line bg-surface-1'
                      }`}
                    >
                      <span className="font-mono text-xs font-semibold text-text-dim">{fp.code}</span>
                      <span className="font-sans text-xs text-text leading-tight">{fp.label}</span>
                      {icon && (
                        <Badge tone={tone} icon={icon} aria-label={fp.state}>
                          {fp.state === 'flagged' ? coreCopy.core.integrity.flaggedLabel : coreCopy.core.integrity.monitoredLabel}
                        </Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Hash-chained ledger strip */}
          <section aria-label={coreCopy.core.integrity.chainHeading}>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
                {coreCopy.core.integrity.chainHeading}
              </h3>
              {headIndex !== null && (
                <span className="font-mono text-xs tabular-nums text-text-dim">
                  {coreCopy.core.integrity.chainCheckpointPrefix} #{headIndex} · {shortHash(headHash)}
                </span>
              )}
            </div>

            {blocks.length > 0 && (
              <div className="flex flex-wrap gap-1" role="list" aria-label={coreCopy.core.integrity.chainHeading}>
                {blocks.map((block) => {
                  const isCompromised = firstBadIndex !== null && block.index >= firstBadIndex;
                  const blockLabel = `${coreCopy.core.common.blockPrefix} ${block.index} ${
                    isCompromised ? coreCopy.core.integrity.blockBadAria : coreCopy.core.integrity.blockOkAria
                  }`;
                  const cls = isCompromised
                    ? 'border-threat bg-threat/25 text-threat'
                    : 'border-trust/60 bg-trust/15 text-trust';

                  if (onSelectBlock) {
                    return (
                      <button
                        key={block.index}
                        type="button"
                        role="listitem"
                        data-testid={`ledger-block-${block.index}`}
                        data-state={isCompromised ? 'compromised' : 'ok'}
                        aria-label={blockLabel}
                        title={`${blockLabel} (${shortHash(block.hash)})`}
                        onClick={() => onSelectBlock(block.index)}
                        className={`flex h-6 min-w-[26px] items-center justify-center rounded border px-1 font-mono text-xs tabular-nums transition-colors duration-fast ease-out focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)] ${cls}`}
                      >
                        #{block.index}
                      </button>
                    );
                  }

                  return (
                    <span
                      key={block.index}
                      role="listitem"
                      data-testid={`ledger-block-${block.index}`}
                      data-state={isCompromised ? 'compromised' : 'ok'}
                      aria-label={blockLabel}
                      title={`${blockLabel} (${shortHash(block.hash)})`}
                      className={`flex h-6 min-w-[26px] items-center justify-center rounded border px-1 font-mono text-xs tabular-nums ${cls}`}
                    >
                      #{block.index}
                    </span>
                  );
                })}
              </div>
            )}

            {!chainOk && (
              <div
                role="alert"
                className="mt-2 flex items-center gap-2 rounded border border-threat/60 bg-threat/10 px-2.5 py-1.5 font-mono text-xs text-text"
              >
                <Badge tone="threat" icon="shield-x">{coreCopy.core.severity.critical}</Badge>
                <span>
                  {breakAlert ?? `${coreCopy.core.integrity.firstBadLabel}: ${coreCopy.core.common.blockPrefix} ${firstBadIndex}`}
                </span>
              </div>
            )}
          </section>
          {/* Flagged transactions */}
          
            <section aria-label={coreCopy.core.integrity.flaggedHeading}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
                  {coreCopy.core.integrity.flaggedHeading}
                </h3>
                <Stat label="" value={flaggedTransactions.length} size="sm" tone={flaggedTransactions.length > 0 ? 'warn' : 'trust'} />
              </div>
              {flaggedTransactions.length === 0 ? (
                <PanelEmptyState message={coreCopy.core.integrity.flaggedEmpty} testId="integrity-flagged-empty" />
              ) : (
              <ul className="flex flex-col gap-1.5">
                {flaggedTransactions.map((tx) => {
                  const highRisk = tx.score >= 0.8;
                  return (
                    <li
                      key={tx.id}
                      className="flex flex-col gap-1.5 rounded border border-line bg-surface-1 px-2.5 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="truncate font-mono text-xs font-medium text-text">{tx.id}</span>
                          <span className="ml-2 font-sans text-xs text-text-dim">{tx.entityLabel}</span>
                        </div>
                        <Badge tone={highRisk ? 'threat' : 'warn'} icon={highRisk ? 'shield-x' : 'alert-triangle'}>
                          <span className="tabular-nums">{coreCopy.core.integrity.scoreLabel} {tx.score.toFixed(2)}</span>
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {tx.reasons.map((code) => (
                          <Badge key={code} tone={highRisk ? 'threat' : 'warn'}>{reasonLabel(code)}</Badge>
                        ))}
                        {tx.tick !== undefined && (
                          <span className="ml-auto font-mono text-xs tabular-nums text-text-dim">
                            {coreCopy.core.common.tickPrefix}{tx.tick}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              )}
            </section>
          )}
        </div>
      )}
    </Panel>
  );
}
