import { commandCenterCopy } from '../../../../config/copy/commandCenter.en';
import { Badge, Panel, Stat } from '../../../primitives';

export type IntegrityStatus = 'ok' | 'watch' | 'critical';

export interface AssetIntegrityPanelProps {
  integrityPct: number | null;
  status: IntegrityStatus;
  lowestEntityLabel: string | null;
  lowestEntityPct: number | null;
  testId?: string;
}

function statusTone(status: IntegrityStatus): 'trust' | 'warn' | 'threat' {
  if (status === 'critical') return 'threat';
  if (status === 'watch') return 'warn';
  return 'trust';
}

function statusLabel(status: IntegrityStatus): string {
  if (status === 'critical') return commandCenterCopy.assetIntegrity.statusCritical;
  if (status === 'watch') return commandCenterCopy.assetIntegrity.statusWatch;
  return commandCenterCopy.assetIntegrity.statusOk;
}

export function AssetIntegrityPanel({
  integrityPct,
  status,
  lowestEntityLabel,
  lowestEntityPct,
  testId = 'panel-asset-integrity',
}: AssetIntegrityPanelProps) {
  const action = (
    <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>
  );

  return (
    <Panel
      title={commandCenterCopy.assetIntegrity.title}
      action={action}
      data-testid={testId}
      className="h-full w-full"
    >
      <div className="flex flex-col gap-2">
        <Stat
          label=""
          value={integrityPct !== null ? String(Math.round(integrityPct)) : '—'}
          unit={commandCenterCopy.assetIntegrity.unit}
          tone={statusTone(status)}
          size="lg"
        />
        {lowestEntityLabel !== null && lowestEntityPct !== null && (
          <div className="flex items-center gap-1 font-mono text-xs">
            <span style={{ color: 'var(--semantic-text-secondary)' }}>
              {commandCenterCopy.assetIntegrity.lowestLabel}
            </span>
            <span className="text-text">{lowestEntityLabel}</span>
            <span className="tabular-nums text-text">{lowestEntityPct}%</span>
          </div>
        )}
      </div>
    </Panel>
  );
}
