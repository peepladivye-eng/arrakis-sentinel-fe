export const shellCopy = {
  app: {
    title: 'Arrakis Sentinel',
    mockBadge: 'MOCK DATA',
    tickLabel: 'TICK',
    roleLabel: 'ROLE',
    placeholderHint: 'Scaffold placeholder panel',
    kitLinkLabel: 'Component Kit',
    labLinkLabel: '3D Lab',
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
    subheading: 'Dev-only fixture showcase collected automatically from *.kit.tsx modules.',
    backLabel: 'Back to Shell',
    empty: 'No *.kit.tsx entries discovered.',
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
  lab: {
    heading: '3D Scene Lab',
    subheading: 'Dev-only 3D scene fixtures collected automatically from *.lab.tsx modules.',
    backLabel: 'Back to Shell',
    empty: 'No *.lab.tsx entries discovered.',
  },
  scene: {
    canvasLabel: 'Arrakis Sentinel 3D viewport',
  },
} as const;

export default shellCopy;
