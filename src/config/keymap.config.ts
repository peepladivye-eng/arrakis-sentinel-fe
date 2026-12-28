export interface KeyBinding {
  key: string;
  action: string;
  description: string;
}

export const keymapConfig: readonly KeyBinding[] = [
  { key: 'Space', action: 'togglePlay', description: 'Play or pause' },
  { key: '1', action: 'speed1x', description: 'Speed 1x' },
  { key: '2', action: 'speed2x', description: 'Speed 2x' },
  { key: '3', action: 'speed4x', description: 'Speed 4x' },
  { key: '4', action: 'speed8x', description: 'Speed 8x' },
  { key: '[', action: 'stepBack', description: 'Step one tick back while paused' },
  { key: ']', action: 'stepForward', description: 'Step one tick forward while paused' },
  { key: 'ArrowLeft', action: 'scrubBack', description: 'Scrub 10 ticks back' },
  { key: 'ArrowRight', action: 'scrubForward', description: 'Scrub 10 ticks forward' },
  { key: 'R', action: 'toggleRiskLayer', description: 'Toggle risk layer' },
  { key: 'G', action: 'toggleTrustLayer', description: 'Toggle trust layer' },
  { key: 'B', action: 'toggleWaterLayer', description: 'Toggle water layer' },
  { key: 'P', action: 'cyclePolicy', description: 'Cycle policy at the same tick' },
  { key: 'Shift+P', action: 'togglePresentation', description: 'Toggle presentation mode' },
  { key: 'V', action: 'cycleRole', description: 'Cycle role view (demo only)' },
  { key: 'D', action: 'toggleDemoMode', description: 'Demo mode with camera paths' },
  { key: 'T', action: 'toggleTour', description: 'Start or stop guided tour' },
  { key: 'I', action: 'toggleImpact', description: 'Impact panel' },
  { key: 'F', action: 'flyToEntity', description: 'Fly camera to selected entity' },
  { key: 'Q', action: 'cycleQuality', description: 'Cycle quality tier' },
  { key: 'Shift+S', action: 'injectStorm', description: 'Inject storm front' },
  { key: 'Shift+W', action: 'injectWorm', description: 'Inject worm surge' },
  { key: 'Shift+F', action: 'injectFraud', description: 'Inject fraud burst' },
  { key: 'Shift+X', action: 'injectSpoof', description: 'Inject sensor spoof' },
  { key: 'Shift+T', action: 'injectTamper', description: 'Inject ledger tamper' },
  { key: '?', action: 'toggleShortcuts', description: 'Shortcut overlay' },
] as const;
