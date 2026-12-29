import { extraCopy } from '../../../../config/copy/extra.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Badge, Panel, Stat } from '../../../primitives';

export interface TapeEntry {
  id: string;
  label: string;
  durationHHMM: string;
  captured?: boolean;
  index: number;
}

export interface TapeReplayPanelProps {
  tapes: readonly TapeEntry[];
  selectedTapeId?: string;
  onSelectTape?: (id: string) => void;
  durationHHMM?: string;
  entityCount?: number;
  alertCount?: number;
  hashVerified?: boolean;
  hashShort?: string;
  isMock?: boolean;
  testId?: string;
}

const copy = extraCopy.extra.tapeReplay;
const badgeCopy = extraCopy.extra.badges;

export function TapeReplayPanel({
  tapes,
  selectedTapeId,
  onSelectTape,
  durationHHMM,
  entityCount,
  alertCount,
  hashVerified = true,
  hashShort,
  isMock = false,
  testId = 'panel-tape-replay',
}: TapeReplayPanelProps) {
  const selectedTape = tapes.find((t) => t.id === selectedTapeId) ?? tapes[0] ?? null;

  const action = (
    <div className="flex items-center gap-1.5">
      {isMock && <Badge tone="neutral">{badgeCopy.mock}</Badge>}
    </div>
  );

  return (
    <Panel title={copy.title} action={action} data-testid={testId} className="h-full w-full">
      <div className="flex flex-col gap-3">

        {/* Tape selector */}
        <section aria-label={copy.tapeSelectorLabel}>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">{copy.tapeSelectorLabel}</h3>
            <span className="font-mono text-xs text-text-dim">{copy.missionCapturesLabel}</span>
          </div>
          <ul className="flex flex-col gap-1" role="listbox" aria-label={copy.tapeSelectorLabel}>
            {tapes.map((tape) => {
              const isSelected = tape.id === (selectedTapeId ?? tapes[0]?.id);
              return (
                <li key={tape.id} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => onSelectTape?.(tape.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded border px-2.5 py-2 text-left font-mono text-xs transition-colors duration-fast ease-out focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)] ${
                      isSelected
                        ? 'border-spice/60 bg-spice/8 text-text'
                        : 'border-line bg-surface-1 text-text-dim hover:border-text-dim/50 hover:bg-surface-2'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums text-text-dim">
                        {String(tape.index).padStart(2, '0')}
                      </span>
                      <span className={isSelected ? 'text-text' : ''}>{tape.label}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">{tape.durationHHMM}</span>
                      {tape.captured && (
                        <RegistryIcon name="shield-check" aria-hidden="true" className="h-3.5 w-3.5 text-trust" />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Stats row */}
        {selectedTape && (
          <div className="grid grid-cols-3 gap-2 rounded border border-line bg-surface-2/40 px-3 py-2">
            <Stat
              label={copy.durationLabel}
              value={durationHHMM ?? selectedTape.durationHHMM}
              size="sm"
            />
            <Stat
              label={copy.entitiesLabel}
              value={entityCount !== undefined ? entityCount : '—'}
              size="sm"
            />
            <Stat
              label={copy.alertsLabel}
              value={alertCount !== undefined ? alertCount : '—'}
              size="sm"
            />
          </div>
        )}

        {/* Hash verification bar */}
        <div
          data-testid="tape-hash-bar"
          className={`flex items-center justify-between gap-2 rounded border px-2.5 py-2 ${
            hashVerified
              ? 'border-trust/40 bg-trust/8 text-trust'
              : 'border-warn/50 bg-warn/8 text-warn'
          }`}
          role={hashVerified ? 'status' : 'alert'}
        >
          <span className="flex items-center gap-2">
            <RegistryIcon
              name={hashVerified ? 'shield-check' : 'alert-triangle'}
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0"
            />
            <span className="font-mono text-xs font-semibold uppercase tracking-wide">
              {hashVerified ? copy.hashVerifiedText : copy.hashNotVerifiedText}
            </span>
          </span>
          <span className="flex items-center gap-2 font-sans text-xs">
            <span className="text-text-dim">{copy.digestMatchText}</span>
            {hashShort && (
              <span className="font-mono tabular-nums">{hashShort}</span>
            )}
          </span>
        </div>
      </div>
    </Panel>
  );
}
