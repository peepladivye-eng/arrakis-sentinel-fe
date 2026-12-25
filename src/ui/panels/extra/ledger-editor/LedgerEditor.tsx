import { useState } from 'react';
import { extraCopy } from '../../../../config/copy/extra.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Badge, Panel } from '../../../primitives';

export interface LedgerBlock {
  readonly index: number;
  readonly hash: string;
  readonly prevHash: string;
  readonly ownerId: string;
  readonly payloadSummary: string;
  readonly valid: boolean;
  readonly edited?: boolean;
}

export interface LedgerEditorProps {
  readonly blocks: readonly LedgerBlock[];
  readonly judgeMode: boolean;
  readonly firstBadIndex?: number | null;
  readonly onEditBlock?: (index: number, newPayload: string) => void;
  readonly onVerify?: () => void;
  readonly dataSource?: 'mock' | 'measured';
  readonly title?: string;
  readonly className?: string;
}

const copy = extraCopy.extra.ledgerEditor;
const badgeCopy = extraCopy.extra.badges;

function shortHash(hash: string): string {
  return hash.length > 12 ? `${hash.slice(0, 6)}…${hash.slice(-4)}` : hash;
}

export function LedgerEditor({
  blocks,
  judgeMode,
  firstBadIndex = null,
  onEditBlock,
  onVerify,
  dataSource,
  title = copy.title,
  className = '',
}: LedgerEditorProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draftPayload, setDraftPayload] = useState<string>('');

  const activeEditingIndex = judgeMode ? editingIndex : null;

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
      <Badge
        tone={judgeMode ? 'spice' : 'neutral'}
        icon={judgeMode ? 'alert-triangle' : 'shield-check'}
      >
        {judgeMode ? copy.judgeModeActive : copy.judgeModeLocked}
      </Badge>
    </div>
  );

  function startEdit(block: LedgerBlock) {
    if (!judgeMode) return;
    setEditingIndex(block.index);
    setDraftPayload(block.payloadSummary);
  }

  function cancelEdit() {
    setEditingIndex(null);
    setDraftPayload('');
  }

  function commitEdit(index: number) {
    if (!judgeMode) return;
    onEditBlock?.(index, draftPayload);
    setEditingIndex(null);
    setDraftPayload('');
  }

  return (
    <Panel
      title={title}
      action={headerAction}
      data-testid="panel-ledger-editor-content"
      className={className}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-panel-border bg-surface-2/40 px-3 py-2 text-xs">
          <span className="font-sans text-text-dim">{copy.demoNotice}</span>
          {onVerify && (
            <button
              type="button"
              data-testid="ledger-verify-btn"
              onClick={onVerify}
              className="rounded border border-line bg-surface-2 px-2.5 py-1 font-mono text-xs text-text transition-colors duration-fast ease-out hover:border-spice hover:text-spice"
            >
              {copy.verifyButton}
            </button>
          )}
        </div>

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

        {!judgeMode && (
          <p className="font-sans text-xs text-text-dim" data-testid="ledger-locked-hint">
            {copy.lockedHint}
          </p>
        )}

        {blocks.length === 0 ? (
          <p className="py-4 text-center font-sans text-xs text-text-dim">{copy.empty}</p>
        ) : (
          <ul data-testid="ledger-block-list" className="flex flex-col gap-2">
            {blocks.map((block) => {
              const isEditing = activeEditingIndex === block.index;
              const isBad = !block.valid || (firstBadIndex !== null && block.index >= firstBadIndex);

              return (
                <li
                  key={block.index}
                  data-testid={`ledger-block-${block.index}`}
                  className={`flex flex-col gap-2 rounded border p-3 text-xs ${
                    isBad
                      ? 'border-threat/50 bg-threat/10'
                      : 'border-panel-border bg-surface-2/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 font-mono">
                      <span className="tabular-nums text-spice">
                        {copy.fields.blockPrefix}
                        {block.index}
                      </span>
                      <span className="text-text-dim">
                        {copy.fields.owner}: <span className="text-text">{block.ownerId}</span>
                      </span>
                      <span className="tabular-nums text-text-dim" title={block.hash}>
                        {copy.fields.hash}: {shortHash(block.hash)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {block.edited && <Badge tone="warn">{copy.badges.edited}</Badge>}
                      <Badge
                        tone={isBad ? 'threat' : 'trust'}
                        icon={isBad ? 'shield-x' : 'shield-check'}
                      >
                        {isBad ? copy.badges.tampered : copy.badges.valid}
                      </Badge>
                      {!isEditing && (
                        <button
                          type="button"
                          disabled={!judgeMode}
                          data-testid={`ledger-edit-btn-${block.index}`}
                          onClick={() => startEdit(block)}
                          className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-xs text-text transition-colors duration-fast ease-out hover:border-spice hover:text-spice disabled:cursor-not-allowed disabled:opacity-40"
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
                        disabled={!judgeMode}
                        value={draftPayload}
                        onChange={(e) => setDraftPayload(e.target.value)}
                        className="min-w-[12rem] flex-1 rounded border border-spice/60 bg-bg px-2.5 py-1 font-mono text-xs text-text focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                      />
                      <button
                        type="button"
                        disabled={!judgeMode}
                        data-testid={`ledger-save-btn-${block.index}`}
                        onClick={() => commitEdit(block.index)}
                        className="rounded border border-spice bg-spice/20 px-2.5 py-1 font-mono text-xs text-spice transition-colors duration-fast ease-out hover:bg-spice/30 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {copy.actions.save}
                      </button>
                      <button
                        type="button"
                        onClick={cancelEdit}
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
        )}
      </div>
    </Panel>
  );
}
