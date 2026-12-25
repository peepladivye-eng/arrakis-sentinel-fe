import { useCallback, useEffect, useRef, useState } from 'react';
import { keymapConfig } from '../../config/keymap.config';
import {
  cycleQualityTier,
  qualitySampleFrameCount,
  type QualityTierName,
} from '../../config/quality.config';

export interface RenderStatsSnapshot {
  fps: number;
  frameMs: number;
  medianFrameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  framesSampled: number;
  sampleTarget: number;
  tier: QualityTierName;
  manual: boolean;
}

declare global {
  interface Window {
    __ARRAKIS_RENDER_STATS__?: RenderStatsSnapshot;
  }
}

export function createInitialRenderStats(tier: QualityTierName): RenderStatsSnapshot {
  return {
    fps: 0,
    frameMs: 0,
    medianFrameMs: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    framesSampled: 0,
    sampleTarget: qualitySampleFrameCount,
    tier,
    manual: false,
  };
}

function getCycleQualityKey(): string {
  const binding = keymapConfig.find((entry) => entry.action === 'cycleQuality');
  return (binding?.key ?? 'Q').toLowerCase();
}

export interface QualityTierState {
  tier: QualityTierName;
  isManual: boolean;
  cycleTier: () => void;
  applyAutoTier: (nextTier: QualityTierName) => void;
}

/**
 * Tracks active quality tier and binds manual cycling to the `cycleQuality` key
 * defined in `src/config/keymap.config.ts` (F6).
 */
export function useQualityTierState(initialTier: QualityTierName = 'high'): QualityTierState {
  const [tier, setTier] = useState<QualityTierName>(initialTier);
  const [isManual, setIsManual] = useState<boolean>(false);
  const isManualRef = useRef<boolean>(false);

  const cycleTier = useCallback(() => {
    isManualRef.current = true;
    setIsManual(true);
    setTier((prev) => cycleQualityTier(prev));
  }, []);

  const applyAutoTier = useCallback((nextTier: QualityTierName) => {
    if (isManualRef.current) return;
    setTier(nextTier);
  }, []);

  useEffect(() => {
    const targetKey = getCycleQualityKey();

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (event.key.toLowerCase() === targetKey) {
        cycleTier();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cycleTier]);

  return { tier, isManual, cycleTier, applyAutoTier };
}
