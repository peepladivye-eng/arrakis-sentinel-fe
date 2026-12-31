import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, IconButton, Panel, Sparkline, Stat } from '../../../primitives';
import { RegistryIcon } from '../../../../icons/registry';
import {
  reasonLabel,
  statusIcon,
  statusTone,
  trustIcon,
  trustTone,
  type CoreEntityStatus,
} from '../shared/format';
import { PanelEmptyState, PanelErrorState } from '../shared/state';

export interface EntityTelemetryField {
  label: string;
  value: string | number;
  unit?: string;
}

export interface EntityQuickAction {
  id: string;
  icon: string;
  label: string;
  onPress?: () => void;
}

export interface EntityCardData {
  id: string;
  name: string;
  kindLabel: string;
  status: CoreEntityStatus;
  trust: number;
  trustHistory: readonly number[];
  reasonCodes: readonly string[];
  telemetry?: readonly EntityTelemetryField[];
  entityArtIcon?: string;
  gpsHours?: number;
  cargoTonnes?: number;
  fuelPercent?: number;
  route?: string;
  lastFixLabel?: string;
  quickActions?: readonly EntityQuickAction[];
}

export interface EntityCardProps {
  entity: EntityCardData | null;
  isMock?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onClose?: () => void;
  testId?: string;
}

export function EntityCard({
  entity,
  isMock = false,
  error = null,
  onRetry,
  onClose,
  testId = 'panel-entity-card',
}: EntityCardProps) {
  const action = (
    <div className="flex items-center gap-1.5">
      {isMock && <Badge tone="neutral">{coreCopy.core.common.mockLabel}</Badge>}
      {onClose && (
        <IconButton
          icon="close"
          label={coreCopy.core.entityCard.closeLabel}
          variant="ghost"
          size="sm"
          onClick={onClose}
        />
      )}
    </div>
  );

  const panelTitle = entity
    ? `${entity.name} \u00b7 ${entity.kindLabel}`
    : coreCopy.core.entityCard.title;

  return (
    <Panel title={panelTitle} action={action} data-testid={testId} className="h-full w-full">
      {error ? (
        <PanelErrorState message={error} onRetry={onRetry} testId="entity-card-error" />
      ) : !entity ? (
        <PanelEmptyState message={coreCopy.core.entityCard.empty} testId="entity-card-empty" />
      ) : (
        <div className="flex flex-col gap-3">

          {/* Header: entity art + name/route + trust + status */}
          <div className="flex items-start gap-3 rounded border border-line bg-surface-2/50 px-3 py-2">
            {entity.entityArtIcon && (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded bg-surface-2 text-spice">
                <RegistryIcon name={entity.entityArtIcon} aria-hidden="true" className="h-9 w-9" />
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-mono text-sm font-semibold text-text">{entity.name}</div>
                  {entity.route && (
                    <div className="font-sans text-xs text-text-dim">{entity.route}</div>
                  )}
                </div>
                <Badge tone={statusTone(entity.status)} icon={statusIcon(entity.status)}>
                  {coreCopy.core.status[entity.status]}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <Stat label={coreCopy.core.entityCard.trustLabel} value={entity.trust.toFixed(2)} tone={trustTone(entity.trust)} size="sm" />
                <Badge tone={trustTone(entity.trust)} icon={trustIcon(entity.trust)}>
                  <span className="font-mono text-xs">{entity.id}</span>
                </Badge>
              </div>
            </div>
          </div>

          {/* Trust history sparkline */}
          <section
            className="flex flex-col gap-1 rounded border border-line bg-surface-1 px-2.5 py-2"
            aria-label={coreCopy.core.entityCard.historyHeading}
          >
            <div className="flex items-center justify-between font-mono text-xs text-text-dim">
              <span>{coreCopy.core.entityCard.historyHeading}</span>
              {entity.trustHistory.length > 0 && (
                <span className="tabular-nums">
                  {Math.min(...entity.trustHistory).toFixed(2)} \u2013{' '}
                  {Math.max(...entity.trustHistory).toFixed(2)}
                </span>
              )}
            </div>
            <Sparkline
              values={entity.trustHistory}
              tone={trustTone(entity.trust)}
              label={`${entity.name} ${coreCopy.core.entityCard.historyHeading}`}
            />
          </section>

          {/* Reason codes */}
          <section className="flex flex-col gap-1.5" aria-label={coreCopy.core.entityCard.reasonsHeading}>
            <h3 className="font-mono text-xs uppercase tracking-wider text-text-dim">
              {coreCopy.core.entityCard.reasonsHeading}
            </h3>
            {entity.reasonCodes.length === 0 ? (
              <PanelEmptyState
                message={coreCopy.core.entityCard.reasonsEmpty}
                testId="entity-card-reasons-empty"
              />
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {entity.reasonCodes.map((code) => (
                  <Badge
                    key={code}
                    tone={entity.trust < 0.35 ? 'threat' : 'warn'}
                    icon={entity.trust < 0.35 ? 'shield-x' : 'alert-triangle'}
                  >
                    {reasonLabel(code)}
                  </Badge>
                ))}
              </div>
            )}
          </section>

          {/* GPS / Cargo / Fuel telemetry row */}
          {(entity.gpsHours !== undefined || entity.cargoTonnes !== undefined || entity.fuelPercent !== undefined) && (
            <div className="grid grid-cols-3 gap-2">
              {entity.gpsHours !== undefined && (
                <div className="rounded border border-line bg-surface-1 px-2.5 py-1.5">
                  <Stat label={coreCopy.core.entityCard.gpsLabel} value={entity.gpsHours.toFixed(1)} unit="h" size="sm" />
                </div>
              )}
              {entity.cargoTonnes !== undefined && (
                <div className="rounded border border-line bg-surface-1 px-2.5 py-1.5">
                  <Stat label={coreCopy.core.entityCard.cargoLabel} value={entity.cargoTonnes.toFixed(1)} unit={coreCopy.core.common.tonnesSuffix} size="sm" />
                </div>
              )}
              {entity.fuelPercent !== undefined && (
                <div className="rounded border border-line bg-surface-1 px-2.5 py-1.5">
                  <Stat label={coreCopy.core.entityCard.fuelLabel} value={Math.round(entity.fuelPercent)} unit={coreCopy.core.common.percentSuffix} tone={entity.fuelPercent < 20 ? 'threat' : entity.fuelPercent < 40 ? 'warn' : 'trust'} size="sm" />
                </div>
              )}
            </div>
          )}

          {/* Quick actions */}
          {entity.quickActions && entity.quickActions.length > 0 && (
            <section aria-label={coreCopy.core.entityCard.quickActionsHeading} className="flex flex-wrap gap-2">
              {entity.quickActions.map((qa) => (
                <button
                  key={qa.id}
                  type="button"
                  onClick={qa.onPress}
                  aria-label={qa.label}
                  className="flex items-center gap-1.5 rounded border border-line bg-surface-2/60 px-2.5 py-1.5 font-sans text-xs text-text transition-colors duration-fast ease-out hover:border-spice/60 hover:text-spice focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
                >
                  <RegistryIcon name={qa.icon} aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  {qa.label}
                </button>
              ))}
            </section>
          )}

          {/* Last fix footer */}
          {entity.lastFixLabel && (
            <p className="font-mono text-xs text-text-dim">{entity.lastFixLabel}</p>
          )}
        </div>
      )}
    </Panel>
  );
}
