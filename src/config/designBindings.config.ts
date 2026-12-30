/**
 * Maps each Command Center panel to its Snapshot source field(s).
 * snapshotPath: null means no direct field exists; the UI shows the fallback.
 * This file is data only â€” no imports from store or Snapshot.
 */

export interface FieldBinding {
  readonly displayLabel: string;
  readonly snapshotPath: string | null;
  readonly fallback: string;
}

export interface PanelBinding {
  readonly panelId: string;
  readonly fields: ReadonlyArray<FieldBinding>;
}

export const designBindings: readonly PanelBinding[] = [
  {
    panelId: 'top-bar',
    fields: [
      { displayLabel: 'Mission Health', snapshotPath: 'kpis.mission_health', fallback: 'â€”' },
      { displayLabel: 'Current Tick', snapshotPath: 'tick', fallback: 'â€”' },
      { displayLabel: 'Sim Time', snapshotPath: 'sim_time', fallback: '--:--' },
      { displayLabel: 'Active Policy', snapshotPath: 'policy', fallback: 'â€”' },
    ],
  },
  {
    panelId: 'threat-oracle',
    fields: [
      { displayLabel: 'Sector Threat Index', snapshotPath: 'kpis.mission_health', fallback: 'â€”' },
      { displayLabel: 'Top Hotspots', snapshotPath: 'hotspots', fallback: 'â€”' },
      { displayLabel: 'Active Alerts', snapshotPath: 'alerts', fallback: 'â€”' },
    ],
  },
  {
    panelId: 'layers-panel',
    fields: [
      { displayLabel: 'Layer Visibility State', snapshotPath: null, fallback: 'â€”' },
    ],
  },
  {
    panelId: 'water-reserves',
    fields: [
      {
        displayLabel: 'Water Volume (kL)',
        snapshotPath: 'entities[kind=outpost].tank_l',
        fallback: 'â€”',
      },
      {
        displayLabel: 'Reserve Capacity (kL)',
        snapshotPath: 'entities[kind=outpost].cap_l',
        fallback: 'â€”',
      },
      {
        displayLabel: 'Shortage Flag',
        snapshotPath: 'entities[kind=outpost].shortage',
        fallback: 'â€”',
      },
    ],
  },
  {
    panelId: 'asset-integrity',
    fields: [
      {
        displayLabel: 'Overall Integrity %',
        snapshotPath: 'kpis.mission_health',
        fallback: 'â€”',
      },
      {
        displayLabel: 'Entity Trust Score',
        snapshotPath: 'entities[].trust',
        fallback: 'â€”',
      },
      {
        displayLabel: 'Lowest Entity Status',
        snapshotPath: 'entities[].status',
        fallback: 'â€”',
      },
    ],
  },
  {
    panelId: 'solari-reserve',
    fields: [
      {
        displayLabel: 'Solari Net Profit',
        snapshotPath: 'kpis_solari.net_profit',
        fallback: 'â€”',
      },
      {
        displayLabel: 'Solari Revenue',
        snapshotPath: 'kpis_solari.revenue',
        fallback: 'â€”',
      },
    ],
  },
  {
    panelId: 'map-nav',
    fields: [
      { displayLabel: 'Map Scale Label', snapshotPath: null, fallback: '2 km' },
      { displayLabel: 'North Orientation', snapshotPath: null, fallback: 'N' },
    ],
  },
  {
    panelId: 'map-key',
    fields: [
      { displayLabel: 'Map Key Items', snapshotPath: null, fallback: 'â€”' },
      { displayLabel: 'Sector Label', snapshotPath: null, fallback: 'â€”' },
    ],
  },
  {
    panelId: 'timeline',
    fields: [
      { displayLabel: 'Current Tick', snapshotPath: 'tick', fallback: 'â€”' },
      { displayLabel: 'Playback Speed', snapshotPath: 'speed', fallback: '1' },
      { displayLabel: 'Total Tape Duration', snapshotPath: null, fallback: 'â€”' },
    ],
  },
  {
    panelId: 'event-dock',
    fields: [
      { displayLabel: 'Mission Alerts', snapshotPath: 'alerts', fallback: 'â€”' },
      { displayLabel: 'Active Events', snapshotPath: 'active_events', fallback: 'â€”' },
    ],
  },
  {
    panelId: 'integrity',
    fields: [
      { displayLabel: 'Ledger Head', snapshotPath: 'ledger_head', fallback: 'â€”' },
      { displayLabel: 'Flagged Transactions', snapshotPath: 'flagged_tx', fallback: 'â€”' },
      { displayLabel: 'Entity Trust Leaderboard', snapshotPath: 'entities[].trust', fallback: 'â€”' },
    ],
  },
];

