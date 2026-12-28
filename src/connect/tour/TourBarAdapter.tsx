import { useSyncExternalStore } from 'react';
import { tourCopy } from '../../config/copy/tour.en';
import { TourBar } from '../../ui/tour';
import type { ConnectRuntime } from '../runtime';

export interface TourBarAdapterProps {
  runtime: ConnectRuntime;
  className?: string;
}

/**
 * Connects the presentational `TourBar` to `runtime.tour` with copy strings
 * resolved strictly from `src/config/copy/tour.en.ts`.
 */
export function TourBarAdapter({ runtime, className }: TourBarAdapterProps) {
  const snapshot = useSyncExternalStore(
    runtime.tour.subscribe,
    runtime.tour.getState,
    runtime.tour.getState,
  );
  const isMock = runtime.isActiveTapeMock();
  const ui = tourCopy.tour.ui;

  return (
    <TourBar
      title={ui.title}
      steps={runtime.tour.steps}
      currentIndex={snapshot.index}
      stepProgress={snapshot.progress.stepProgress}
      totalProgress={snapshot.progress.totalProgress}
      prevLabel={ui.prevLabel}
      nextLabel={ui.nextLabel}
      prevAriaLabel={ui.prevAriaLabel}
      nextAriaLabel={ui.nextAriaLabel}
      stepDotLabelPrefix={ui.stepDotLabelPrefix}
      tickLabelPrefix={ui.tickLabelPrefix}
      progressAriaLabel={ui.progressAriaLabel}
      emptyCaption={ui.emptyCaption}
      mockBadge={isMock ? ui.mockBadge : undefined}
      onPrev={() => runtime.tour.prev()}
      onNext={() => runtime.tour.next()}
      onJumpTo={(index) => runtime.tour.jumpTo(index)}
      className={className}
      data-testid="panel-tour-bar"
    />
  );
}
