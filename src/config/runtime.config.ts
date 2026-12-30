export const runtimeConfig = {
  tapesPath: '/tapes',
  backendTapeSuffix: '.json.gz',
  integrityTapePrefix: 'integrity-',
  worldTapePrefix: 'world-',
  snapshotRateHz: 8,
  gridSize: 64,
  contractVersion: '1.0.0',
  mockTickIntervalMs: 250,
  tickMinutes: 15,
} as const;

export type RuntimeConfig = typeof runtimeConfig;
