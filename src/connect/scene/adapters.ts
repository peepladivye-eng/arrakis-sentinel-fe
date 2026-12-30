import { decodeGrid, GRID_SIZE } from '../../api/decode';
import type { EntityBase, Snapshot } from '../../api/types';
import { terrainConfig, type TerrainConfig } from '../../config/terrain.config';
import { cameraPathsConfig, type Vec3Tuple } from '../../scene/camera/cameraPaths.config';
import { cellToWorld } from '../../scene/entities/coords';
import type {
  EntityView,
  HeightSampler,
  HotspotView,
  RouteView,
  ThumperView,
  WormRippleEvent,
} from '../../scene/entities/types';
import { generateSeededTerrainGrids } from '../../scene/terrain/seededGrids';
import type { TerrainGrids } from '../../scene/terrain/Terrain';

export interface DecodedRiskGrids {
  riskGrid: Float32Array;
  riskHiGrid?: Float32Array;
  stormGrid: Float32Array;
}

const EMPTY_GRID = new Float32Array(GRID_SIZE * GRID_SIZE);

export function decodeWorldTerrain(world: Record<string, unknown> | null): TerrainGrids {
  if (world) {
    const elev = world.elevation_b64;
    const dune = world.dune_b64;
    const rock = world.rock_b64;
    const spice = world.spice_b64;
    if (
      typeof elev === 'string' &&
      typeof dune === 'string' &&
      typeof rock === 'string' &&
      typeof spice === 'string'
    ) {
      return {
        heights: decodeGrid(elev, GRID_SIZE),
        dune: decodeGrid(dune, GRID_SIZE),
        rock: decodeGrid(rock, GRID_SIZE),
        spice: decodeGrid(spice, GRID_SIZE),
      };
    }
  }
  const fallback = generateSeededTerrainGrids(2027, GRID_SIZE);
  return {
    heights: fallback.heights,
    dune: fallback.dune,
    rock: fallback.rock,
    spice: fallback.spice,
  };
}

/**
 * Matches the exact vertex displacement formula in src/scene/terrain/Terrain.tsx
 * so entities, rings, routes, hotspots, thumpers, and ripples sit flush on the ground.
 */
export function createTerrainHeightSampler(
  grids: TerrainGrids,
  config: TerrainConfig = terrainConfig,
): HeightSampler {
  const size = config.grid.sourceSize;
  const maxIdx = size - 1;
  const hScale = config.grid.heightScale;
  const dScale = config.grid.duneReliefScale;

  return (cellX: number, cellY: number): number => {
    const cx = Math.max(0, Math.min(maxIdx, cellX));
    const cy = Math.max(0, Math.min(maxIdx, cellY));
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const x1 = Math.min(maxIdx, x0 + 1);
    const y1 = Math.min(maxIdx, y0 + 1);
    const tx = cx - x0;
    const ty = cy - y0;

    const sampleAt = (x: number, y: number): number => {
      const idx = y * size + x;
      const h = grids.heights[idx] ?? 0;
      const d = grids.dune[idx] ?? 0;
      const r = grids.rock[idx] ?? 0;
      return h * hScale + d * (1 - r) * dScale;
    };

    const top = sampleAt(x0, y0) * (1 - tx) + sampleAt(x1, y0) * tx;
    const bot = sampleAt(x0, y1) * (1 - tx) + sampleAt(x1, y1) * tx;
    return top * (1 - ty) + bot * ty;
  };
}

export function decodeFrameGrids(frame: Snapshot | null): DecodedRiskGrids {
  if (!frame) {
    return {
      riskGrid: EMPTY_GRID,
      stormGrid: EMPTY_GRID,
    };
  }
  return {
    riskGrid: decodeGrid(frame.risk_b64, GRID_SIZE),
    riskHiGrid: frame.risk_hi_b64 ? decodeGrid(frame.risk_hi_b64, GRID_SIZE) : undefined,
    stormGrid: decodeGrid(frame.storm_b64, GRID_SIZE),
  };
}

function estimateHeading(entity: EntityBase, prevFrame: Snapshot | null): number {
  if (entity.route && entity.route.length >= 2) {
    const first = entity.route[0];
    const next = entity.route[1];
    if (first && next) {
      const dx = next[0] - first[0];
      const dy = next[1] - first[1];
      if (Math.hypot(dx, dy) > 1e-4) {
        return Math.atan2(dy, dx);
      }
    }
  }
  const prev = prevFrame?.entities.find((item) => item.id === entity.id);
  if (prev) {
    const dx = entity.pos[0] - prev.pos[0];
    const dy = entity.pos[1] - prev.pos[1];
    if (Math.hypot(dx, dy) > 1e-4) {
      return Math.atan2(dy, dx);
    }
  }
  return 0;
}

export function mapEntitiesToView(
  frame: Snapshot | null,
  prevFrame: Snapshot | null = null,
): EntityView[] {
  if (!frame) return [];
  return frame.entities.map((entity) => ({
    id: entity.id,
    kind: entity.kind,
    pos: [entity.pos[0], entity.pos[1]],
    trust: entity.trust,
    status: entity.status,
    heading: estimateHeading(entity, prevFrame),
  }));
}

export function mapRoutesToView(frame: Snapshot | null): RouteView[] {
  if (!frame) return [];
  const routes: RouteView[] = [];

  for (const entity of frame.entities) {
    if (entity.route && entity.route.length >= 2) {
      routes.push({
        id: `entity-${entity.id}`,
        owner: entity.kind,
        points: entity.route,
        dimmed: entity.status === 'lost' || entity.status === 'quarantined',
      });
    }
  }

  for (let i = 0; i < frame.shipments.length; i += 1) {
    const sh = frame.shipments[i];
    if (sh && sh.route.length >= 2) {
      routes.push({
        id: `shipment-${sh.from}-${sh.to}-${i}`,
        owner: 'water',
        points: sh.route,
      });
    }
  }

  return routes;
}

export function mapHotspotsToView(frame: Snapshot | null): HotspotView[] {
  if (!frame) return [];
  return frame.hotspots.map((hs) => ({
    cell: [hs.cell[0], hs.cell[1]],
    p: hs.p,
  }));
}

export function mapThumpersToView(frame: Snapshot | null): ThumperView[] {
  if (!frame?.thumpers) return [];
  return frame.thumpers.map((thumper) => ({
    id: thumper.id,
    cell: [thumper.cell[0], thumper.cell[1]],
    ticksLeft: thumper.ticks_left,
  }));
}

export function mapWormRipplesToView(frame: Snapshot | null): WormRippleEvent[] {
  if (!frame) return [];
  const events: WormRippleEvent[] = [];

  // Real backend worm event cells take precedence (docs/CONTRACT.md section 1).
  for (const [wormX, wormY] of frame.worm_events) {
    events.push({
      id: `worm-${frame.tick}-${wormX}-${wormY}`,
      cell: [wormX, wormY],
      maxRadius: 8.5,
    });
  }
  if (events.length > 0) return events;

  // Mock fallback: synthesize a ripple from the active surge event's top hotspot.
  const hasWormSurge = frame.active_events.some((ev) => ev.type === 'worm_surge');
  if (hasWormSurge && frame.hotspots[0]) {
    events.push({
      id: `worm-surge-${frame.hotspots[0].cell[0]}-${frame.hotspots[0].cell[1]}`,
      cell: [frame.hotspots[0].cell[0], frame.hotspots[0].cell[1]],
      maxRadius: 8.5,
    });
  }
  return events;
}

export function computeFocusRequest(
  cell: [number, number],
  sampleHeight?: HeightSampler,
  distance = 16,
  height = 14,
): { position: Vec3Tuple; target: Vec3Tuple } {
  const [wx, wy, wz] = cellToWorld(cell[0], cell[1], GRID_SIZE, 0, sampleHeight);
  const clampedTargetX = Math.max(
    -cameraPathsConfig.limits.panLimit,
    Math.min(cameraPathsConfig.limits.panLimit, wx),
  );
  const clampedTargetZ = Math.max(
    -cameraPathsConfig.limits.panLimit,
    Math.min(cameraPathsConfig.limits.panLimit, wz),
  );
  return {
    target: [clampedTargetX, wy + 0.6, clampedTargetZ],
    position: [clampedTargetX + distance * 0.65, wy + height, clampedTargetZ + distance],
  };
}


