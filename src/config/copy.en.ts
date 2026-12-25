export const copy = {
  app: {
    title: 'Arrakis Sentinel',
    mockBadge: 'MOCK DATA',
    tickLabel: 'TICK',
    roleLabel: 'ROLE',
    placeholderHint: 'Scaffold placeholder panel',
    kitLinkLabel: 'Component Kit',
  },
  roles: {
    planner: 'Planner',
    field: 'Field',
    auditor: 'Auditor',
  },
  panels: {
    'top-bar': 'Top Bar',
    'threat-oracle': 'Threat Oracle',
    'water-ledger': 'Water Ledger',
    integrity: 'Integrity',
    timeline: 'Timeline',
    'event-dock': 'Event Dock',
    'entity-card': 'Entity Card',
    impact: 'Impact',
    'field-unit': 'Field Unit',
    'action-log': 'Action Log',
  },
  kit: {
    heading: 'Primitive Component Kit',
    subheading: 'Dev-only fixture showcase styled exclusively from design tokens.',
    backLabel: 'Back to Shell',
    sections: {
      panel: 'Panel',
      stat: 'Stat',
      badge: 'Badge',
      chip: 'Chip',
      whisker: 'Whisker',
      sparkline: 'Sparkline',
      gauge: 'Gauge',
      kbd: 'Kbd',
      iconButton: 'IconButton',
    },
  },
  scene: {
    canvasLabel: 'Arrakis Sentinel 3D viewport',
  },
} as const;

export type CopyDictionary = typeof copy;
