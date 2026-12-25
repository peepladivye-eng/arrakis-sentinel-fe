export const kitFixtures = {
  sparklineSeries: {
    rising: [0.22, 0.28, 0.31, 0.45, 0.42, 0.58, 0.64, 0.72, 0.81],
    falling: [0.9, 0.86, 0.82, 0.69, 0.55, 0.48, 0.34, 0.29],
    flat: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
  },
  whiskers: [
    { label: 'Healthy tank', value: 0.74, p10: 0.62, p50: 0.71, p90: 0.84, tone: 'water' as const },
    { label: 'Caution tank', value: 0.38, p10: 0.22, p50: 0.35, p90: 0.49, tone: 'warn' as const },
    { label: 'Shortage risk', value: 0.14, p10: 0.06, p50: 0.12, p90: 0.21, tone: 'threat' as const },
  ],
  gauges: [
    { label: 'Health', value: 86, tone: 'trust' as const },
    { label: 'Output', value: 62, tone: 'spice' as const },
    { label: 'Water', value: 44, tone: 'water' as const },
    { label: 'Drift', value: 28, tone: 'warn' as const },
    { label: 'Risk', value: 91, tone: 'threat' as const },
  ],
  badgeTones: ['neutral', 'spice', 'water', 'trust', 'warn', 'threat'] as const,
  statTones: ['default', 'spice', 'water', 'trust', 'warn', 'threat'] as const,
  iconNames: ['play', 'pause', 'shield-check', 'shield-x', 'alert-triangle', 'layers'] as const,
  keys: ['Space', '1', 'P', 'Shift+S', '?'] as const,
};
