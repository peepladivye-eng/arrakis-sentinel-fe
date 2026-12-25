import { coreCopy } from '../../../../config/copy/core.en';
import type { IconName } from '../../../../icons/registry';
import { Badge, Gauge, IconButton, Kbd, Panel } from '../../../primitives';
import { getShortcutKey } from '../shared/keymap';
import { PanelEmptyState, PanelErrorState } from '../shared/state';

export type InjectEventType =
  | 'storm_front'
  | 'worm_surge'
  | 'fraud_burst'
  | 'sensor_spoof'
  | 'ledger_tamper';

export interface EventDockItem {
  type: InjectEventType;
  label: string;
  shortcutAction: string;
  icon: IconName;
  tone: 'warn' | 'threat' | 'spice';
  cooldownTicks: number;
  maxCooldownTicks: number;
}

export interface EventDockProps {
  title?: string;
  events: readonly EventDockItem[];
  disabled?: boolean;
  disabledReason?: string;
  lastInjectedType?: InjectEventType | null;
  isMock?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onInject?: (type: InjectEventType) => void;
  testId?: string;
}

export function EventDock({
  title = coreCopy.core.eventDock.title,
  events,
  disabled = false,
  disabledReason = coreCopy.core.eventDock.disabledTapeHint,
  lastInjectedType = null,
  isMock = false,
  error = null,
  onRetry,
  onInject,
  testId = 'panel-event-dock',
}: EventDockProps) {
  const action = (
    <div className="flex items-center gap-1.5">
      {isMock && <Badge tone="neutral">{coreCopy.core.common.mockLabel}</Badge>}
      {disabled && (
        <Badge tone="warn" icon="alert-triangle">
          {coreCopy.core.common.unknownValue}
        </Badge>
      )}
    </div>
  );

  return (
    <Panel title={title} action={action} data-testid={testId} className="h-full w-full">
      {error ? (
        <PanelErrorState message={error} onRetry={onRetry} testId="event-dock-error" />
      ) : events.length === 0 ? (
        <PanelEmptyState message={coreCopy.core.eventDock.empty} testId="event-dock-empty" />
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            {events.map((evt) => {
              const keyLabel = getShortcutKey(evt.shortcutAction);
              const onCooldown = evt.cooldownTicks > 0;
              const isDisabled = disabled || onCooldown;
              const safeMax = Math.max(1, evt.maxCooldownTicks);
              const readinessPct = onCooldown
                ? Math.max(0, Math.min(100, ((safeMax - evt.cooldownTicks) / safeMax) * 100))
                : 100;
              const isLast = lastInjectedType === evt.type;
              const buttonLabel = keyLabel ? `${evt.label} (${keyLabel})` : evt.label;

              return (
                <div
                  key={evt.type}
                  data-testid={`event-dock-item-${evt.type}`}
                  className="flex min-w-0 flex-1 flex-col items-center gap-1"
                  title={disabled ? disabledReason : onCooldown ? `${evt.cooldownTicks} ${coreCopy.core.eventDock.cooldownSuffix}` : buttonLabel}
                >
                  <div className="relative inline-flex items-center justify-center">
                    <Gauge
                      value={readinessPct}
                      min={0}
                      max={100}
                      size={40}
                      tone={onCooldown ? 'warn' : evt.tone}
                      label=""
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <IconButton
                        icon={evt.icon}
                        label={buttonLabel}
                        variant={isLast ? 'accent' : 'surface'}
                        size="sm"
                        active={isLast}
                        disabled={isDisabled}
                        onClick={() => onInject?.(evt.type)}
                      />
                    </div>
                  </div>
                  <span className="truncate font-sans text-xs text-text">{evt.label}</span>
                  <div className="flex items-center gap-1">
                    {keyLabel && <Kbd size="sm">{keyLabel}</Kbd>}
                    {onCooldown && (
                      <span className="font-mono text-xs tabular-nums text-warn">
                        {evt.cooldownTicks}
                        {coreCopy.core.common.ticksSuffix}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {disabled && (
            <p className="font-mono text-xs text-text-dim" role="status">
              {disabledReason}
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
