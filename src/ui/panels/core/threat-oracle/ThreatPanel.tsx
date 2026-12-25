import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, Chip, Panel, Stat } from '../../../primitives';
import {
  formatMinutes,
  reasonLabel,
  severityIcon,
  severityTone,
  type CoreAlertSeverity,
} from '../shared/format';
import { PanelEmptyState, PanelErrorState } from '../shared/state';

export interface ThreatHotspot {
  id: string;
  cellLabel: string;
  probability: number;
  etaMinutes: number;
  drivers: readonly string[];
}

export interface ThreatStormInfo {
  active: boolean;
  etaMinutes: number | null;
  heading?: string;
}

export interface ThreatAlert {
  id: string;
  severity: CoreAlertSeverity;
  text: string;
}

export interface ThreatPanelProps {
  title?: string;
  hotspots: readonly ThreatHotspot[];
  storm: ThreatStormInfo;
  calibrated: boolean;
  selectedHotspotId?: string | null;
  alerts?: readonly ThreatAlert[];
  isMock?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onToggleCalibration?: (nextCalibrated: boolean) => void;
  onSelectHotspot?: (hotspotId: string) => void;
  testId?: string;
}

function hotspotTone(probability: number): 'threat' | 'warn' | 'trust' {
  if (probability >= 0.6) return 'threat';
  if (probability >= 0.3) return 'warn';
  return 'trust';
}

function hotspotIcon(probability: number): 'shield-x' | 'alert-triangle' | 'shield-check' {
  if (probability >= 0.6) return 'shield-x';
  if (probability >= 0.3) return 'alert-triangle';
  return 'shield-check';
}

export function ThreatPanel({
  title = coreCopy.core.threat.title,
  hotspots,
  storm,
  calibrated,
  selectedHotspotId = null,
  alerts = [],
  isMock = false,
  error = null,
  onRetry,
  onToggleCalibration,
  onSelectHotspot,
  testId = 'panel-threat-oracle',
}: ThreatPanelProps) {
  const action = (
    <div className="flex items-center gap-1.5">
      {isMock && <Badge tone="neutral">{coreCopy.core.common.mockLabel}</Badge>}
      <Chip
        active={calibrated}
        tone={calibrated ? 'trust' : 'warn'}
        onClick={() => onToggleCalibration?.(!calibrated)}
        className="px-2 py-0.5"
      >
        <span className="sr-only">{coreCopy.core.threat.calibrationToggleLabel}: </span>
        {calibrated ? coreCopy.core.threat.calibrated : coreCopy.core.threat.raw}
      </Chip>
    </div>
  );

  return (
    <Panel title={title} action={action} data-testid={testId} className="h-full w-full">
      {error ? (
        <PanelErrorState message={error} onRetry={onRetry} testId="threat-error" />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 rounded border border-line bg-surface-2/60 px-2.5 py-2">
            <Stat
              label={coreCopy.core.threat.stormLabel}
              value={
                storm.active && storm.etaMinutes !== null
                  ? formatMinutes(storm.etaMinutes)
                  : coreCopy.core.threat.stormClear
              }
              tone={storm.active ? 'warn' : 'trust'}
              size="sm"
              delta={storm.heading}
            />
            <Badge
              tone={storm.active ? 'warn' : 'trust'}
              icon={storm.active ? 'alert-triangle' : 'shield-check'}
            >
              {storm.active
                ? coreCopy.core.threat.stormApproaching
                : coreCopy.core.threat.stormClear}
            </Badge>
          </div>

          {alerts.length > 0 && (
            <ul className="flex flex-col gap-1.5" aria-label={coreCopy.core.threat.alertPrefix}>
              {alerts.map((alert) => (
                <li
                  key={alert.id}
                  role={alert.severity === 'critical' ? 'alert' : 'status'}
                  className="flex items-start gap-2 rounded border border-line bg-surface-1 px-2 py-1.5"
                >
                  <Badge tone={severityTone(alert.severity)} icon={severityIcon(alert.severity)}>
                    {coreCopy.core.severity[alert.severity]}
                  </Badge>
                  <span className="font-mono text-xs text-text">{alert.text}</span>
                </li>
              ))}
            </ul>
          )}

          {hotspots.length === 0 ? (
            <PanelEmptyState message={coreCopy.core.threat.empty} testId="threat-empty" />
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-[1fr_auto_auto] gap-2 px-1 font-mono text-xs uppercase text-text-dim">
                <span>{coreCopy.core.threat.hotspotColumn}</span>
                <span>{coreCopy.core.threat.probColumn}</span>
                <span>{coreCopy.core.threat.etaColumn}</span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {hotspots.map((spot) => {
                  const selected = selectedHotspotId === spot.id;
                  const tone = hotspotTone(spot.probability);
                  const rowContent = (
                    <>
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium text-text">
                          {spot.cellLabel}
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge tone={tone} icon={hotspotIcon(spot.probability)}>
                            <span className="tabular-nums">{spot.probability.toFixed(2)}</span>
                          </Badge>
                          <span className="font-mono text-xs tabular-nums text-text-dim">
                            {formatMinutes(spot.etaMinutes)}
                          </span>
                        </div>
                      </div>
                      {spot.drivers.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {spot.drivers.map((driver) => (
                            <Badge key={driver} tone="neutral">
                              {reasonLabel(driver)}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </>
                  );

                  return (
                    <li key={spot.id}>
                      {onSelectHotspot ? (
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onSelectHotspot(spot.id)}
                          className={`flex w-full flex-col gap-1.5 rounded border px-2.5 py-2 text-left transition-colors duration-fast ease-out ${
                            selected
                              ? 'border-spice bg-spice/10'
                              : 'border-line bg-surface-1 hover:border-text-dim/60 hover:bg-surface-2'
                          }`}
                        >
                          {rowContent}
                        </button>
                      ) : (
                        <div
                          className={`flex w-full flex-col gap-1.5 rounded border px-2.5 py-2 ${
                            selected ? 'border-spice bg-spice/10' : 'border-line bg-surface-1'
                          }`}
                        >
                          {rowContent}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
