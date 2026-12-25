import { scaleLinear } from 'd3-scale';
import { line as d3Line } from 'd3-shape';
import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, IconButton, Kbd, Panel } from '../../../primitives';
import { severityIcon, severityTone, type CoreAlertSeverity } from '../shared/format';
import { getShortcutKey } from '../shared/keymap';
import { PanelEmptyState, PanelErrorState } from '../shared/state';

export interface TimelineEventMarker {
  id: string;
  tick: number;
  label: string;
  severity: CoreAlertSeverity;
}

export interface TimelineLanePoint {
  tick: number;
  forecast: number;
  actual: number | null;
}

export interface TimelineProps {
  minTick: number;
  maxTick: number;
  currentTick: number;
  playing: boolean;
  markers: readonly TimelineEventMarker[];
  lane: readonly TimelineLanePoint[];
  isMock?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSeek?: (tick: number) => void;
  onTogglePlay?: () => void;
  onStepBack?: () => void;
  onStepForward?: () => void;
  onSelectMarker?: (markerId: string) => void;
  testId?: string;
}

export function Timeline({
  minTick,
  maxTick,
  currentTick,
  playing,
  markers,
  lane,
  isMock = false,
  error = null,
  onRetry,
  onSeek,
  onTogglePlay,
  onStepBack,
  onStepForward,
  onSelectMarker,
  testId = 'panel-timeline',
}: TimelineProps) {
  const playKey = getShortcutKey('togglePlay');
  const backKey = getShortcutKey('stepBack');
  const forwardKey = getShortcutKey('stepForward');

  const safeMin = minTick;
  const safeMax = Math.max(minTick + 1, maxTick);
  const clampedTick = Math.max(safeMin, Math.min(safeMax, currentTick));
  const empty = maxTick <= minTick && markers.length === 0 && lane.length === 0;

  const laneWidth = 520;
  const laneHeight = 32;
  const padX = 4;
  const padY = 4;

  const xScale = scaleLinear().domain([safeMin, safeMax]).range([padX, laneWidth - padX]).clamp(true);
  const markerPctScale = scaleLinear().domain([safeMin, safeMax]).range([0, 100]).clamp(true);

  const values = lane.flatMap((pt) => (pt.actual === null ? [pt.forecast] : [pt.forecast, pt.actual]));
  const yMin = values.length > 0 ? Math.min(...values) : 0;
  const yMax = values.length > 0 ? Math.max(...values) : 1;
  const yScale = scaleLinear()
    .domain([yMin === yMax ? yMin - 1 : yMin, yMin === yMax ? yMax + 1 : yMax])
    .range([laneHeight - padY, padY]);

  const forecastPath =
    d3Line<TimelineLanePoint>()
      .x((d) => xScale(d.tick))
      .y((d) => yScale(d.forecast))(lane) ?? '';

  const actualPoints = lane.filter((pt): pt is TimelineLanePoint & { actual: number } => pt.actual !== null);
  const actualPath =
    d3Line<TimelineLanePoint & { actual: number }>()
      .x((d) => xScale(d.tick))
      .y((d) => yScale(d.actual))(actualPoints) ?? '';

  const playheadX = xScale(clampedTick);

  return (
    <Panel variant="default" data-testid={testId} className="h-full w-full">
      {error ? (
        <PanelErrorState message={error} onRetry={onRetry} testId="timeline-error" />
      ) : empty ? (
        <PanelEmptyState message={coreCopy.core.timeline.empty} testId="timeline-empty" />
      ) : (
        <div className="flex h-full flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <IconButton
                icon="close"
                label={`${coreCopy.core.timeline.stepBack} (${backKey})`}
                size="sm"
                onClick={onStepBack}
              />
              <IconButton
                icon={playing ? 'pause' : 'play'}
                label={`${playing ? coreCopy.core.timeline.pause : coreCopy.core.timeline.play} (${playKey})`}
                variant={playing ? 'accent' : 'surface'}
                size="sm"
                active={playing}
                onClick={onTogglePlay}
              />
              <IconButton
                icon="activity"
                label={`${coreCopy.core.timeline.stepForward} (${forwardKey})`}
                size="sm"
                onClick={onStepForward}
              />
              <div className="ml-1 hidden items-center gap-1 sm:flex">
                {backKey && <Kbd size="sm">{backKey}</Kbd>}
                {playKey && <Kbd size="sm">{playKey}</Kbd>}
                {forwardKey && <Kbd size="sm">{forwardKey}</Kbd>}
              </div>
            </div>

            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              {isMock && <Badge tone="neutral">{coreCopy.core.common.mockLabel}</Badge>}
              <span className="text-text-dim">{coreCopy.core.timeline.forecastLabel}</span>
              <span className="text-spice">—</span>
              <span className="text-text-dim">{coreCopy.core.timeline.actualLabel}</span>
              <span className="text-water">—</span>
              <span className="text-text">
                {coreCopy.core.common.tickPrefix}
                {clampedTick} / {maxTick}
              </span>
            </div>
          </div>

          <div className="relative flex flex-col gap-1">
            <div
              className="relative h-5 w-full"
              role="list"
              aria-label={coreCopy.core.timeline.markersLabel}
            >
              {markers.map((marker) => {
                const leftPct = markerPctScale(marker.tick);
                return (
                  <button
                    key={marker.id}
                    type="button"
                    role="listitem"
                    aria-label={`${marker.label} ${coreCopy.core.common.tickPrefix}${marker.tick}`}
                    title={`${marker.label} (${coreCopy.core.common.tickPrefix}${marker.tick})`}
                    onClick={() => onSelectMarker?.(marker.id)}
                    style={{ left: `${leftPct}%` }}
                    className="absolute top-0 -translate-x-1/2 rounded focus:outline-none focus:ring-1 focus:ring-spice"
                  >
                    <Badge tone={severityTone(marker.severity)} icon={severityIcon(marker.severity)}>
                      <span className="sr-only">{marker.label}</span>
                      <span className="tabular-nums">{marker.tick}</span>
                    </Badge>
                  </button>
                );
              })}
            </div>

            <input
              type="range"
              aria-label={coreCopy.core.timeline.scrubberLabel}
              min={safeMin}
              max={safeMax}
              value={clampedTick}
              onChange={(event) => onSeek?.(Number(event.target.value))}
              className="h-2 w-full cursor-pointer accent-spice"
            />
          </div>

          <div className="h-8 w-full overflow-hidden rounded border border-line bg-surface-1/70 px-1">
            <svg
              role="img"
              aria-label={coreCopy.core.timeline.laneHeading}
              viewBox={`0 0 ${laneWidth} ${laneHeight}`}
              preserveAspectRatio="none"
              className="h-full w-full"
            >
              {forecastPath && (
                <path
                  d={forecastPath}
                  fill="none"
                  stroke="var(--spice)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
              )}
              {actualPath && (
                <path d={actualPath} fill="none" stroke="var(--water)" strokeWidth={1.75} />
              )}
              <line
                x1={playheadX}
                y1={0}
                x2={playheadX}
                y2={laneHeight}
                stroke="var(--text)"
                strokeWidth={1}
                opacity={0.75}
              />
            </svg>
          </div>
        </div>
      )}
    </Panel>
  );
}
