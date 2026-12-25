import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, IconButton, Panel, Sparkline, Stat } from '../../../primitives';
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

export interface EntityCardData {
  id: string;
  name: string;
  kindLabel: string;
  status: CoreEntityStatus;
  trust: number;
  trustHistory: readonly number[];
  reasonCodes: readonly string[];
  telemetry?: readonly EntityTelemetryField[];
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

  return (
    <Panel
      title={entity ? `${entity.name} · ${entity.kindLabel}` : coreCopy.core.entityCard.title}
      action={action}
      data-testid={testId}
      className="h-full w-full"
    >
      {error ? (
        <PanelErrorState message={error} onRetry={onRetry} testId="entity-card-error" />
      ) : !entity ? (
        <PanelEmptyState message={coreCopy.core.entityCard.empty} testId="entity-card-empty" />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <Stat
              label={coreCopy.core.entityCard.trustLabel}
              value={entity.trust.toFixed(2)}
              tone={trustTone(entity.trust)}
              size="lg"
            />
            <div className="flex flex-col items-end gap-1">
              <Badge tone={statusTone(entity.status)} icon={statusIcon(entity.status)}>
                {coreCopy.core.status[entity.status]}
              </Badge>
              <Badge tone={trustTone(entity.trust)} icon={trustIcon(entity.trust)}>
                <span className="font-mono text-xs">{entity.id}</span>
              </Badge>
            </div>
          </div>

          <section
            className="flex flex-col gap-1 rounded border border-line bg-surface-1 px-2.5 py-2"
            aria-label={coreCopy.core.entityCard.historyHeading}
          >
            <div className="flex items-center justify-between font-mono text-xs text-text-dim">
              <span>{coreCopy.core.entityCard.historyHeading}</span>
              {entity.trustHistory.length > 0 && (
                <span className="tabular-nums">
                  {Math.min(...entity.trustHistory).toFixed(2)} –{' '}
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

          {entity.telemetry && entity.telemetry.length > 0 && (
            <section className="grid grid-cols-2 gap-2" aria-label={coreCopy.core.entityCard.telemetryHeading}>
              {entity.telemetry.map((field) => (
                <div
                  key={field.label}
                  className="rounded border border-line bg-surface-1 px-2.5 py-1.5"
                >
                  <Stat
                    label={field.label}
                    value={field.value}
                    unit={field.unit}
                    size="sm"
                  />
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </Panel>
  );
}
