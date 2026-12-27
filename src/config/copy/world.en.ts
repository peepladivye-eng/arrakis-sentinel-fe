export const worldCopy = {
  world: {
    labTitle: 'World Contract Lab',
    labDescription: 'Stub composition for W1-W4 endless desert world lanes.',
    presetLabel: 'PRESET',
    tierLabel: 'TIER',
    tickLabel: 'TICK',
    legacyTerrainBadge: 'LEGACY TERRAIN FALLBACK',
    worldTerrainBadge: 'WORLD TERRAIN ACTIVE',
    mockNote: 'Seeded world fixture (MOCK)',
    presets: {
      overview: 'Overview',
      mid: 'Mid',
      'low-horizon': 'Low Horizon',
      'far-out': 'Far Out',
      storm: 'Storm (t=120)',
      worm: 'Worm (t=150)',
    },
  },
} as const;

export default worldCopy;
