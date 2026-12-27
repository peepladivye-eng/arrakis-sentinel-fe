import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { tourCopy } from '../config/copy/tour.en';
import { kitEntries } from '../kit/kitRegistry';
import { TourBar } from '../ui/tour';
import { tourBarStepsFixture } from '../ui/tour/TourBar.fixtures';

function renderTourBar(overrides: Partial<Parameters<typeof TourBar>[0]> = {}) {
  return render(
    <TourBar
      title={tourCopy.tour.ui.title}
      steps={tourBarStepsFixture}
      currentIndex={0}
      stepProgress={0.5}
      totalProgress={0.25}
      prevLabel={tourCopy.tour.ui.prevLabel}
      nextLabel={tourCopy.tour.ui.nextLabel}
      prevAriaLabel={tourCopy.tour.ui.prevAriaLabel}
      nextAriaLabel={tourCopy.tour.ui.nextAriaLabel}
      stepDotLabelPrefix={tourCopy.tour.ui.stepDotLabelPrefix}
      tickLabelPrefix={tourCopy.tour.ui.tickLabelPrefix}
      progressAriaLabel={tourCopy.tour.ui.progressAriaLabel}
      emptyCaption={tourCopy.tour.ui.emptyCaption}
      mockBadge={tourCopy.tour.ui.mockBadge}
      {...overrides}
    />,
  );
}

describe('TourBar', () => {
  it('renders step dots, caption, mock badge, progress bar, and step metadata', () => {
    renderTourBar({ onPrev: vi.fn(), onNext: vi.fn(), onJumpTo: vi.fn() });

    expect(screen.getByText(tourCopy.tour.ui.title)).toBeInTheDocument();
    expect(screen.getByText(tourCopy.tour.ui.mockBadge)).toBeInTheDocument();
    const firstStep = tourBarStepsFixture[0];
    expect(firstStep).toBeDefined();
    expect(screen.getByText(firstStep?.caption ?? '')).toBeInTheDocument();
    expect(screen.getByText('T205')).toBeInTheDocument();

    const progress = screen.getByRole('progressbar', { name: tourCopy.tour.ui.progressAriaLabel });
    expect(progress).toHaveAttribute('aria-valuenow', '25');

    const dots = screen.getAllByRole('button', { name: new RegExp(`^${tourCopy.tour.ui.stepDotLabelPrefix}`) });
    expect(dots).toHaveLength(tourBarStepsFixture.length);
    expect(dots[0]).toHaveAttribute('aria-current', 'step');
    expect(dots[1]).not.toHaveAttribute('aria-current');
  });

  it('invokes onPrev, onNext, and onJumpTo and disables boundary buttons', () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const onJumpTo = vi.fn();

    const { rerender } = renderTourBar({
      currentIndex: 0,
      onPrev,
      onNext,
      onJumpTo,
    });

    const prevBtn = screen.getByRole('button', { name: tourCopy.tour.ui.prevAriaLabel });
    const nextBtn = screen.getByRole('button', { name: tourCopy.tour.ui.nextAriaLabel });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    fireEvent.click(nextBtn);
    expect(onNext).toHaveBeenCalledTimes(1);

    const fourthDot = screen.getByRole('button', {
      name: new RegExp(`^${tourCopy.tour.ui.stepDotLabelPrefix} 4:`),
    });
    fireEvent.click(fourthDot);
    expect(onJumpTo).toHaveBeenCalledWith(3);

    rerender(
      <TourBar
        title={tourCopy.tour.ui.title}
        steps={tourBarStepsFixture}
        currentIndex={tourBarStepsFixture.length - 1}
        stepProgress={1}
        totalProgress={1}
        prevLabel={tourCopy.tour.ui.prevLabel}
        nextLabel={tourCopy.tour.ui.nextLabel}
        prevAriaLabel={tourCopy.tour.ui.prevAriaLabel}
        nextAriaLabel={tourCopy.tour.ui.nextAriaLabel}
        stepDotLabelPrefix={tourCopy.tour.ui.stepDotLabelPrefix}
        tickLabelPrefix={tourCopy.tour.ui.tickLabelPrefix}
        progressAriaLabel={tourCopy.tour.ui.progressAriaLabel}
        emptyCaption={tourCopy.tour.ui.emptyCaption}
        onPrev={onPrev}
        onNext={onNext}
        onJumpTo={onJumpTo}
      />,
    );

    expect(screen.getByRole('button', { name: tourCopy.tour.ui.prevAriaLabel })).toBeEnabled();
    expect(screen.getByRole('button', { name: tourCopy.tour.ui.nextAriaLabel })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: tourCopy.tour.ui.prevAriaLabel }));
    expect(onPrev).toHaveBeenCalledTimes(1);
  });

  it('renders empty state cleanly', () => {
    renderTourBar({ steps: [], currentIndex: 0, stepProgress: 0, totalProgress: 0 });
    expect(screen.getByText(tourCopy.tour.ui.emptyCaption)).toBeInTheDocument();
  });

  it('auto-registers TourBar.kit.tsx in kitRegistry', () => {
    expect(kitEntries.some((entry) => entry.id === 'tour-bar')).toBe(true);
  });
});
