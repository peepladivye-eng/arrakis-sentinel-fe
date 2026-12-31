/**
 * Backend connection configuration (AGENTS.md F4).
 *
 * tapeMode:
 *   'live'    – Connect to running world-service (:8001) + integrity-service (:8002) via WebSocket.
 *   'backend' – Load the vendored real tapes from /tapes/*.json.gz (offline replay).
 *   'mock'    – Dev-only fallback: load seeded mock tapes from /tapes/mock-*.json.gz.
 */
export type TapeMode = 'backend' | 'mock' | 'live';

const WORLD_PORT = 8001;
const INTEGRITY_PORT = 8002;
const WS_HOST = import.meta.env.VITE_API_HOST ?? 'localhost';

export const backendConfig = {
  tapeMode: 'live' as TapeMode,

  // Live WebSocket endpoints
  worldWsUrl: `ws://${WS_HOST}:${WORLD_PORT}/ws`,
  integrityWsUrl: `ws://${WS_HOST}:${INTEGRITY_PORT}/ws`,

  // Live REST endpoints
  worldRestUrl: `http://${WS_HOST}:${WORLD_PORT}`,
  integrityRestUrl: `http://${WS_HOST}:${INTEGRITY_PORT}`,

  // Static tape endpoints (backend/mock modes)
  worldTapeUrl: (policy: string): string => `/tapes/world-${policy}.json.gz`,
  integrityTapeUrl: (policy: string): string => `/tapes/integrity-${policy}.json.gz`,
  mockTapeUrl: (policy: string): string => `/tapes/mock-${policy}.json.gz`,
} as const;
