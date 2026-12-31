import { assertValidGridBase64 } from '../../api/decode';
import type {
  PolicyName,
  Snapshot,
} from '../../api/types';
import { runtimeConfig } from '../../config/runtime.config';
import { TapeValidationError } from './tapeError';

export const VALID_POLICIES: ReadonlySet<string> = new Set<string>([
  'baseline',
  'sentinel_no_trust',
  'sentinel_full',
  'collect',
]);

export const VALID_ENTITY_KINDS: ReadonlySet<string> = new Set<string>([
  'outpost',
  'refinery',
  'depot',
  'vendor',
  'broker',
  'harvester',
  'carrier',
  'sensor',
  'rescuer',
]);

export const VALID_ENTITY_STATUSES: ReadonlySet<string> = new Set<string>([
  'ok',
  'degraded',
  'quarantined',
  'lost',
  'offline',
]);

export const VALID_INTEGRITY_STATUSES: ReadonlySet<string> = new Set<string>([
  'ok',
  'degraded',
  'quarantined',
]);

export const VALID_ALERT_SEVERITIES: ReadonlySet<string> = new Set<string>([
  'info',
  'warn',
  'critical',
]);

export const WORLD_KPI_KEYS: readonly string[] = [
  'spice_delivered_t',
  'harvesters_lost',
  'lost_worm',
  'lost_storm',
  'water_shortage_hours',
  'harvesters_saved',
  'thumpers_deployed',
  'spoofs_caught',
  'replans_risk',
  'worm_events',
  'strandings',
  'harvesters_active',
  'min_water_days',
  'mission_health',
  'sensors_quarantined',
  'sensors_offline',
];

export const INTEGRITY_KPI_KEYS: readonly string[] = [
  'fraud_loss',
  'flagged',
  'blocked',
  'escrow_held',
  'escrow_released',
  'escrow_frozen',
];

export const SOLARI_KPI_KEYS: readonly string[] = [
  'revenue',
  'fuel',
  'replacement',
  'thumpers',
  'water_purchase',
  'shortage_penalty',
  'rescue',
  'net_profit',
  'harvesters_saved',
  'water_per_kg',
  'recycling_index',
];

export const ASSUMPTION_KEYS: readonly string[] = [
  'spice_price',
  'machine_value',
  'gamma',
  'c_fuel',
  'recycling_index',
  'thumper_cost',
  'shortage_penalty_per_hour',
];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export function isPolicyName(value: unknown): value is PolicyName {
  return typeof value === 'string' && VALID_POLICIES.has(value);
}

export function isCoordPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    isFiniteNumber(value[0]) &&
    isFiniteNumber(value[1])
  );
}

export function failAt(path: string, message: string): never {
  throw new TapeValidationError('INVALID_SHAPE', `Invalid tape at "${path}": ${message}`, { path });
}

export function validateGridAt(value: unknown, path: string): void {
  if (typeof value !== 'string') {
    failAt(path, 'expected a base64 grid string.');
  }
  try {
    assertValidGridBase64(value, path, runtimeConfig.gridSize);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    failAt(path, detail);
  }
}

export function validateCoordPairAt(value: unknown, path: string): void {
  if (!isCoordPair(value)) {
    failAt(path, 'expected a [number, number] coordinate pair.');
  }
}

export function validateCoordListAt(value: unknown, path: string): void {
  if (!Array.isArray(value)) {
    failAt(path, 'expected an array of [number, number] coordinates.');
  }
  for (let i = 0; i < value.length; i += 1) {
    validateCoordPairAt(value[i], `${path}[${i}]`);
  }
}

function validateStringAt(value: unknown, path: string): void {
  if (typeof value !== 'string') failAt(path, 'expected a string.');
}

function validateNullableStringAt(value: unknown, path: string): void {
  if (value !== null && typeof value !== 'string') failAt(path, 'expected a string or null.');
}

function validateFiniteNumberAt(value: unknown, path: string): void {
  if (!isFiniteNumber(value)) failAt(path, 'expected a finite number.');
}

function validateFiniteOrNullNumberAt(value: unknown, path: string): void {
  if (value !== null && !isFiniteNumber(value)) failAt(path, 'expected a finite number or null.');
}

function validateFiniteOrNullStringAt(value: unknown, path: string): void {
  if (value !== null && typeof value !== 'string') failAt(path, 'expected a string or null.');
}

function validateEnumAt(
  value: unknown,
  path: string,
  valid: ReadonlySet<string>,
  label: string,
): void {
  if (typeof value !== 'string' || !valid.has(value)) {
    failAt(path, `unsupported ${label} "${String(value)}".`);
  }
}

function validateEntityAt(raw: unknown, path: string): void {
  if (!isRecord(raw)) failAt(path, 'expected an entity object.');
  if (typeof raw.id !== 'string' || raw.id.length === 0) {
    failAt(`${path}.id`, 'expected a non-empty string.');
  }
  validateEnumAt(raw.kind, `${path}.kind`, VALID_ENTITY_KINDS, 'entity kind');
  validateStringAt(raw.name, `${path}.name`);
  validateCoordPairAt(raw.pos, `${path}.pos`);
  validateFiniteNumberAt(raw.trust, `${path}.trust`);
  validateEnumAt(raw.status, `${path}.status`, VALID_ENTITY_STATUSES, 'entity status');

  if (raw.pop !== undefined && !isNonNegativeInt(raw.pop)) {
    failAt(`${path}.pop`, 'expected a non-negative integer.');
  }
  if (raw.stock_kl !== undefined) validateFiniteNumberAt(raw.stock_kl, `${path}.stock_kl`);
  if (raw.forecast !== undefined) {
    const fp = `${path}.forecast`;
    if (!isRecord(raw.forecast)) failAt(fp, 'expected a forecast object.');
    validateFiniteNumberAt(raw.forecast.p10, `${fp}.p10`);
    validateFiniteNumberAt(raw.forecast.p50, `${fp}.p50`);
    validateFiniteNumberAt(raw.forecast.p90, `${fp}.p90`);
  }
  if (raw.shortage !== undefined && typeof raw.shortage !== 'boolean') {
    failAt(`${path}.shortage`, 'expected a boolean.');
  }
  if (raw.tank_l !== undefined) validateFiniteNumberAt(raw.tank_l, `${path}.tank_l`);
  if (raw.cap_l !== undefined) validateFiniteNumberAt(raw.cap_l, `${path}.cap_l`);
  if (raw.task !== undefined) validateStringAt(raw.task, `${path}.task`);
  if (raw.route !== undefined) validateCoordListAt(raw.route, `${path}.route`);
  if (raw.cargo_t !== undefined) validateFiniteNumberAt(raw.cargo_t, `${path}.cargo_t`);
  if (raw.fuel !== undefined) validateFiniteNumberAt(raw.fuel, `${path}.fuel`);
  if (raw.field !== undefined) validateFiniteOrNullNumberAt(raw.field, `${path}.field`);
  if (raw.dest !== undefined) validateFiniteOrNullStringAt(raw.dest, `${path}.dest`);
  if (raw.replanned_at !== undefined) {
    validateFiniteOrNullNumberAt(raw.replanned_at, `${path}.replanned_at`);
  }
  if (raw.lost_cause !== undefined) {
    validateFiniteOrNullStringAt(raw.lost_cause, `${path}.lost_cause`);
  }
  if (raw.load_kl !== undefined) validateFiniteNumberAt(raw.load_kl, `${path}.load_kl`);
  if (raw.target !== undefined) validateNullableStringAt(raw.target, `${path}.target`);
  if (raw.reading !== undefined) validateFiniteNumberAt(raw.reading, `${path}.reading`);
  if (raw.consistency !== undefined) {
    validateFiniteNumberAt(raw.consistency, `${path}.consistency`);
  }
  if (raw.z !== undefined) validateFiniteNumberAt(raw.z, `${path}.z`);
  if (raw.flagged !== undefined && typeof raw.flagged !== 'boolean') {
    failAt(`${path}.flagged`, 'expected a boolean.');
  }
}

export function validateAlertAt(raw: unknown, path: string): void {
  if (!isRecord(raw)) failAt(path, 'expected an alert object.');
  validateStringAt(raw.id, `${path}.id`);
  validateEnumAt(raw.severity, `${path}.severity`, VALID_ALERT_SEVERITIES, 'alert severity');
  validateStringAt(raw.text, `${path}.text`);
  validateNullableStringAt(raw.entity_id, `${path}.entity_id`);
  if (!isNonNegativeInt(raw.tick)) failAt(`${path}.tick`, 'expected a non-negative integer.');
}

function validateActiveEventAt(raw: unknown, path: string): void {
  if (!isRecord(raw)) failAt(path, 'expected an active event object.');
  validateStringAt(raw.id, `${path}.id`);
  if (typeof raw.type !== 'string' || raw.type.length === 0) {
    failAt(`${path}.type`, 'expected a non-empty string.');
  }
  const pp = `${path}.params`;
  if (!isRecord(raw.params)) failAt(pp, 'expected a params object.');
  for (const [pk, pv] of Object.entries(raw.params)) {
    const validScalar =
      typeof pv === 'string' ||
      (typeof pv === 'number' && Number.isFinite(pv)) ||
      typeof pv === 'boolean' ||
      (Array.isArray(pv) &&
        pv.every((item) => typeof item === 'number' && Number.isFinite(item)));
    if (!validScalar) {
      failAt(`${pp}.${pk}`, 'expected a scalar or numeric-array param value.');
    }
  }
  validateFiniteNumberAt(raw.start, `${path}.start`);
  validateFiniteNumberAt(raw.end, `${path}.end`);
  validateNullableStringAt(raw.target, `${path}.target`);
  if (typeof raw.scripted !== 'boolean') failAt(`${path}.scripted`, 'expected a boolean.');
}

export function validateNumericKeysAt(raw: Record<string, unknown>, keys: readonly string[], path: string): void {
  for (const key of keys) {
    validateFiniteNumberAt(raw[key], `${path}.${key}`);
  }
}

export function validateFlaggedTxAt(raw: unknown, path: string): void {
  if (!isRecord(raw)) failAt(path, 'expected a flagged transaction object.');
  validateStringAt(raw.id, `${path}.id`);
  if (!isNonNegativeInt(raw.tick)) failAt(`${path}.tick`, 'expected a non-negative integer.');
  validateStringAt(raw.type, `${path}.type`);
  validateNullableStringAt(raw.from_id, `${path}.from_id`);
  validateNullableStringAt(raw.to_id, `${path}.to_id`);
  validateFiniteNumberAt(raw.amount_solari, `${path}.amount_solari`);
  validateFiniteNumberAt(raw.score, `${path}.score`);
  if (!Array.isArray(raw.reasons) || !raw.reasons.every((r) => typeof r === 'string')) {
    failAt(`${path}.reasons`, 'expected an array of strings.');
  }
  if (typeof raw.held !== 'boolean') failAt(`${path}.held`, 'expected a boolean.');
}

export function validateBlockAt(raw: unknown, path: string): void {
  if (!isRecord(raw)) failAt(path, 'expected a block object.');
  if (!Number.isInteger(raw.index)) failAt(`${path}.index`, 'expected an integer.');
  validateStringAt(raw.hash, `${path}.hash`);
  if (typeof raw.ok !== 'boolean') failAt(`${path}.ok`, 'expected a boolean.');
}

/**
 * Structural validation of one joined Snapshot frame (docs/CONTRACT.md section 1).
 * Shared by mock tapes, backend world frames, and joined frames ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â one validation core.
 */
export function validateJoinedFrameAt(raw: unknown, prefix: string): void {
  if (!isRecord(raw)) failAt(prefix, 'expected a Snapshot object.');
  if (!isNonNegativeInt(raw.tick)) failAt(`${prefix}.tick`, 'expected a non-negative integer.');
  if (!isNonNegativeInt(raw.sim_time)) {
    failAt(`${prefix}.sim_time`, 'expected a non-negative integer minute count.');
  }
  validateFiniteNumberAt(raw.speed, `${prefix}.speed`);
  if (!isPolicyName(raw.policy)) {
    failAt(`${prefix}.policy`, `unsupported policy "${String(raw.policy)}".`);
  }
  if (!Number.isInteger(raw.seed)) failAt(`${prefix}.seed`, 'expected an integer.');

  validateGridAt(raw.risk_b64, `${prefix}.risk_b64`);
  if (raw.risk_hi_b64 !== undefined) validateGridAt(raw.risk_hi_b64, `${prefix}.risk_hi_b64`);
  validateGridAt(raw.storm_b64, `${prefix}.storm_b64`);

  if (!Array.isArray(raw.entities)) failAt(`${prefix}.entities`, 'expected an array.');
  for (let i = 0; i < raw.entities.length; i += 1) {
    validateEntityAt(raw.entities[i], `${prefix}.entities[${i}]`);
  }

  if (!Array.isArray(raw.hotspots)) failAt(`${prefix}.hotspots`, 'expected an array.');
  for (let i = 0; i < raw.hotspots.length; i += 1) {
    const hs = raw.hotspots[i];
    const hp = `${prefix}.hotspots[${i}]`;
    if (!isRecord(hs)) failAt(hp, 'expected a hotspot object.');
    validateCoordPairAt(hs.cell, `${hp}.cell`);
    validateFiniteNumberAt(hs.p, `${hp}.p`);
    validateFiniteNumberAt(hs.r, `${hp}.r`);
    if (!isNonNegativeInt(hs.eta_ticks)) {
      failAt(`${hp}.eta_ticks`, 'expected a non-negative integer.');
    }
    if (!Array.isArray(hs.drivers) || !hs.drivers.every((d) => typeof d === 'string')) {
      failAt(`${hp}.drivers`, 'expected an array of strings.');
    }
    validateStringAt(hs.label, `${hp}.label`);
  }

  if (!Array.isArray(raw.shipments)) failAt(`${prefix}.shipments`, 'expected an array.');
  for (let i = 0; i < raw.shipments.length; i += 1) {
    const sh = raw.shipments[i];
    const sp = `${prefix}.shipments[${i}]`;
    if (!isRecord(sh)) failAt(sp, 'expected a shipment object.');
    validateStringAt(sh.from, `${sp}.from`);
    validateStringAt(sh.to, `${sp}.to`);
    validateFiniteNumberAt(sh.kl, `${sp}.kl`);
    validateNullableStringAt(sh.carrier, `${sp}.carrier`);
    validateStringAt(sh.phase, `${sp}.phase`);
    validateCoordListAt(sh.route, `${sp}.route`);
  }

  if (!Array.isArray(raw.alerts)) failAt(`${prefix}.alerts`, 'expected an array.');
  for (let i = 0; i < raw.alerts.length; i += 1) {
    validateAlertAt(raw.alerts[i], `${prefix}.alerts[${i}]`);
  }

  if (!Array.isArray(raw.flagged_tx)) failAt(`${prefix}.flagged_tx`, 'expected an array.');
  for (let i = 0; i < raw.flagged_tx.length; i += 1) {
    validateFlaggedTxAt(raw.flagged_tx[i], `${prefix}.flagged_tx[${i}]`);
  }

  if (!isRecord(raw.ledger_head)) failAt(`${prefix}.ledger_head`, 'expected an object.');
  if (!Number.isInteger(raw.ledger_head.index)) {
    failAt(`${prefix}.ledger_head.index`, 'expected an integer.');
  }
  validateStringAt(raw.ledger_head.hash, `${prefix}.ledger_head.hash`);
  if (typeof raw.ledger_head.ok !== 'boolean') {
    failAt(`${prefix}.ledger_head.ok`, 'expected a boolean.');
  }
  if (raw.ledger_head.first_bad !== null && !Number.isInteger(raw.ledger_head.first_bad)) {
    failAt(`${prefix}.ledger_head.first_bad`, 'expected an integer or null.');
  }

  if (!Array.isArray(raw.chain)) failAt(`${prefix}.chain`, 'expected an array.');
  for (let i = 0; i < raw.chain.length; i += 1) {
    validateBlockAt(raw.chain[i], `${prefix}.chain[${i}]`);
  }

  if (!isRecord(raw.kpis)) failAt(`${prefix}.kpis`, 'expected an object.');
  validateNumericKeysAt(raw.kpis, [...WORLD_KPI_KEYS, ...INTEGRITY_KPI_KEYS], `${prefix}.kpis`);

  if (!isRecord(raw.kpis_solari)) failAt(`${prefix}.kpis_solari`, 'expected an object.');
  validateNumericKeysAt(raw.kpis_solari, SOLARI_KPI_KEYS, `${prefix}.kpis_solari`);

  if (!Array.isArray(raw.active_events)) failAt(`${prefix}.active_events`, 'expected an array.');
  for (let i = 0; i < raw.active_events.length; i += 1) {
    validateActiveEventAt(raw.active_events[i], `${prefix}.active_events[${i}]`);
  }

  validateCoordListAt(raw.worm_events, `${prefix}.worm_events`);

  if (!Array.isArray(raw.storms)) failAt(`${prefix}.storms`, 'expected an array.');
  for (let i = 0; i < raw.storms.length; i += 1) {
    const st = raw.storms[i];
    const tp = `${prefix}.storms[${i}]`;
    if (!isRecord(st)) failAt(tp, 'expected a storm object.');
    if (!Number.isInteger(st.id)) failAt(`${tp}.id`, 'expected an integer.');
    validateFiniteNumberAt(st.cx, `${tp}.cx`);
    validateFiniteNumberAt(st.cy, `${tp}.cy`);
    validateFiniteNumberAt(st.radius, `${tp}.radius`);
    validateFiniteNumberAt(st.intensity, `${tp}.intensity`);
  }

  if (!Array.isArray(raw.thumpers)) failAt(`${prefix}.thumpers`, 'expected an array.');
  for (let i = 0; i < raw.thumpers.length; i += 1) {
    const th = raw.thumpers[i];
    const tp = `${prefix}.thumpers[${i}]`;
    if (!isRecord(th)) failAt(tp, 'expected a thumper object.');
    validateStringAt(th.id, `${tp}.id`);
    validateCoordPairAt(th.cell, `${tp}.cell`);
    if (!Number.isInteger(th.ticks_left)) failAt(`${tp}.ticks_left`, 'expected an integer.');
    validateFiniteOrNullNumberAt(th.saving, `${tp}.saving`);
  }

  if (!isRecord(raw.rescue)) failAt(`${prefix}.rescue`, 'expected an object.');
  const rp = `${prefix}.rescue`;
  if (!Array.isArray(raw.rescue.assignments)) failAt(`${rp}.assignments`, 'expected an array.');
  for (let i = 0; i < raw.rescue.assignments.length; i += 1) {
    const item = raw.rescue.assignments[i];
    const ip = `${rp}.assignments[${i}]`;
    if (!isRecord(item)) failAt(ip, 'expected a rescue assignment object.');
    validateStringAt(item.rescuer_id, `${ip}.rescuer_id`);
    validateStringAt(item.harvester_id, `${ip}.harvester_id`);
    if (!Number.isInteger(item.eta)) failAt(`${ip}.eta`, 'expected an integer.');
    if (!Number.isInteger(item.tick)) failAt(`${ip}.tick`, 'expected an integer.');
  }
  if (!Array.isArray(raw.rescue.unsaved)) failAt(`${rp}.unsaved`, 'expected an array.');
  for (let i = 0; i < raw.rescue.unsaved.length; i += 1) {
    const item = raw.rescue.unsaved[i];
    const ip = `${rp}.unsaved[${i}]`;
    if (!isRecord(item)) failAt(ip, 'expected an unsaved rescue object.');
    validateStringAt(item.harvester_id, `${ip}.harvester_id`);
    if (!Number.isInteger(item.shortfall_ticks)) {
      failAt(`${ip}.shortfall_ticks`, 'expected an integer.');
    }
  }

  if (!Array.isArray(raw.pareto)) failAt(`${prefix}.pareto`, 'expected an array.');
  for (let i = 0; i < raw.pareto.length; i += 1) {
    const plan = raw.pareto[i];
    const pp = `${prefix}.pareto[${i}]`;
    if (!isRecord(plan)) failAt(pp, 'expected a pareto plan object.');
    if (!isRecord(plan.weights)) failAt(`${pp}.weights`, 'expected a weights object.');
    validateFiniteNumberAt(plan.weights.beta, `${pp}.weights.beta`);
    validateFiniteNumberAt(plan.weights.profit, `${pp}.weights.profit`);
    validateFiniteNumberAt(plan.exp_tonnes, `${pp}.exp_tonnes`);
    validateFiniteNumberAt(plan.exp_loss, `${pp}.exp_loss`);
    validateFiniteNumberAt(plan.water_use, `${pp}.water_use`);
    if (typeof plan.selected !== 'boolean') failAt(`${pp}.selected`, 'expected a boolean.');
  }

  validateCoordListAt(raw.imputed_cells, `${prefix}.imputed_cells`);

  if (!Array.isArray(raw.sensor_sites)) failAt(`${prefix}.sensor_sites`, 'expected an array.');
  for (let i = 0; i < raw.sensor_sites.length; i += 1) {
    const site = raw.sensor_sites[i];
    const sp = `${prefix}.sensor_sites[${i}]`;
    if (!isRecord(site)) failAt(sp, 'expected a sensor site object.');
    validateCoordPairAt(site.cell, `${sp}.cell`);
    validateFiniteNumberAt(site.gain, `${sp}.gain`);
  }

  if (!isRecord(raw.assumptions)) failAt(`${prefix}.assumptions`, 'expected an object.');
  validateNumericKeysAt(raw.assumptions, ASSUMPTION_KEYS, `${prefix}.assumptions`);

  if (!isRecord(raw.model)) failAt(`${prefix}.model`, 'expected an object.');
  validateStringAt(raw.model.risk, `${prefix}.model.risk`);
  validateStringAt(raw.model.water, `${prefix}.model.water`);

  if (raw.preset !== undefined) {
    const pp = `${prefix}.preset`;
    if (!isRecord(raw.preset)) failAt(pp, 'expected a preset object.');
    if (typeof raw.preset.name !== 'string' || raw.preset.name.length === 0) {
      failAt(`${pp}.name`, 'expected a non-empty string.');
    }
    if (!isRecord(raw.preset.aliases)) failAt(`${pp}.aliases`, 'expected an aliases record.');
    for (const [ak, av] of Object.entries(raw.preset.aliases)) {
      if (typeof av !== 'string') failAt(`${pp}.aliases.${ak}`, 'expected a string.');
    }
  }
}

export function isValidSnapshot(raw: unknown): raw is Snapshot {
  try {
    validateJoinedFrameAt(raw, 'snapshot');
    return true;
  } catch {
    return false;
  }
}

/**
 * Structural validation of the backend world static block (docs/CONTRACT.md section 3).
 */
export function validateWorldStaticAt(world: unknown): void {
  if (!isRecord(world)) failAt('world', 'expected an object.');
  if (world.size !== runtimeConfig.gridSize) {
    failAt('world.size', `expected ${runtimeConfig.gridSize}, received "${String(world.size)}".`);
  }
  if (!isFiniteNumber(world.cell_km) || world.cell_km <= 0) {
    failAt('world.cell_km', 'expected a positive finite number.');
  }
  if (world.tick_minutes !== runtimeConfig.tickMinutes) {
    failAt('world.tick_minutes', `expected ${runtimeConfig.tickMinutes}, received "${String(world.tick_minutes)}".`);
  }
  for (const layerKey of ['elevation_b64', 'dune_b64', 'rock_b64', 'spice_b64'] as const) {
    const value = world[layerKey];
    if (typeof value !== 'string') {
      failAt(`world.${layerKey}`, 'expected a base64 grid string.');
    }
    validateGridAt(value, `world.${layerKey}`);
  }
  if (!Array.isArray(world.fields)) failAt('world.fields', 'expected an array.');
  for (let i = 0; i < world.fields.length; i += 1) {
    const field = world.fields[i];
    const fp = `world.fields[${i}]`;
    if (!isRecord(field)) failAt(fp, 'expected a field object.');
    if (!Number.isInteger(field.index)) failAt(`${fp}.index`, 'expected an integer.');
    if (!isCoordPair(field.cell)) failAt(`${fp}.cell`, 'expected a [number, number] pair.');
    if (!isFiniteNumber(field.stock_t)) failAt(`${fp}.stock_t`, 'expected a finite number.');
    if (!isFiniteNumber(field.spice)) failAt(`${fp}.spice`, 'expected a finite number.');
  }
  if (!Array.isArray(world.roster) || world.roster.length === 0) {
    failAt('world.roster', 'expected a non-empty array.');
  }
  for (let i = 0; i < world.roster.length; i += 1) {
    const entry = world.roster[i];
    const rp = `world.roster[${i}]`;
    if (!isRecord(entry)) failAt(rp, 'expected a roster entry object.');
    if (typeof entry.id !== 'string' || entry.id.length === 0) {
      failAt(`${rp}.id`, 'expected a non-empty string.');
    }
    if (typeof entry.kind !== 'string' || !VALID_ENTITY_KINDS.has(entry.kind)) {
      failAt(`${rp}.kind`, `unsupported entity kind "${String(entry.kind)}".`);
    }
    if (typeof entry.name !== 'string') failAt(`${rp}.name`, 'expected a string.');
    if (!isCoordPair(entry.cell)) failAt(`${rp}.cell`, 'expected a [number, number] pair.');
  }
  if (!isRecord(world.preset)) failAt('world.preset', 'expected an object.');
}



