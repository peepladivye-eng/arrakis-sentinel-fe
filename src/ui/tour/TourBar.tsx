import { Badge, Chip, Panel } from '../primitives';

export interface TourBarStepItem {
  readonly id: string;
  readonly label: string;
  readonly caption: string;
  readonly atTick: number;
  readonly policyLabel?: string;
  readonly chapterLabel?: string;
}

export interface TourBarProps {
  readonly title: string;
  readonly steps: readonly TourBarStepItem[];
  readonly currentIndex: number;
  /** Normalized progress within the active step in [0, 1]. */
  readonly stepProgress: number;
  /** Normalized progress across the full tour in [0, 1]. */
  readonly totalProgress: number;
  readonly prevLabel: string;
  readonly nextLabel: string;
  readonly prevAriaLabel?: string;
  readonly nextAriaLabel?: string;
  readonly stepDotLabelPrefix: string;
  readonly tickLabelPrefix: string;
  readonly progressAriaLabel: string;
  readonly emptyCaption: string;
  readonly mockBadge?: string;
  readonly onPrev?: () => void;
  readonly onNext?: () => void;
  readonly onJumpTo?: (index: number) => void;
  readonly className?: string;
  readonly 'data-testid'?: string;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * Presentational guided-tour bar built strictly from src/ui/primitives.
 * Displays step dots, active caption, progress bar, and Prev / Next controls.
 * Takes typed local props only and never imports the store or Snapshot (S2).
 */
export function TourBar({
  title,
  steps,
  currentIndex,
  stepProgress,
  totalProgress,
  prevLabel,
  nextLabel,
  prevAriaLabel,
  nextAriaLabel,
  stepDotLabelPrefix,
  tickLabelPrefix,
  progressAriaLabel,
  emptyCaption,
  mockBadge,
  onPrev,
  onNext,
  onJumpTo,
  className = '',
  'data-testid': testId,
}: TourBarProps) {
  const safeIndex =
    steps.length === 0 ? -1 : Math.max(0, Math.min(steps.length - 1, Math.trunc(currentIndex)));
  const activeStep = safeIndex >= 0 ? steps[safeIndex] : undefined;
  const clampedStepProgress = clamp01(stepProgress);
  const clampedTotalProgress = clamp01(totalProgress);
  const canPrev = safeIndex > 0 && onPrev !== undefined;
  const canNext = safeIndex >= 0 && safeIndex < steps.length - 1 && onNext !== undefined;

  const headerAction = (
    <div className="flex flex-wrap items-center gap-2">
      {activeStep?.chapterLabel && <Badge tone="neutral">{activeStep.chapterLabel}</Badge>}
      {activeStep?.policyLabel && (
        <Badge tone={activeStep.policyLabel.toLowerCase().includes('baseline') ? 'warn' : 'trust'}>
          {activeStep.policyLabel}
        </Badge>
      )}
      {activeStep && (
        <Badge tone="spice">
          {`${tickLabelPrefix}${activeStep.atTick}`}
        </Badge>
      )}
      {mockBadge && <Badge tone="warn">{mockBadge}</Badge>}
    </div>
  );

  return (
    <Panel
      title={title}
      action={headerAction}
      data-testid={testId}
      className={className}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {activeStep && (
              <div className="mb-1 flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-spice">
                <span className="tabular-nums">{`${safeIndex + 1}/${steps.length}`}</span>
                <span className="text-text-dim">{activeStep.label}</span>
              </div>
            )}
            <p className="min-h-[2.5rem] font-sans text-sm leading-snug text-text">
              {activeStep ? activeStep.caption : emptyCaption}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Chip
              disabled={!canPrev}
              onClick={() => {
                if (canPrev) onPrev?.();
              }}
              className="px-3 py-1.5"
            >
              <span aria-label={prevAriaLabel ?? prevLabel}>{prevLabel}</span>
            </Chip>
            <Chip
              active={canNext}
              tone="spice"
              disabled={!canNext}
              onClick={() => {
                if (canNext) onNext?.();
              }}
              className="px-3 py-1.5"
            >
              <span aria-label={nextAriaLabel ?? nextLabel}>{nextLabel}</span>
            </Chip>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div
            role="progressbar"
            aria-label={progressAriaLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(clampedTotalProgress * 100)}
            className="relative h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
          >
            <div
              className="h-full rounded-full bg-spice transition-all duration-fast ease-out"
              style={{ width: `${Math.round(clampedTotalProgress * 100)}%` }}
            />
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2"
            aria-label={title}
            role="navigation"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {steps.map((step, index) => {
                const isActive = index === safeIndex;
                const isComplete = index < safeIndex;
                const dotClass = isActive
                  ? 'h-2.5 w-6 border-spice bg-spice'
                  : isComplete
                    ? 'h-2.5 w-2.5 border-trust/60 bg-trust/60 hover:bg-trust'
                    : 'h-2.5 w-2.5 border-line bg-surface-2 hover:border-text-dim';

                return (
                  <button
                    key={step.id}
                    type="button"
                    aria-label={`${stepDotLabelPrefix} ${index + 1}: ${step.label}`}
                    aria-current={isActive ? 'step' : undefined}
                    disabled={onJumpTo === undefined}
                    onClick={onJumpTo ? () => onJumpTo(index) : undefined}
                    title={`${index + 1}. ${step.label} (${tickLabelPrefix}${step.atTick})`}
                    className={`rounded-full border transition-all duration-fast ease-out focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-spice disabled:cursor-default ${dotClass}`}
                  />
                );
              })}
            </div>

            {activeStep && (
              <span className="font-mono text-xs tabular-nums text-text-dim">
                {`${Math.round(clampedStepProgress * 100)}%`}
              </span>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}
