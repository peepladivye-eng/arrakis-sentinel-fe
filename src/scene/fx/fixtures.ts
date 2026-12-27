import { fxConfig } from '../../config/fx.config';
import { createFxSeededRng } from './rng';
import type { FraudRingLink, FxLabFixtures, FxVec3 } from './types';

export const FX_LAB_SEED = fxConfig.lab.defaultSeed;

/**
 * Generates deterministic seeded link clusters for testing instanced FraudRingLinks.
 * Uses only the seeded Mulberry32 PRNG (AGENTS.md S4).
 */
export function buildSeededFraudLinks(
  seed: number = FX_LAB_SEED,
  nodeCount = 6,
  extraCrossLinks = 4,
): FraudRingLink[] {
  const rng = createFxSeededRng(seed ^ 0x51f2c3a9);
  const centerX = -10;
  const centerZ = 6;
  const radius = 6.5;

  const nodes: FxVec3[] = [];
  for (let i = 0; i < nodeCount; i += 1) {
    const angle = (i / Math.max(1, nodeCount)) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    const r = radius + (rng() - 0.5) * 2.2;
    nodes.push([
      Number((centerX + Math.cos(angle) * r).toFixed(2)),
      0,
      Number((centerZ + Math.sin(angle) * r).toFixed(2)),
    ]);
  }

  const links: FraudRingLink[] = [];
  for (let i = 0; i < nodeCount; i += 1) {
    const from = nodes[i];
    const to = nodes[(i + 1) % nodeCount];
    if (!from || !to) continue;
    links.push({
      from,
      to,
      strength: Number((0.55 + rng() * 0.45).toFixed(2)),
    });
  }

  for (let i = 0; i < extraCrossLinks; i += 1) {
    const aIdx = Math.floor(rng() * nodeCount);
    const offset = 2 + Math.floor(rng() * Math.max(1, nodeCount - 3));
    const bIdx = (aIdx + offset) % nodeCount;
    const from = nodes[aIdx];
    const to = nodes[bIdx];
    if (!from || !to || aIdx === bIdx) continue;
    links.push({
      from,
      to,
      strength: Number((0.25 + rng() * 0.65).toFixed(2)),
    });
  }

  return links;
}

/**
 * Generates deterministic seeded fixtures for all five scripted event FX lab pages.
 */
export function buildFxLabFixtures(seed: number = FX_LAB_SEED): FxLabFixtures {
  const rng = createFxSeededRng(seed);
  const jitter = (range: number): number => Number(((rng() - 0.5) * range).toFixed(2));

  return {
    seed,
    spoofGlitch: {
      position: [-12 + jitter(2), 0, -10 + jitter(2)],
      intensity: Number((0.72 + rng() * 0.24).toFixed(2)),
      flagged: true,
    },
    ledgerTamperPulse: {
      position: [10 + jitter(2), 0, -10 + jitter(2)],
    },
    fraudRingLinks: buildSeededFraudLinks(seed, 6, 4),
    quarantineDome: {
      position: [12 + jitter(2), 0, 8 + jitter(2)],
      radius: Number((5.2 + rng() * 1.4).toFixed(2)),
    },
    rescueBeacon: {
      from: [-4 + jitter(2), 0.6, -2 + jitter(2)],
      to: [18 + jitter(2), 0, -2 + jitter(2)],
    },
  };
}
