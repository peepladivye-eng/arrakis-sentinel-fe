import { coreCopy } from '../../../../config/copy/core.en';
import { Badge, Panel, Whisker } from '../../../primitives';
import { PanelEmptyState, PanelErrorState } from '../shared/state';

export interface OutpostWaterRow {
  id: string;
  label: string;
  tankKl: number;
  capacityKl: number;
  p10: number;
  p50: number;
  p90: number;
  shortage: boolean;
}

export interface WaterPanelProps {
  title?: string;
  outposts: readonly OutpostWaterRow[];
  selectedOutpostId?: string | null;
  lowThreshold?: number;
  isMock?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectOutpost?: (outpostId: string) => void;
  testId?: string;
}

export function WaterPanel({
  title = coreCopy.core.water.title,
  outposts,
  selectedOutpostId = null,
  lowThreshold = 0.25,
  isMock = false,
  error = null,
  onRetry,
  onSelectOutpost,
  testId = 'panel-water-ledger',
}: WaterPanelProps) {
  const shortageCount = outposts.filter((o) => o.shortage).length;

  const action = (
    <div className="flex items-center gap-1.5">
      {isMock && <Badge tone="neutral">{coreCopy.core.common.mockLabel}</Badge>}
      {shortageCount > 0 && (
        <Badge tone="threat" icon="alert-triangle">
          <span className="tabular-nums">
            {shortageCount} {coreCopy.core.water.shortageCountSuffix}
          </span>
        </Badge>
      )}
    </div>
  );

  return (
    <Panel title={title} action={action} data-testid={testId} className="h-full w-full">
      {error ? (
        <PanelErrorState message={error} onRetry={onRetry} testId="water-error" />
      ) : outposts.length === 0 ? (
        <PanelEmptyState message={coreCopy.core.water.empty} testId="water-empty" />
      ) : (
        <ul className="flex flex-col gap-2">
          {outposts.map((outpost) => {
            const safeCap = Math.max(1, outpost.capacityKl);
            const levelFrac = Math.max(0, Math.min(1, outpost.tankKl / safeCap));
            const isLow = !outpost.shortage && levelFrac < lowThreshold;
            const selected = selectedOutpostId === outpost.id;
            const whiskerTone = outpost.shortage ? 'threat' : isLow ? 'warn' : 'water';
            const badgeTone = outpost.shortage ? 'threat' : isLow ? 'warn' : 'trust';
            const badgeIcon = outpost.shortage
              ? 'shield-x'
              : isLow
                ? 'alert-triangle'
                : 'shield-check';
            const badgeLabel = outpost.shortage
              ? coreCopy.core.water.shortageBadge
              : isLow
                ? coreCopy.core.water.lowBadge
                : coreCopy.core.water.okBadge;

            const rowContent = (
              <>
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="truncate font-sans text-xs font-medium text-text">
                    {outpost.label}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs tabular-nums text-text">
                      {Math.round(outpost.tankKl)}/{Math.round(outpost.capacityKl)}{' '}
                      {coreCopy.core.common.kilolitresSuffix}
                    </span>
                    <Badge tone={badgeTone} icon={badgeIcon}>
                      {badgeLabel}
                    </Badge>
                  </div>
                </div>
                <Whisker
                  value={levelFrac}
                  p10={outpost.p10}
                  p50={outpost.p50}
                  p90={outpost.p90}
                  min={0}
                  max={1}
                  tone={whiskerTone}
                  label={outpost.label}
                />
                <div className="flex items-center justify-between font-mono text-xs tabular-nums text-text-dim">
                  <span>
                    {coreCopy.core.water.p10Label} {Math.round(outpost.p10 * 100)}
                    {coreCopy.core.common.percentSuffix}
                  </span>
                  <span>
                    {coreCopy.core.water.p50Label} {Math.round(outpost.p50 * 100)}
                    {coreCopy.core.common.percentSuffix}
                  </span>
                  <span>
                    {coreCopy.core.water.p90Label} {Math.round(outpost.p90 * 100)}
                    {coreCopy.core.common.percentSuffix}
                  </span>
                </div>
              </>
            );

            return (
              <li key={outpost.id}>
                {onSelectOutpost ? (
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelectOutpost(outpost.id)}
                    className={`flex w-full flex-col gap-1 rounded border px-2.5 py-2 text-left transition-colors duration-fast ease-out ${
                      selected
                        ? 'border-water bg-water/10'
                        : 'border-line bg-surface-1 hover:border-text-dim/60 hover:bg-surface-2'
                    }`}
                  >
                    {rowContent}
                  </button>
                ) : (
                  <div
                    className={`flex w-full flex-col gap-1 rounded border px-2.5 py-2 ${
                      selected ? 'border-water bg-water/10' : 'border-line bg-surface-1'
                    }`}
                  >
                    {rowContent}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
