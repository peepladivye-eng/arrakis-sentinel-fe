/**
 * Presentational local view types for Stream C scene components (AGENTS.md S2).
 * Never import the store or Snapshot here.
 */

export interface EntityView {
  id: string;
  kind: string;
  pos: [number, number];
  trust: number;
  status: string;
  heading: number;
}

export interface RouteView {
  id: string;
  owner: string;
  points: Array<[number, number]>;
  dimmed?: boolean;
}

export interface HotspotView {
  cell: [number, number];
  p: number;
}

export interface ThumperView {
  id: string;
  cell: [number, number];
  ticksLeft: number;
  radius?: number;
}

export interface WormRippleEvent {
  id: string;
  cell: [number, number];
  startedAtSec?: number;
  durationSec?: number;
  maxRadius?: number;
}

export type ScalarGrid = Float32Array | Uint8Array;
export type HeightSampler = (cellX: number, cellY: number) => number;
