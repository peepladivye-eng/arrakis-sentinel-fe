import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, Chip, Panel, Stat } from '../../../primitives';
import { RegistryIcon } from '../../../../icons/registry';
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
  score: number;        // 0-100 integer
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
  upperBound?: boolean;
  selectedHotspotId?: string | null;
  alerts?: readonly ThreatAlert[];
  isMock?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onToggleCalibration?: (nextCalibrated: boolean) => void;
  onToggleUpperBound?: (next: boolean) => void;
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
  upperBound = true,
  selectedHotspotId = null,
  alerts = [],
  isMock = false,
  error = null,
  onRetry,
  onToggleCalibration,
  onToggleUpperBound,
  onSelectHotspot,
  testId = 'panel-threat-oracle',
}: ThreatPanelProps) {
  const action = (
    <div className="flex items-center gap-1.5">
      {isMock && <Badge tone="neutral">{coreCopy.core.common.mockLabel}</Badge>}
      <Chip
        active={upperBound}
        tone={upperBound ? 'warn' : 'neutral'}
        onClick={() => onToggleUpperBound?.(!upperBound)}
      >
        <span className="sr-only">{coreCopy.core.threat.upperBoundLabel}: </span>
        {upperBound ? coreCopy.core.threat.upperBoundLabel : coreCopy.core.threat.ninetiethPctLabel}
      </Chip>
      <Chip
        active={calibrated}
        tone={calibrated ? 'trust' : 'warn'}
        onClick={() => onToggleCalibration?.(!calibrated)}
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
          {/* Storm nowcast bar */}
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

          {/* Column headers */}
          {hotspots.length > 0 && (
            <div className="grid grid-cols-[1.5rem_1fr_auto_auto_auto] items-center gap-x-2 px-1 font-mono text-xs uppercase tracking-wide text-text-dim">
              <span>{coreCopy.core.threat.rankColumn}</span>
              <span>{coreCopy.core.threat.hotspotColumn}</span>
              <span>{coreCopy.core.threat.probColumn}</span>
              <span className="text-right">{coreCopy.core.threat.scoreColumn}</span>
              <span className="text-right">{coreCopy.core.threat.focusColumn}</span>
            </div>
          )}

          {hotspots.length === 0 ? (
            <PanelEmptyState message={coreCopy.core.threat.empty} testId="threat-empty" />
          ) : (
            <ul className="flex flex-col gap-1.5">
              {hotspots.map((spot, idx) => {
                const selected = selectedHotspotId === spot.id;
                const tone = hotspotTone(spot.probability);
                const rowContent = (
                  <div className="grid grid-cols-[1.5rem_1fr_auto_auto_auto] items-center gap-x-2">
                    <span className="font-mono text-xs tabular-nums text-text-dim">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate font-mono text-xs font-medium text-text">
                        {spot.cellLabel}
                      </span>
                      {spot.drivers.length > 0 && (
                        <span className="truncate font-sans text-xs text-text-dim">
                          {spot.drivers.map((d) => reasonLabel(d)).join(', ')}
                        </span>
                      )}
                    </div>
                    <Badge tone={tone} icon={hotspotIcon(spot.probability)}>
                      <span className="tabular-nums">{spot.probability.toFixed(2)}</span>
                    </Badge>
                    <span className="font-mono text-sm tabular-nums font-semibold text-text">
                      {spot.score}
                    </span>
                    <button
                      type="button"
                      aria-label={`${coreCopy.core.threat.focusButtonLabel} ${spot.cellLabel}`}
                      onClick={(e) => { e.stopPropagation(); onSelectHotspot?.(spot.id); }}
                      className="flex h-6 w-6 items-center justify-center rounded border border-line bg-surface-2/60 text-text-dim transition-colors duration-fast ease-out hover:border-spice hover:text-spice focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]"
                    >
                      <RegistryIcon name="crosshair" aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );

                return (
                  <li key={spot.id}>
                    {onSelectHotspot ? (
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onSelectHotspot(spot.id)}
                        className={`w-full rounded border px-2.5 py-2 text-left transition-colors duration-fast ease-out focus-visible:ring-2 focus-visible:ring-[var(--accent-interactive)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)] ${
                          selected
                            ? 'border-spice bg-spice/10'
                            : 'border-line bg-surface-1 hover:border-text-dim/60 hover:bg-surface-2'
                        }`}
                      >
                        {rowContent}
                      </button>
                    ) : (
                      <div
                        className={`rounded border px-2.5 py-2 ${
                          selected ? 'border-spice bg-spice/10' : 'border-line bg-surface-1'
                        }`}
                      >
                        {rowContent}
                      </div>
                    )}
                  </li>
                );
              })}

              {/* Storm nowcast sub-row */}
              {storm.active && storm.heading && (
                <li className="flex items-center gap-2 rounded border border-warn/40 bg-warn/8 px-2.5 py-2">
                  <span className="font-mono text-xs uppercase tracking-wide text-warn">
                    {coreCopy.core.threat.stormNowcastLabel}
                  </span>
                  <span className="font-mono text-xs text-text-dim">{storm.heading}</span>
                  {storm.etaMinutes !== null && (
                    <Badge tone="warn" icon="alert-triangle">
                      {formatMinutes(storm.etaMinutes)}
                    </Badge>
                  )}
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
