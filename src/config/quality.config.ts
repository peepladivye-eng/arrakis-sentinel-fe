export type QualityTierName = 'high' | 'medium' | 'low';

export interface QualityTierConfig {
  label: string;
  pixelRatioCap: number;
  bloom: boolean;
  particles: number;
  maxMedianFrameMs: number;
}

export const qualityTierOrder: readonly QualityTierName[] = ['high', 'medium', 'low'];

export const qualitySampleFrameCount = 120;

export const qualityConfig: Record<QualityTierName, QualityTierConfig> = {
  high: {
    label: 'High',
    pixelRatioCap: 2,
    bloom: true,
    particles: 4000,
    maxMedianFrameMs: 12,
  },
  medium: {
    label: 'Medium',
    pixelRatioCap: 1.5,
    bloom: true,
    particles: 1500,
    maxMedianFrameMs: 20,
  },
  low: {
    label: 'Low',
    pixelRatioCap: 1,
    bloom: false,
    particles: 400,
    maxMedianFrameMs: Number.POSITIVE_INFINITY,
  },
};

export const drawCallBudget = 150;

/**
 * Returns the median of an array of frame times in milliseconds without mutating input.
 * Returns 0 for an empty list.
 */
export function medianFrameTimeMs(frameTimesMs: readonly number[]): number {
  if (frameTimesMs.length === 0) return 0;
  const sorted = [...frameTimesMs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? 0;
  }
  const left = sorted[mid - 1] ?? 0;
  const right = sorted[mid] ?? 0;
  return (left + right) / 2;
}

/**
 * Selects a quality tier from sampled frame times (PLAN.md section 7):
 * - High: median frame time strictly under 12 ms
 * - Medium: median frame time 12 to 20 ms inclusive
 * - Low: median frame time over 20 ms
 */
export function selectQualityTierFromMedian(medianMs: number): QualityTierName {
  if (!Number.isFinite(medianMs) || medianMs < 0) return 'medium';
  if (medianMs < qualityConfig.high.maxMedianFrameMs) return 'high';
  if (medianMs <= qualityConfig.medium.maxMedianFrameMs) return 'medium';
  return 'low';
}

/**
 * Selects a quality tier from an array of frame times (typically first 120 frames).
 */
export function selectQualityTier(frameTimesMs: readonly number[]): QualityTierName {
  if (frameTimesMs.length === 0) return 'medium';
  return selectQualityTierFromMedian(medianFrameTimeMs(frameTimesMs));
}

/**
 * Cycles quality tiers manually: high -> medium -> low -> high.
 */
export function cycleQualityTier(current: QualityTierName): QualityTierName {
  const index = qualityTierOrder.indexOf(current);
  const nextIndex = (index + 1) % qualityTierOrder.length;
  return qualityTierOrder[nextIndex] ?? 'medium';
}

export interface QualitySampler {
  push(frameTimeMs: number): boolean;
  getCount(): number;
  getTarget(): number;
  isReady(): boolean;
  getMedianMs(): number;
  getSelectedTier(): QualityTierName;
  reset(): void;
}

/**
 * Collects frame times over a fixed window (default 120 frames) for auto tier selection.
 * Uses a pre-allocated Float64Array to avoid GC churn inside `useFrame` (F9).
 */
export function createQualitySampler(targetFrames = qualitySampleFrameCount): QualitySampler {
  const size = Math.max(1, Math.floor(targetFrames));
  const samples = new Float64Array(size);
  let count = 0;
  let cachedMedian = 0;
  let cachedTier: QualityTierName = 'medium';

  function finalize(): void {
    const view = Array.from(samples.subarray(0, count));
    cachedMedian = medianFrameTimeMs(view);
    cachedTier = selectQualityTierFromMedian(cachedMedian);
  }

  return {
    push(frameTimeMs: number): boolean {
      if (count >= size) return true;
      if (!Number.isFinite(frameTimeMs) || frameTimeMs <= 0) return false;
      samples[count] = frameTimeMs;
      count += 1;
      if (count === size) {
        finalize();
        return true;
      }
      return false;
    },
    getCount(): number {
      return count;
    },
    getTarget(): number {
      return size;
    },
    isReady(): boolean {
      return count >= size;
    },
    getMedianMs(): number {
      if (count < size && count > 0) {
        return medianFrameTimeMs(Array.from(samples.subarray(0, count)));
      }
      return cachedMedian;
    },
    getSelectedTier(): QualityTierName {
      if (count < size && count > 0) {
        return selectQualityTierFromMedian(medianFrameTimeMs(Array.from(samples.subarray(0, count))));
      }
      return cachedTier;
    },
    reset(): void {
      count = 0;
      cachedMedian = 0;
      cachedTier = 'medium';
    },
  };
}
