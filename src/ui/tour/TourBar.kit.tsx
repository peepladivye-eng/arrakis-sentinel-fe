import { useState } from 'react';
import { tourCopy } from '../../config/copy/tour.en';
import { TourBar } from './TourBar';
import { tourBarStepsFixture } from './TourBar.fixtures';

export function TourBarKitEntry() {
  const [index, setIndex] = useState(0);
  const totalSteps = tourBarStepsFixture.length;
  const totalProgress = totalSteps > 1 ? index / (totalSteps - 1) : 1;

  return (
    <div className="flex flex-col gap-4">
      <TourBar
        title={tourCopy.tour.ui.title}
        steps={tourBarStepsFixture}
        currentIndex={index}
        stepProgress={0.5}
        totalProgress={totalProgress}
        prevLabel={tourCopy.tour.ui.prevLabel}
        nextLabel={tourCopy.tour.ui.nextLabel}
        prevAriaLabel={tourCopy.tour.ui.prevAriaLabel}
        nextAriaLabel={tourCopy.tour.ui.nextAriaLabel}
        stepDotLabelPrefix={tourCopy.tour.ui.stepDotLabelPrefix}
        tickLabelPrefix={tourCopy.tour.ui.tickLabelPrefix}
        progressAriaLabel={tourCopy.tour.ui.progressAriaLabel}
        emptyCaption={tourCopy.tour.ui.emptyCaption}
        mockBadge={tourCopy.tour.ui.mockBadge}
        onPrev={() => setIndex((prev) => Math.max(0, prev - 1))}
        onNext={() => setIndex((prev) => Math.min(totalSteps - 1, prev + 1))}
        onJumpTo={setIndex}
      />

      <TourBar
        title={`${tourCopy.tour.ui.title} (Empty State)`}
        steps={[]}
        currentIndex={0}
        stepProgress={0}
        totalProgress={0}
        prevLabel={tourCopy.tour.ui.prevLabel}
        nextLabel={tourCopy.tour.ui.nextLabel}
        stepDotLabelPrefix={tourCopy.tour.ui.stepDotLabelPrefix}
        tickLabelPrefix={tourCopy.tour.ui.tickLabelPrefix}
        progressAriaLabel={tourCopy.tour.ui.progressAriaLabel}
        emptyCaption={tourCopy.tour.ui.emptyCaption}
        mockBadge={tourCopy.tour.ui.mockBadge}
      />
    </div>
  );
}

export const id = 'tour-bar';
export const title = 'Tour: TourBar';
export const order = 30;
export const component = TourBarKitEntry;
