/**
 * Backend tape access configuration (AGENTS.md F4).
 * tapeMode: 'backend' loads the vendored real tapes; 'mock' is a dev-only fallback.
 */
export type TapeMode = 'backend' | 'mock';

export const backendConfig = {
  tapeMode: 'backend' as TapeMode,
  worldTapeUrl: (policy: string): string => `/tapes/world-${policy}.json.gz`,
  integrityTapeUrl: (policy: string): string => `/tapes/integrity-${policy}.json.gz`,
  mockTapeUrl: (policy: string): string => `/tapes/mock-${policy}.json.gz`,
} as const;
