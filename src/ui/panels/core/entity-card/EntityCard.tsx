import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, IconButton, Panel, Stat } from '../../../primitives';
import { RegistryIcon } from '../../../../icons/registry';
import {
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
                <RegistryIcon
                  name={entity.entityArtIcon}
                  aria-hidden="true"
                  className="h-9 w-9"
                />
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
                <Badge tone={trustTone(entity.trust)} icon={trustIcon(entity.trust)}>
                  <span className="tabular-nums">{entity.trust.toFixed(2)} / 100</span>
                </Badge>
                <span className="font-mono text-xs text-text-dim">{coreCopy.core.entityCard.trustLabel}</span>
              </div>
            </div>
          </div>

          {/* GPS / Cargo / Fuel telemetry row */}
          {(entity.gpsHours !== undefined || entity.cargoTonnes !== undefined || entity.fuelPercent !== undefined) && (
            <div className="grid grid-cols-3 gap-2">
              {entity.gpsHours !== undefined && (
                <div className="rounded border border-line bg-surface-1 px-2.5 py-1.5">
                  <Stat
                    label={coreCopy.core.entityCard.gpsLabel}
                    value={entity.gpsHours.toFixed(1)}
                    unit="h"
                    size="sm"
                  />
                </div>
              )}
              {entity.cargoTonnes !== undefined && (
                <div className="rounded border border-line bg-surface-1 px-2.5 py-1.5">
                  <Stat
                    label={coreCopy.core.entityCard.cargoLabel}
                    value={entity.cargoTonnes.toFixed(1)}
                    unit={coreCopy.core.common.tonnesSuffix}
                    size="sm"
                  />
                </div>
              )}
              {entity.fuelPercent !== undefined && (
                <div className="rounded border border-line bg-surface-1 px-2.5 py-1.5">
                  <Stat
                    label={coreCopy.core.entityCard.fuelLabel}
                    value={Math.round(entity.fuelPercent)}
                    unit={coreCopy.core.common.percentSuffix}
                    tone={entity.fuelPercent < 20 ? 'threat' : entity.fuelPercent < 40 ? 'warn' : 'trust'}
                    size="sm"
                  />
                </div>
              )}
            </div>
          )}

          {/* Quick actions */}
          {entity.quickActions && entity.quickActions.length > 0 && (
            <section aria-label={coreCopy.core.entityCard.quickActionsHeading} className="flex flex-wrap gap-2">
              {entity.quickActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={action.onPress}
                  aria-label={action.label}
                  className="flex items-center gap-1.5 rounded border border-line bg-surface-2/60 px-2.5 py-1.5 font-sans text-xs text-text transition-colors duration-fast ease-out hover:border-spice/60 hover:text-spice focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
                >
                  <RegistryIcon name={action.icon} aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  {action.label}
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
