export const fxCopy = {
  fx: {
    badges: {
      mock: 'SEEDED FX FIXTURE',
      drawCalls: 'CALLS',
      budget: 'BUDGET',
      instanced: 'INSTANCED',
    },
    controls: {
      progress: 'Progress',
      intensity: 'Intensity',
      flagged: 'Flagged',
      play: 'Play',
      pause: 'Pause',
      reset: 'Reset',
      reducedMotion: 'Reduced motion',
      links: 'Links',
    },
    labs: {
      showcase: {
        id: 'fx-showcase',
        title: 'Event FX Showcase (Lane H)',
        panelTitle: 'All Event FX',
      },
      spoofGlitch: {
        id: 'fx-spoof-glitch',
        title: 'FX: Spoof Glitch',
        panelTitle: 'Spoof Glitch Controls',
      },
      ledgerTamperPulse: {
        id: 'fx-ledger-tamper-pulse',
        title: 'FX: Ledger Tamper Pulse',
        panelTitle: 'Ledger Tamper Pulse Controls',
      },
      fraudRingLinks: {
        id: 'fx-fraud-ring-links',
        title: 'FX: Fraud Ring Links',
        panelTitle: 'Fraud Ring Links Controls',
      },
      quarantineDome: {
        id: 'fx-quarantine-dome',
        title: 'FX: Quarantine Dome',
        panelTitle: 'Quarantine Dome Controls',
      },
      rescueBeacon: {
        id: 'fx-rescue-beacon',
        title: 'FX: Rescue Beacon',
        panelTitle: 'Rescue Beacon Controls',
      },
    },
    toggles: {
      spoofGlitch: 'Spoof Glitch',
      ledgerTamperPulse: 'Tamper Pulse',
      fraudRingLinks: 'Fraud Ring',
      quarantineDome: 'Quarantine Dome',
      rescueBeacon: 'Rescue Beacon',
    },
  },
} as const;

export type FxCopy = typeof fxCopy;
export default fxCopy;
