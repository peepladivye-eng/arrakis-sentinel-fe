import type { ReactNode } from 'react';
import { copy } from '../../../../config/copy';
import { coreCopy } from '../../../../config/copy/core.en';
import { shellCopy } from '../../../../config/copy/shell.en';
import { RegistryIcon } from '../../../../icons/registry';
import { Badge, Chip, Gauge, IconButton, Panel } from '../../../primitives';
import { healthTone } from '../shared/format';
import { getShortcutKey } from '../shared/keymap';
import { PanelEmptyState, PanelErrorState } from '../shared/state';

export type TopBarPolicy = 'baseline' | 'sentinel_no_trust' | 'sentinel_full';
export type TopBarSpeed = 1 | 2 | 4 | 8;

export interface TopBarKpi {
  id: 'spice' | 'harvesters' | 'waterMin' | 'flagged';
  label: string;
  value: string | number;
  tone: 'spice' | 'trust' | 'water' | 'warn' | 'threat' | 'neutral';
}

export interface TopBarProps {
  missionHealth: number;
  kpis: readonly TopBarKpi[];
  simTime: string;
  tick: number;
  speed: TopBarSpeed;
  playing: boolean;
  policy: TopBarPolicy;
  role?: string;
  isMock?: boolean;
  error?: string | null;
  isEmpty?: boolean;
  onRetry?: () => void;
  onTogglePlay?: () => void;
  onSpeedChange?: (speed: TopBarSpeed) => void;
  onPolicyChange?: (policy: TopBarPolicy) => void;
  actionsSlot?: ReactNode;
  testId?: string;
  tickTestId?: string;
}

const SPEED_OPTIONS: ReadonlyArray<{ value: TopBarSpeed; action: string }> = [
  { value: 1, action: 'speed1x' },
  { value: 2, action: 'speed2x' },
  { value: 4, action: 'speed4x' },
  { value: 8, action: 'speed8x' },
];

const POLICY_ORDER: readonly TopBarPolicy[] = ['baseline', 'sentinel_no_trust', 'sentinel_full'];

export function TopBar({
  missionHealth,
  kpis,
  simTime,
  tick,
  speed,
  playing,
  policy,
  role,
  isMock = false,
  error = null,
  isEmpty = false,
  onRetry,
  onTogglePlay,
  onSpeedChange,
  onPolicyChange,
  actionsSlot,
  testId = 'panel-top-bar',
  tickTestId = 'mock-tick',
}: TopBarProps) {
  const playKey = getShortcutKey('togglePlay');
  const clampedHealth = Math.max(0, Math.min(100, missionHealth));
  const ringTone = healthTone(clampedHealth);

  const policyLabelMap: Record<TopBarPolicy, string> = {
    baseline: shellCopy.policy.conserve,
    sentinel_no_trust: shellCopy.policy.balanced,
    sentinel_full: shellCopy.policy.extract,
  };

  return (
    <Panel variant="default" data-testid={testId} className="h-full w-full" contentClassName="px-3">
      {error ? (
        <PanelErrorState message={error} onRetry={onRetry} testId="top-bar-error" />
      ) : (
        <div className="flex h-full items-center justify-between gap-3 overflow-hidden">

          {/* â”€â”€ LEFT: Brand + mock badge + role â”€â”€ */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-1.5">
              <RegistryIcon name="brand-dark" width={18} height={18} aria-hidden="true" />
              <span className="whitespace-nowrap font-sans text-base font-medium leading-none tracking-wide text-text">
                {copy.app.title}
              </span>
            </div>
            {isMock && (
              <Badge tone="warn" icon="alert-triangle">
                {copy.app.mockBadge}
              </Badge>
            )}
            {role && (
              <span
                className="hidden shrink-0 items-center rounded px-1.5 py-0.5 font-mono text-xs uppercase lg:inline-flex"
                style={{ background: 'var(--semantic-surface-selected)', color: 'var(--semantic-accent-interactive)' }}
              >
                {role}
              </span>
            )}
          </div>

          {isEmpty ? (
            <PanelEmptyState message={coreCopy.core.topBar.empty} testId="top-bar-empty" />
          ) : (
            <>
              {/* â”€â”€ CENTER: Health gauge + KPIs â”€â”€ */}
              <div className="flex min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden">
                <div
                  className="flex shrink-0 items-center"
                  aria-label={`${coreCopy.core.topBar.healthLabel} ${clampedHealth}${coreCopy.core.common.percentSuffix}`}
                >
                  <Gauge value={clampedHealth} min={0} max={100} size={28} tone={ringTone} label="" unit={coreCopy.core.common.percentSuffix} />
                </div>
                <div className="hidden items-center gap-1 lg:flex">
                  {kpis.map((kpi) => (
                    <Chip key={kpi.id} active tone={kpi.tone} className="px-2 py-0.5">
                      <span className="text-text-dim">{kpi.label}</span>
                      <span className="tabular-nums text-text">{kpi.value}</span>
                    </Chip>
                  ))}
                </div>
              </div>

              {/* â”€â”€ RIGHT: Clock Â· Play/Speed Â· Policy Â· Actions â”€â”€ */}
              <div className="flex shrink-0 items-center gap-2">

                {/* Mission clock */}
                <div
                  className="flex items-center gap-1.5 rounded border border-line bg-surface-1 px-2 py-1 font-mono text-xs"
                  aria-label={coreCopy.core.topBar.clockLabel}
                >
                  <span className="hidden text-text-dim xl:inline">{shellCopy.header.missionClock}</span>
                  <span className="tabular-nums text-text">{simTime}</span>
                  <span className="text-text-dim">{coreCopy.core.common.tickPrefix}</span>
                  <span data-testid={tickTestId} className="tabular-nums text-spice">{tick}</span>
                </div>

                {/* Play button + speed chips (no kbd labels) */}
                <div className="flex items-center gap-0.5" role="group" aria-label={coreCopy.core.topBar.speedLabel}>
                  <IconButton
                    icon={playing ? 'pause' : 'play'}
                    label={playing ? `${coreCopy.core.topBar.pause} (${playKey})` : `${coreCopy.core.topBar.play} (${playKey})`}
                    variant={playing ? 'accent' : 'surface'}
                    size="sm"
                    active={playing}
                    onClick={onTogglePlay}
                  />
                  {SPEED_OPTIONS.map((opt) => {
                    const keyHint = getShortcutKey(opt.action);
                    return (
                      <Chip
                        key={opt.value}
                        active={speed === opt.value}
                        tone="spice"
                        onClick={() => onSpeedChange?.(opt.value)}
                        className="px-1.5 py-0.5"
                        title={keyHint ? `${opt.value}Ã— (${keyHint})` : `${opt.value}Ã—`}
                      >
                        <span className="tabular-nums">{opt.value}{coreCopy.core.topBar.speedFormat}</span>
                      </Chip>
                    );
                  })}
                </div>

                {/* Policy chips */}
                <div className="hidden items-center gap-0.5 xl:flex" role="group" aria-label={coreCopy.core.topBar.policyLabel}>
                  {POLICY_ORDER.map((item) => (
                    <Chip
                      key={item}
                      active={policy === item}
                      tone={item === 'sentinel_full' ? 'trust' : item === 'baseline' ? 'warn' : 'water'}
                      onClick={() => onPolicyChange?.(item)}
                      className="px-2 py-0.5"
                    >
                      {policyLabelMap[item]}
                    </Chip>
                  ))}
                </div>

                {actionsSlot}
              </div>
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
