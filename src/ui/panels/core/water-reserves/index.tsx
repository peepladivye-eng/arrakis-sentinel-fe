import { commandCenterCopy } from '../../../../config/copy/commandCenter.en';
import { Badge, Panel, Stat } from '../../../primitives';

export type WaterStatus = 'stable' | 'low' | 'critical';

export interface WaterReservesPanelProps {
  volumeKl: number | null;
  status: WaterStatus;
  reserveFloorKl: number | null;
  testId?: string;
}

function statusTone(status: WaterStatus): 'trust' | 'warn' | 'threat' {
  if (status === 'critical') return 'threat';
  if (status === 'low') return 'warn';
  return 'trust';
}

function statusLabel(status: WaterStatus): string {
  if (status === 'critical') return commandCenterCopy.waterReserves.statusCritical;
  if (status === 'low') return commandCenterCopy.waterReserves.statusLow;
  return commandCenterCopy.waterReserves.statusStable;
}

export function WaterReservesPanel({
  volumeKl,
  status,
  reserveFloorKl,
  testId = 'panel-water-reserves',
}: WaterReservesPanelProps) {
  const action = (
    <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>
  );

  return (
    <Panel
      title={commandCenterCopy.waterReserves.title}
      action={action}
      data-testid={testId}
      className="h-full w-full"
    >
      <div className="flex flex-col gap-2">
        <Stat
          label=""
          value={
            volumeKl !== null
              ? volumeKl.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
              : '—'
          }
          unit={commandCenterCopy.waterReserves.unit}
          tone={statusTone(status)}
          size="lg"
        />
        {reserveFloorKl !== null && (
          <div className="flex items-center gap-1 font-mono text-xs">
            <span style={{ color: 'var(--semantic-text-secondary)' }}>
              {commandCenterCopy.waterReserves.reserveFloorLabel}
            </span>
            <span className="tabular-nums text-text">
              {reserveFloorKl.toFixed(1)} {commandCenterCopy.waterReserves.unit}
            </span>
          </div>
        )}
      </div>
    </Panel>
  );
}
