/**
 * Maps each panel prop to a Snapshot field path (docs/PLAN.md sections 5 & 5.1).
 * This file is documentation-as-code: the single source of truth for which
 * snapshot fields feed which panel prop.
 *
 * Fields listed in `missingBindings` have no Snapshot backing yet; panels render
 * the value as "—" (coreCopy.core.common.emDash) until the field is added.
 */
export const designBindings = {
  waterForecast: {
    reserveKl: 'snapshot.water_reserve_kl',
    forecastP10: 'entity.forecast.p10',
    forecastP50: 'entity.forecast.p50',
    forecastP90: 'entity.forecast.p90',
    watchKl: 'snapshot.water_watch_kl',
    floorKl: 'snapshot.water_floor_kl',
  },
  policyFrontier: {
    plans: 'snapshot.pareto',
  },
  tapeReplay: {
    tapes: 'snapshot.tape_policies',
    selectedTape: 'snapshot.active_tape_id',
  },
  integrityLedger: {
    flaggedTx: 'snapshot.flagged_tx',
    chain: 'snapshot.chain',
    /** Array element shape: { index: number; hash: string; ok: boolean } */
    chainElementShape: '{ index: number; hash: string; ok: boolean }',
    hashBreakCondition: 'chain[*].ok === false',
    /** Demo tape: hash break becomes visible at tick 260+ */
    hashBreakActiveTick: 260,
  },
  ledgerEditor: {
    escrowEntry: 'snapshot.escrow_entry',
    recordedEntry: 'snapshot.recorded_entry',
    publishBlockedWhen: 'escrowEntry.amountSol !== recordedEntry.amountSol',
  },
  rescueDispatch: {
    targetUnit: 'snapshot.rescue_target',
    dispatchStatus: 'snapshot.dispatch_status',
  },
  entityInspector: {
    entity: 'snapshot.selected_entity',
    gpsHours: 'entity.telemetry.gps_hours',
    cargoTonnes: 'entity.telemetry.cargo_t',
    fuelPercent: 'entity.telemetry.fuel_pct',
  },
  /**
   * Fields visible in the design that have no current Snapshot binding.
   * Panels render these as "—".  Add a binding here when the field lands in
   * the Snapshot contract (src/api/types.ts).
   */
  missingBindings: [
    'tapeReplay.entityCount — no entity_count field in Snapshot',
    'tapeReplay.alertCount — no alert_count field in Snapshot',
    'rescueDispatch.crewCount — no crew_count on rescue_target',
    'rescueDispatch.distanceKm — no distance_km on rescue_target',
    'waterForecast.forecastPoints (time-series) — Snapshot has scalar p10/p50/p90, not an array',
    'integrityLedger.monitoredCount — derived from fraudPatterns.length, not in Snapshot',
    'entityInspector.entityArtIcon — derived from entity.kind via entities.config.ts',
  ],
} as const;

export type DesignBindings = typeof designBindings;
