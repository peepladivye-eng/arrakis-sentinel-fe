export const runtimeConfig = {
  tapesPath: '/tapes',
  snapshotRateHz: 8,
  gridSize: 64,
  contractVersion: '1.0.0',
  mockTickIntervalMs: 250,
} as const;

export type RuntimeConfig = typeof runtimeConfig;
