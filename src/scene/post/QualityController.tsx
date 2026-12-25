import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { WebGLRenderer } from 'three';
import { terrainCopy } from '../../config/copy/terrain.en';
import { keymapConfig } from '../../config/keymap.config';
import {
  createQualitySampler,
  drawCallBudget,
  qualityConfig,
  qualitySampleFrameCount,
  type QualityTierName,
} from '../../config/quality.config';
import { Badge, Kbd, Panel } from '../../ui/primitives';
import { createInitialRenderStats, type RenderStatsSnapshot } from './qualityState';

export interface QualityMonitorProps {
  tier: QualityTierName;
  isManual: boolean;
  statsRef: { current: RenderStatsSnapshot };
  onAutoSelectTier: (tier: QualityTierName) => void;
}

/**
 * Headless R3F monitor inside `<Canvas>`.
 * Samples frame times over the first 120 frames, selects the quality tier once,
 * and writes `gl.info.render` stats to `statsRef` with zero React re-renders per frame (F9).
 */
export function QualityMonitor({
  tier,
  isManual,
  statsRef,
  onAutoSelectTier,
}: QualityMonitorProps) {
  const samplerRef = useRef(createQualitySampler(qualitySampleFrameCount));
  const autoAppliedRef = useRef<boolean>(false);
  const tierRef = useRef<QualityTierName>(tier);
  const isManualRef = useRef<boolean>(isManual);
  const lastTimestampRef = useRef<number>(0);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const prevAutoResetRef = useRef<boolean | null>(null);
  const appliedPixelRatioTierRef = useRef<QualityTierName | null>(null);

  useEffect(() => {
    tierRef.current = tier;
    isManualRef.current = isManual;
  }, [tier, isManual]);

  // Restore renderer autoReset on unmount.
  useEffect(() => {
    return () => {
      if (rendererRef.current && prevAutoResetRef.current !== null) {
        rendererRef.current.info.autoReset = prevAutoResetRef.current;
      }
    };
  }, []);

  useFrame((state) => {
    const renderer = state.gl;
    if (rendererRef.current !== renderer) {
      rendererRef.current = renderer;
      prevAutoResetRef.current = renderer.info.autoReset;
      renderer.info.autoReset = false;
      renderer.info.reset();
    }

    if (appliedPixelRatioTierRef.current !== tierRef.current) {
      appliedPixelRatioTierRef.current = tierRef.current;
      renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, qualityConfig[tierRef.current].pixelRatioCap),
      );
    }

    const now = performance.now();
    const prev = lastTimestampRef.current;
    lastTimestampRef.current = now;
    const frameMs = prev > 0 ? Math.max(0.1, now - prev) : 16.67;

    const sampler = samplerRef.current;
    const ready = sampler.push(frameMs);

    if (ready && !autoAppliedRef.current) {
      autoAppliedRef.current = true;
      if (!isManualRef.current) {
        onAutoSelectTier(sampler.getSelectedTier());
      }
    }

    const calls = renderer.info.render.calls;
    const triangles = renderer.info.render.triangles;
    renderer.info.reset();

    if (calls > 0) {
      const stats: RenderStatsSnapshot = {
        fps: Math.round(1000 / frameMs),
        frameMs,
        medianFrameMs: sampler.getMedianMs(),
        drawCalls: calls,
        triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        framesSampled: sampler.getCount(),
        sampleTarget: sampler.getTarget(),
        tier: tierRef.current,
        manual: isManualRef.current,
      };

      statsRef.current = stats;
      if (import.meta.env.DEV) {
        window.__ARRAKIS_RENDER_STATS__ = stats;
      }
    }
  });

  return null;
}

export interface DevStatsOverlayProps {
  statsRef: { current: RenderStatsSnapshot };
  onCycleTier: () => void;
  initialTier?: QualityTierName;
  refreshIntervalMs?: number;
}

/**
 * Dev-only rendering stats overlay built strictly from `src/ui/primitives` (F3).
 * Polls `statsRef` at a low cadence (250 ms) to keep React out of the frame loop (F9).
 */
export function DevStatsOverlay({
  statsRef,
  onCycleTier,
  initialTier = 'high',
  refreshIntervalMs = 250,
}: DevStatsOverlayProps) {
  const [snapshot, setSnapshot] = useState<RenderStatsSnapshot>(() =>
    createInitialRenderStats(initialTier),
  );

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const id = window.setInterval(() => {
      setSnapshot(statsRef.current);
    }, refreshIntervalMs);
    return () => window.clearInterval(id);
  }, [statsRef, refreshIntervalMs]);

  if (!import.meta.env.DEV) return null;

  const overBudget = snapshot.drawCalls > drawCallBudget;
  const tierMeta = qualityConfig[snapshot.tier];
  const cycleKey = keymapConfig.find((entry) => entry.action === 'cycleQuality')?.key ?? 'Q';

  return (
    <div
      className="pointer-events-auto fixed bottom-margin left-margin z-20"
      data-testid="dev-stats-overlay"
    >
      <Panel title={terrainCopy.terrain.statsTitle} variant="default">
        <div className="flex flex-col gap-1.5 font-mono text-xs tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-text-dim">{terrainCopy.terrain.fpsLabel}</span>
            <span className="text-text">{snapshot.fps}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-text-dim">{terrainCopy.terrain.medianFrameLabel}</span>
            <span className="text-text">
              {snapshot.medianFrameMs.toFixed(1)} ms ({snapshot.framesSampled}/
              {snapshot.sampleTarget})
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-text-dim">{terrainCopy.terrain.drawCallsLabel}</span>
            <span className={overBudget ? 'text-threat' : 'text-trust'}>
              {snapshot.drawCalls} / {drawCallBudget}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-text-dim">{terrainCopy.terrain.trianglesLabel}</span>
            <span className="text-text">{snapshot.triangles.toLocaleString()}</span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-3 border-t border-panel-border pt-1.5">
            <button
              type="button"
              onClick={onCycleTier}
              className="flex items-center gap-1.5 text-text transition-colors duration-fast hover:text-spice"
            >
              <Badge tone={snapshot.manual ? 'warn' : 'trust'}>
                {tierMeta.label}{' '}
                {snapshot.manual ? terrainCopy.terrain.manualTag : terrainCopy.terrain.autoTag}
              </Badge>
              <Kbd>{cycleKey}</Kbd>
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
