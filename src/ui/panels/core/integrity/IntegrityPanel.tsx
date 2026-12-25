import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, Panel, Sparkline, Stat } from '../../../primitives';
import {
  reasonLabel,
  shortHash,
  statusIcon,
  statusTone,
  trustIcon,
  trustTone,
  type CoreEntityStatus,
} from '../shared/format';
import { PanelEmptyState, PanelErrorState } from '../shared/state';

export interface LedgerBlockItem {
  index: number;
  hash: string;
}

export interface IntegrityFlaggedTx {
  id: string;
  entityLabel: string;
  score: number;
  reasons: readonly string[];
  tick?: number;
  amountSolari?: number;
}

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
  leaderboard: readonly TrustLeaderboardRow[];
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
  leaderboard,
  breakAlert = null,
  isMock = false,
  error = null,
  onRetry,
  onSelectBlock,
  onSelectEntity,
  testId = 'panel-integrity',
}: IntegrityPanelProps) {
  const chainOk = firstBadIndex === null;
  const headIndex = blocks.length > 0 ? (blocks[blocks.length - 1]?.index ?? 0) : null;
  const isAllEmpty = blocks.length === 0 && flaggedTransactions.length === 0 && leaderboard.length === 0;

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
          <section className="flex flex-col gap-2" aria-label={coreCopy.core.integrity.chainHeading}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
                {coreCopy.core.integrity.chainHeading}
              </h3>
              {headIndex !== null && (
                <span className="font-mono text-xs tabular-nums text-text-dim">
                  {coreCopy.core.common.blockPrefix} {headIndex} · {shortHash(headHash)}
                </span>
              )}
            </div>

            {blocks.length > 0 && (
              <div
                className="flex flex-wrap gap-1"
                role="list"
                aria-label={coreCopy.core.integrity.chainHeading}
              >
                {blocks.map((block) => {
                  const isCompromised = firstBadIndex !== null && block.index >= firstBadIndex;
                  const blockLabel = `${coreCopy.core.common.blockPrefix} ${block.index} ${
                    isCompromised
                      ? coreCopy.core.integrity.blockBadAria
                      : coreCopy.core.integrity.blockOkAria
                  }`;
                  const blockClasses = isCompromised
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
                        className={`flex h-6 min-w-[26px] items-center justify-center rounded border px-1 font-mono text-xs tabular-nums transition-colors duration-fast ease-out ${blockClasses}`}
                      >
                        {block.index}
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
                      className={`flex h-6 min-w-[26px] items-center justify-center rounded border px-1 font-mono text-xs tabular-nums ${blockClasses}`}
                    >
                      {block.index}
                    </span>
                  );
                })}
              </div>
            )}

            {!chainOk && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded border border-threat/60 bg-threat/10 px-2.5 py-1.5 font-mono text-xs text-text"
              >
                <Badge tone="threat" icon="shield-x">
                  {coreCopy.core.severity.critical}
                </Badge>
                <span>
                  {breakAlert ??
                    `${coreCopy.core.integrity.firstBadLabel}: ${coreCopy.core.common.blockPrefix} ${firstBadIndex}`}
                </span>
              </div>
            )}
          </section>

          <section
            className="flex flex-col gap-2"
            aria-label={coreCopy.core.integrity.flaggedHeading}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
                {coreCopy.core.integrity.flaggedHeading}
              </h3>
              <Stat label="" value={flaggedTransactions.length} size="sm" tone={flaggedTransactions.length > 0 ? 'warn' : 'trust'} />
            </div>

            {flaggedTransactions.length === 0 ? (
              <PanelEmptyState
                message={coreCopy.core.integrity.flaggedEmpty}
                testId="integrity-flagged-empty"
              />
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
                          <span className="truncate font-mono text-xs font-medium text-text">
                            {tx.id}
                          </span>
                          <span className="ml-2 font-sans text-xs text-text-dim">
                            {tx.entityLabel}
                          </span>
                        </div>
                        <Badge
                          tone={highRisk ? 'threat' : 'warn'}
                          icon={highRisk ? 'shield-x' : 'alert-triangle'}
                        >
                          <span className="tabular-nums">
                            {coreCopy.core.integrity.scoreLabel} {tx.score.toFixed(2)}
                          </span>
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {tx.reasons.map((code) => (
                          <Badge key={code} tone={highRisk ? 'threat' : 'warn'}>
                            {reasonLabel(code)}
                          </Badge>
                        ))}
                        {tx.tick !== undefined && (
                          <span className="ml-auto font-mono text-xs tabular-nums text-text-dim">
                            {coreCopy.core.common.tickPrefix}
                            {tx.tick}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section
            className="flex flex-col gap-2"
            aria-label={coreCopy.core.integrity.leaderboardHeading}
          >
            <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
              {coreCopy.core.integrity.leaderboardHeading}
            </h3>

            {leaderboard.length === 0 ? (
              <PanelEmptyState
                message={coreCopy.core.integrity.leaderboardEmpty}
                testId="integrity-leaderboard-empty"
              />
            ) : (
              <ul className="flex flex-col gap-1.5">
                {leaderboard.map((row, idx) => {
                  const tone = trustTone(row.trust);
                  const content = (
                    <>
                      <span className="w-5 font-mono text-xs tabular-nums text-text-dim">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-sans text-xs font-medium text-text">
                            {row.label}
                          </span>
                          <Badge tone={statusTone(row.status)} icon={statusIcon(row.status)}>
                            {coreCopy.core.status[row.status]}
                          </Badge>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <div className="w-20 shrink-0">
                            <Sparkline
                              values={row.history}
                              height={20}
                              width={80}
                              tone={tone}
                              showArea={false}
                              label={`${row.label} ${coreCopy.core.entityCard.trustLabel}`}
                              className="h-5"
                            />
                          </div>
                          <Badge tone={tone} icon={trustIcon(row.trust)}>
                            <span className="tabular-nums">{row.trust.toFixed(2)}</span>
                          </Badge>
                        </div>
                      </div>
                    </>
                  );

                  return (
                    <li key={row.id}>
                      {onSelectEntity ? (
                        <button
                          type="button"
                          onClick={() => onSelectEntity(row.id)}
                          className="flex w-full items-center gap-2 rounded border border-line bg-surface-1 px-2.5 py-2 text-left transition-colors duration-fast ease-out hover:border-text-dim/60 hover:bg-surface-2"
                        >
                          {content}
                        </button>
                      ) : (
                        <div className="flex w-full items-center gap-2 rounded border border-line bg-surface-1 px-2.5 py-2">
                          {content}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </Panel>
  );
}
