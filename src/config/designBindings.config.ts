/**
 * Maps panel props and Command Center cards to Snapshot field paths.
 *
 * Two complementary formats are merged here:
 *   - `designBindings` / `panelBindings` (array): per-panel FieldBinding records for
 *     Command Center cards (threat, water-reserves, asset-integrity, etc.).
 *     Used by designBindings.test.ts and the Command Center adapters.
 *   - `panelPropBindings` (object): per-prop path strings for the nine restyled
 *     panels (waterForecast, policyFrontier, tapeReplay, etc.).
 *
 * snapshotPath: null means no direct Snapshot field exists; the UI shows the
 * fallback or "â€”".  Add a binding here when a field lands in src/api/types.ts.
 *
 * This file is data only â€” no imports from store or Snapshot.
 */

// ---------------------------------------------------------------------------
// Command Center panel bindings (array â€” main lane format)
// ---------------------------------------------------------------------------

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
      { displayLabel: 'Mission Health',  snapshotPath: 'kpis.mission_health', fallback: 'â€”' },
      { displayLabel: 'Current Tick',    snapshotPath: 'tick',                fallback: 'â€”' },
      { displayLabel: 'Sim Time',        snapshotPath: 'sim_time',            fallback: '--:--' },
      { displayLabel: 'Active Policy',   snapshotPath: 'policy',              fallback: 'â€”' },
    ],
  },
  {
    panelId: 'threat-oracle',
    fields: [
      { displayLabel: 'Sector Threat Index', snapshotPath: 'kpis.mission_health', fallback: 'â€”' },
      { displayLabel: 'Top Hotspots',        snapshotPath: 'hotspots',            fallback: 'â€”' },
      { displayLabel: 'Active Alerts',       snapshotPath: 'alerts',              fallback: 'â€”' },
    ],
  },
  {
    panelId: 'layers-panel',
    fields: [
      { displayLabel: 'Layer Visibility State', snapshotPath: null, fallback: 'Ã¢â‚¬â€' },
    ],
  },
  {
    panelId: 'water-reserves',
    fields: [
      { displayLabel: 'Water Volume (kL)',      snapshotPath: 'entities[kind=outpost].tank_l',   fallback: 'â€”' },
      { displayLabel: 'Reserve Capacity (kL)',  snapshotPath: 'entities[kind=outpost].cap_l',    fallback: 'â€”' },
      { displayLabel: 'Shortage Flag',          snapshotPath: 'entities[kind=outpost].shortage', fallback: 'â€”' },
    ],
  },
  {
    panelId: 'asset-integrity',
    fields: [
      { displayLabel: 'Overall Integrity %',  snapshotPath: 'kpis.mission_health', fallback: 'â€”' },
      { displayLabel: 'Entity Trust Score',   snapshotPath: 'entities[].trust',    fallback: 'â€”' },
      { displayLabel: 'Lowest Entity Status', snapshotPath: 'entities[].status',   fallback: 'â€”' },
    ],
  },
  {
    panelId: 'solari-reserve',
    fields: [
      { displayLabel: 'Solari Net Profit', snapshotPath: 'kpis_solari.net_profit', fallback: 'â€”' },
      { displayLabel: 'Solari Revenue',    snapshotPath: 'kpis_solari.revenue',    fallback: 'â€”' },
    ],
  },
  {
    panelId: 'map-nav',
    fields: [
      { displayLabel: 'Map Scale Label',   snapshotPath: null, fallback: '2 km' },
      { displayLabel: 'North Orientation', snapshotPath: null, fallback: 'N' },
    ],
  },
  {
    panelId: 'map-key',
    fields: [
      { displayLabel: 'Map Key Items', snapshotPath: null, fallback: 'â€”' },
      { displayLabel: 'Sector Label',  snapshotPath: null, fallback: 'â€”' },
    ],
  },
  {
    panelId: 'timeline',
    fields: [
      { displayLabel: 'Current Tick',       snapshotPath: 'tick',  fallback: 'â€”' },
      { displayLabel: 'Playback Speed',     snapshotPath: 'speed', fallback: '1' },
      { displayLabel: 'Total Tape Duration',snapshotPath: null,    fallback: 'â€”' },
    ],
  },
  {
    panelId: 'event-dock',
    fields: [
      { displayLabel: 'Mission Alerts', snapshotPath: 'alerts',        fallback: 'â€”' },
      { displayLabel: 'Active Events',  snapshotPath: 'active_events', fallback: 'â€”' },
    ],
  },
  {
    panelId: 'integrity',
    fields: [
      { displayLabel: 'Ledger Head',              snapshotPath: 'ledger_head',      fallback: 'â€”' },
      { displayLabel: 'Flagged Transactions',     snapshotPath: 'flagged_tx',       fallback: 'â€”' },
      { displayLabel: 'Entity Trust Leaderboard', snapshotPath: 'entities[].trust', fallback: 'â€”' },
    ],
  },
];

/** Convenience alias â€” same array, matches the original export name from main lane. */
export { designBindings as panelBindings };

// ---------------------------------------------------------------------------
// Restyled-panel prop bindings (object â€” ui lane format)
// ---------------------------------------------------------------------------

/**
 * Per-prop path strings for the nine restyled panels.
 * Fields in `missingBindings` have no Snapshot backing yet.
 * See docs/design-B-NOTES.md for extended gap notes.
 */
export const panelPropBindings = {
  waterForecast: {
    reserveKl:   'snapshot.water_reserve_kl',
    forecastP10: 'entity.forecast.p10',
    forecastP50: 'entity.forecast.p50',
    forecastP90: 'entity.forecast.p90',
    watchKl:     'snapshot.water_watch_kl',
    floorKl:     'snapshot.water_floor_kl',
  },
  policyFrontier: {
    plans: 'snapshot.pareto',
  },
  tapeReplay: {
    tapes:        'snapshot.tape_policies',
    selectedTape: 'snapshot.active_tape_id',
  },
  integrityLedger: {
    flaggedTx:          'snapshot.flagged_tx',
    chain:              'snapshot.chain',
    chainElementShape:  '{ index: number; hash: string; ok: boolean }',
    hashBreakCondition: 'chain[*].ok === false',
    hashBreakActiveTick: 260,
  },
  ledgerEditor: {
    escrowEntry:        'snapshot.escrow_entry',
    recordedEntry:      'snapshot.recorded_entry',
    publishBlockedWhen: 'escrowEntry.amountSol !== recordedEntry.amountSol',
  },
  rescueDispatch: {
    targetUnit:     'snapshot.rescue_target',
    dispatchStatus: 'snapshot.dispatch_status',
  },
  entityInspector: {
    entity:      'snapshot.selected_entity',
    gpsHours:    'entity.telemetry.gps_hours',
    cargoTonnes: 'entity.telemetry.cargo_t',
    fuelPercent: 'entity.telemetry.fuel_pct',
  },
  missingBindings: [
    // ui lane gaps
    'tapeReplay.entityCount â€” no entity_count field in Snapshot',
    'tapeReplay.alertCount â€” no alert_count field in Snapshot',
    'rescueDispatch.crewCount â€” no crew_count on rescue_target',
    'rescueDispatch.distanceKm â€” no distance_km on rescue_target',
    'waterForecast.forecastPoints (time-series) â€” Snapshot has scalar p10/p50/p90, not an array',
    'integrityLedger.monitoredCount â€” derived from fraudPatterns.length, not in Snapshot',
    'entityInspector.entityArtIcon â€” derived from entity.kind via entities.config.ts',
    // main lane (Command Center) gaps
    'layers-panel.layerVisibilityState â€” client-only UI state, not in Snapshot',
    'map-nav.mapScaleLabel â€” computed from camera zoom, not in Snapshot',
    'map-nav.northOrientation â€” constant, not in Snapshot',
    'map-key.mapKeyItems â€” static config, not in Snapshot',
    'map-key.sectorLabel â€” derived from worldConfig.region, not in Snapshot',
    'timeline.totalTapeDuration â€” not in Snapshot shape',
  ],
} as const;

export type PanelPropBindings = typeof panelPropBindings;
