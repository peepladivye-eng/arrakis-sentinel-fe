export type QualityTierName = 'high' | 'medium' | 'low';

export interface QualityTierConfig {
  label: string;
  pixelRatioCap: number;
  bloom: boolean;
  particles: number;
  maxMedianFrameMs: number;
}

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
