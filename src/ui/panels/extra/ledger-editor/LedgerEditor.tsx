import { useState } from 'react';
import { extraCopy } from '../../../../config/copy/extra.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Badge, Panel } from '../../../primitives';

/* ---- Legacy block types kept for compat ---- */
export interface LedgerBlock {
  readonly index: number;
  readonly hash: string;
  readonly prevHash: string;
  readonly ownerId: string;
  readonly payloadSummary: string;
  readonly valid: boolean;
  readonly edited?: boolean;
}

/* ---- New escrow sandbox types ---- */
export interface EscrowEntry {
  readonly id: string;
  readonly beneficiary: string;
  readonly amountSol: number;
  readonly reasonCode: string;
  readonly checkpointHash: string;
}

export interface RecordedEntry {
  readonly amountSol: number;
  readonly checkpointHash: string;
}

export interface LedgerEditorProps {
  readonly blocks?: readonly LedgerBlock[];
  readonly judgeMode: boolean;
  readonly firstBadIndex?: number | null;
  readonly escrowEntry?: EscrowEntry | null;
  readonly recordedEntry?: RecordedEntry | null;
  readonly onEditBlock?: (index: number, newPayload: string) => void;
  readonly onVerify?: () => void;
  readonly onAmountChange?: (newAmount: number) => void;
  readonly onReasonChange?: (newReason: string) => void;
  readonly onDiscard?: () => void;
  readonly dataSource?: 'mock' | 'measured';
  readonly title?: string;
  readonly className?: string;
}

const copy = extraCopy.extra.ledgerEditor;
const badgeCopy = extraCopy.extra.badges;

function shortHash(hash: string): string {
  return hash.length > 12 ? `${hash.slice(0, 6)}\u2026${hash.slice(-4)}` : hash;
}

export function LedgerEditor({
  blocks = [],
  judgeMode,
  firstBadIndex = null,
  escrowEntry = null,
  recordedEntry = null,
  onEditBlock,
  onAmountChange,
  onReasonChange,
  onDiscard,
  dataSource,
  title = copy.title,
  className = '',
}: LedgerEditorProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draftPayload, setDraftPayload] = useState<string>('');
  const [draftAmount, setDraftAmount] = useState<string>(
    escrowEntry ? String(escrowEntry.amountSol) : '',
  );
  const [draftReason, setDraftReason] = useState<string>(
    escrowEntry ? escrowEntry.reasonCode : '',
  );

  const hasMismatch =
    escrowEntry !== null &&
    recordedEntry !== null &&
    Number(draftAmount) !== recordedEntry.amountSol;

  const headerAction = (
    <div className="flex items-center gap-2">
      {dataSource && (
        <Badge
          tone={dataSource === 'measured' ? 'trust' : 'warn'}
          icon={dataSource === 'measured' ? 'shield-check' : 'alert-triangle'}
        >
          {dataSource === 'measured' ? badgeCopy.measured : badgeCopy.mock}
        </Badge>
      )}
      <Badge tone="spice">{badgeCopy.sandbox}</Badge>
      <Badge tone={judgeMode ? 'spice' : 'neutral'} icon={judgeMode ? 'alert-triangle' : 'shield-check'}>
        {judgeMode ? copy.judgeModeActive : copy.judgeModeLocked}
      </Badge>
    </div>
  );

  return (
    <Panel title={title} action={headerAction} data-testid="panel-ledger-editor-content" className={className}>
      <div className="flex flex-col gap-3">

        {/* Escrow entry form */}
        {escrowEntry && (
          <section aria-label={copy.escrowEntryLabel} className="flex flex-col gap-2">
            <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">{copy.escrowEntryLabel}</h3>

            <div className="grid grid-cols-2 gap-2">
              {/* Entry ID */}
              <div className="rounded border border-line bg-surface-2/40 px-2.5 py-2">
                <div className="font-mono text-xs text-text-dim">{copy.entryIdLabel}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-spice">{escrowEntry.id}</div>
              </div>
              {/* Beneficiary */}
              <div className="rounded border border-line bg-surface-2/40 px-2.5 py-2">
                <div className="font-mono text-xs text-text-dim">{copy.beneficiaryLabel}</div>
                <div className="mt-0.5 font-mono text-sm text-text">{escrowEntry.beneficiary}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {/* Amount */}
              <div className="rounded border border-line bg-surface-2/40 px-2.5 py-2">
                <div className="font-mono text-xs text-text-dim">{copy.amountLabel}</div>
                {judgeMode ? (
                  <input
                    type="number"
                    aria-label={copy.amountLabel}
                    data-testid="escrow-amount-input"
                    value={draftAmount}
                    onChange={(e) => {
                      setDraftAmount(e.target.value);
                      const n = Number(e.target.value);
                      if (!Number.isNaN(n)) onAmountChange?.(n);
                    }}
                    className="mt-0.5 w-full rounded border border-spice/60 bg-bg px-1.5 py-0.5 font-mono text-sm text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
                  />
                ) : (
                  <div className="mt-0.5 font-mono text-sm text-text">{Number(draftAmount || escrowEntry.amountSol).toLocaleString('en-US')}</div>
                )}
              </div>
              {/* Reason code */}
              <div className="rounded border border-line bg-surface-2/40 px-2.5 py-2">
                <div className="font-mono text-xs text-text-dim">{copy.reasonCodeLabel}</div>
                {judgeMode ? (
                  <input
                    type="text"
                    aria-label={copy.reasonCodeLabel}
                    data-testid="escrow-reason-input"
                    value={draftReason}
                    onChange={(e) => {
                      setDraftReason(e.target.value);
                      onReasonChange?.(e.target.value);
                    }}
                    className="mt-0.5 w-full rounded border border-spice/60 bg-bg px-1.5 py-0.5 font-mono text-sm text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
                  />
                ) : (
                  <div className="mt-0.5 font-mono text-sm text-text">{draftReason || escrowEntry.reasonCode}</div>
                )}
              </div>
            </div>

            {/* Comparison strip (recorded vs draft) */}
            {recordedEntry && (
              <div className="grid grid-cols-3 gap-2 rounded border border-line bg-surface-2/30 px-2.5 py-2 font-mono text-xs">
                <div>
                  <div className="text-text-dim">{copy.committedLabel}</div>
                  <div className="tabular-nums text-text">{recordedEntry.amountSol.toLocaleString('en-US')} SOL</div>
                </div>
                <div>
                  <div className="text-text-dim">{copy.draftLabel}</div>
                  <div className={`tabular-nums ${hasMismatch ? 'text-threat' : 'text-trust'}`}>
                    {Number(draftAmount || escrowEntry.amountSol).toLocaleString('en-US')} SOL
                  </div>
                </div>
                <div>
                  <div className="text-text-dim">{copy.changeLabel}</div>
                  <div className={`tabular-nums ${hasMismatch ? 'text-threat' : 'text-trust'}`}>
                    {hasMismatch
                      ? `+${(Number(draftAmount) - recordedEntry.amountSol).toLocaleString('en-US')} SOL`
                      : '0 SOL'}
                  </div>
                </div>
              </div>
            )}

            {/* Hash-break / chain-intact banner */}
            {recordedEntry && (
              <div
                role={hasMismatch ? 'alert' : 'status'}
                data-testid="ledger-hash-banner"
                className={`flex flex-col gap-1 rounded border px-3 py-2 ${
                  hasMismatch
                    ? 'border-threat/60 bg-threat/10'
                    : 'border-trust/40 bg-trust/8'
                }`}
              >
                <div className="flex items-center gap-2">
                  <RegistryIcon
                    name={hasMismatch ? 'alert-triangle' : 'shield-check'}
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 shrink-0 ${hasMismatch ? 'text-threat' : 'text-trust'}`}
                  />
                  <span className={`font-mono text-xs font-semibold ${hasMismatch ? 'text-threat' : 'text-trust'}`}>
                    {hasMismatch ? copy.hashBreakHeading : copy.chainIntactHeading}
                  </span>
                </div>
                <p className="font-sans text-xs text-text-dim">
                  {hasMismatch ? copy.hashBreakDetail : copy.chainIntactDetail}
                </p>
                {hasMismatch && (
                  <p className="font-mono text-xs text-threat">
                    {escrowEntry.id} {copy.hashBreakFailsVerification}
                  </p>
                )}
                {!hasMismatch && recordedEntry && (
                  <p className="font-mono text-xs text-text-dim">
                    {escrowEntry.id} \u2013 {shortHash(recordedEntry.checkpointHash)} \u2013 {shortHash(escrowEntry.checkpointHash)}
                  </p>
                )}
              </div>
            )}

            {/* Action row */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onDiscard}
                data-testid="ledger-discard-btn"
                className="rounded border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs text-text-dim transition-colors duration-fast ease-out hover:border-text-dim/60 hover:text-text focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
              >
                {copy.discardButton}
              </button>
              <button
                type="button"
                disabled
                data-testid="ledger-publish-btn"
                className="flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs text-text-dim opacity-60"
                aria-disabled="true"
              >
                <RegistryIcon name="shield-x" aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                {copy.publishBlockedButton}
              </button>
            </div>
          </section>
        )}

        {/* Write lock note */}
        {!judgeMode && (
          <p className="font-mono text-xs text-text-dim" data-testid="ledger-write-lock">
            {copy.writeLockNote}
          </p>
        )}

        {/* Legacy block list (shown when escrowEntry not present) */}
        {!escrowEntry && blocks.length > 0 && (
          <>
            <div
              data-testid="ledger-status-banner"
              className={`flex items-center gap-2 rounded border px-3 py-2 font-mono text-xs ${
                firstBadIndex !== null
                  ? 'border-threat/60 bg-threat/10 text-threat'
                  : 'border-trust/40 bg-trust/10 text-trust'
              }`}
            >
              <RegistryIcon
                name={firstBadIndex !== null ? 'shield-x' : 'shield-check'}
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0"
              />
              <span>
                {firstBadIndex !== null
                  ? `${copy.firstBadPrefix} ${copy.fields.blockPrefix}${firstBadIndex}`
                  : copy.chainValid}
              </span>
            </div>

            <ul data-testid="ledger-block-list" className="flex flex-col gap-2">
              {blocks.map((block) => {
                const isEditing = judgeMode && editingIndex === block.index;
                const isBad = !block.valid || (firstBadIndex !== null && block.index >= firstBadIndex);
                return (
                  <li
                    key={block.index}
                    data-testid={`ledger-block-${block.index}`}
                    className={`flex flex-col gap-2 rounded border p-3 text-xs ${
                      isBad ? 'border-threat/50 bg-threat/10' : 'border-panel-border bg-surface-2/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-spice tabular-nums">
                        {copy.fields.blockPrefix}{block.index}
                      </span>
                      <div className="flex items-center gap-2">
                        {block.edited && <Badge tone="warn">{copy.badges.edited}</Badge>}
                        <Badge tone={isBad ? 'threat' : 'trust'} icon={isBad ? 'shield-x' : 'shield-check'}>
                          {isBad ? copy.badges.tampered : copy.badges.valid}
                        </Badge>
                        {!isEditing && (
                          <button
                            type="button"
                            disabled={!judgeMode}
                            data-testid={`ledger-edit-btn-${block.index}`}
                            onClick={() => { setEditingIndex(block.index); setDraftPayload(block.payloadSummary); }}
                            className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-xs text-text transition-colors duration-fast ease-out hover:border-spice hover:text-spice disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
                          >
                            {copy.actions.edit}
                          </button>
                        )}
                      </div>
                    </div>
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          aria-label={`${copy.inputLabel} ${copy.fields.blockPrefix}${block.index}`}
                          data-testid={`ledger-edit-input-${block.index}`}
                          value={draftPayload}
                          onChange={(e) => setDraftPayload(e.target.value)}
                          className="min-w-[12rem] flex-1 rounded border border-spice/60 bg-bg px-2.5 py-1 font-mono text-xs text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
                        />
                        <button
                          type="button"
                          data-testid={`ledger-save-btn-${block.index}`}
                          onClick={() => { onEditBlock?.(block.index, draftPayload); setEditingIndex(null); setDraftPayload(''); }}
                          className="rounded border border-spice bg-spice/20 px-2.5 py-1 font-mono text-xs text-spice transition-colors duration-fast ease-out hover:bg-spice/30 focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
                        >
                          {copy.actions.save}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setEditingIndex(null); setDraftPayload(''); }}
                          className="rounded border border-line bg-surface-2 px-2.5 py-1 font-mono text-xs text-text-dim transition-colors duration-fast ease-out hover:text-text"
                        >
                          {copy.actions.cancel}
                        </button>
                      </div>
                    ) : (
                      <div className="font-mono text-text">
                        <span className="text-text-dim">{copy.fields.payload}: </span>
                        <span>{block.payloadSummary}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </Panel>
  );
}
