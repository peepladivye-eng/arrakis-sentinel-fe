import { tourCopy } from '../../config/copy/tour.en';
import { tourConfig } from '../../config/tour.config';
import type { TourBarStepItem } from './TourBar';

function resolveTourStepLabel(stepId: string): string {
  const map: Readonly<Record<string, string>> = {
    'cold-open-loss': tourCopy.tour.labels.coldOpenLoss,
    'cold-open-save': tourCopy.tour.labels.coldOpenSave,
    establishing: tourCopy.tour.labels.establishing,
    storm: tourCopy.tour.labels.storm,
    'worm-surge': tourCopy.tour.labels.wormSurge,
    'sensor-spoof': tourCopy.tour.labels.sensorSpoof,
    'fraud-burst': tourCopy.tour.labels.fraudBurst,
    'ledger-tamper': tourCopy.tour.labels.ledgerTamper,
    'close-proof': tourCopy.tour.labels.closeProof,
  };
  return map[stepId] ?? stepId;
}

function resolveTourCaption(captionKey: string): string {
  const leaf = captionKey.split('.').pop() ?? '';
  const captions = tourCopy.tour.steps as Readonly<Record<string, string>>;
  return captions[leaf] ?? tourCopy.tour.ui.emptyCaption;
}

function resolveChapterLabel(chapter: string | undefined): string | undefined {
  if (!chapter) return undefined;
  const chapters = tourCopy.tour.chapters as Readonly<Record<string, string>>;
  return chapters[chapter] ?? chapter;
}

function resolvePolicyLabel(policy: string): string {
  const policies = tourCopy.tour.policies as Readonly<Record<string, string>>;
  return policies[policy] ?? policy;
}

/**
 * Deterministic seeded fixture items built directly from tourConfig and tourCopy.
 * Contains zero Math.random calls (S4).
 */
export const tourBarStepsFixture: readonly TourBarStepItem[] = tourConfig.steps.map(
  (step, index) => {
    const id = step.id ?? `step-${index}`;
    return {
      id,
      label: resolveTourStepLabel(id),
      caption: resolveTourCaption(step.caption),
      atTick: step.atTick,
      policyLabel: resolvePolicyLabel(step.policy),
      chapterLabel: resolveChapterLabel(step.chapter),
    };
  },
);
