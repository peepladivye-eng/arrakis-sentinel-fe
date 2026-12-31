/**
 * Joined backend contract Ã¢â‚¬â€ single source of truth for all frame types (AGENTS.md F8).
 * Matches .kiro/specs/backend-tapes-integration/design.md Section 1.
 */

export type PolicyName = 'baseline' | 'sentinel_no_trust' | 'sentinel_full';

export const POLICY_NAMES: readonly PolicyName[] = [
  'baseline',
  'sentinel_no_trust',
  'sentinel_full',
] as const;

export type EntityKind =
  | 'outpost'
  | 'refinery'
  | 'depot'
  | 'vendor'
  | 'broker'
  | 'harvester'
  | 'carrier'
  | 'sensor'
  | 'rescuer';

export type EntityStatus = 'ok' | 'degraded' | 'quarantined' | 'lost' | 'offline';

export type AlertSeverity = 'info' | 'warn' | 'critical';

export interface Forecast {
  p10: number;
  p50: number;
  p90: number;
}

export interface EntityBase {
  id: string;
  kind: EntityKind;
  name: string;
  pos: [number, number];
  trust: number;
  status: EntityStatus;
  pop?: number;
  stock_kl?: number; // depot, vendor
  forecast?: Forecast; // outpost
  shortage?: boolean;
  tank_l?: number;
  cap_l?: number;
  task?: string; // harvester, carrier, rescuer
  route?: Array<[number, number]>;
  cargo_t?: number;
  fuel?: number;
  field?: number | null;
  dest?: string | null;
  replanned_at?: number | null;
  lost_cause?: string | null;
  load_kl?: number; // carrier
  target?: string | null; // rescuer
  reading?: number; // sensor
  consistency?: number;
  z?: number;
  flagged?: boolean;
}

export interface Hotspot {
  cell: [number, number];
  p: number;
  r: number;
  eta_ticks: number;
  drivers: string[];
  label: string;
}

export interface Shipment {
  from: string;
  to: string;
  kl: number;
  carrier: string | null;
  phase: string;
  route: Array<[number, number]>;
}

export interface Alert {
  id: string;
  severity: AlertSeverity;
  text: string;
  entity_id: string | null;
  tick: number;
}

export interface FlaggedTransaction {
  id: string;
  tick: number;
  type: string;
  from_id: string | null;
  to_id: string | null;
  amount_solari: number;
  score: number;
  reasons: string[];
  held: boolean;
}

export interface LedgerHead {
  index: number;
  hash: string;
  ok: boolean;
  first_bad: number | null;
}

export interface Block {
  index: number;
  hash: string;
  ok: boolean;
}

export interface Kpis {
  spice_delivered_t: number;
  harvesters_lost: number;
  lost_worm: number;
  lost_storm: number;
  water_shortage_hours: number;
  harvesters_saved: number;
  thumpers_deployed: number;
  spoofs_caught: number;
  replans_risk: number;
  worm_events: number;
  strandings: number;
  harvesters_active: number;
  min_water_days: number;
  mission_health: number;
  sensors_quarantined: number;
  sensors_offline: number;
  fraud_loss: number;
  flagged: number;
  blocked: number;
  escrow_held: number;
  escrow_released: number;
  escrow_frozen: number;
}

export interface KpisSolari {
  revenue: number;
  fuel: number;
  replacement: number;
  thumpers: number;
  water_purchase: number;
  shortage_penalty: number;
  rescue: number;
  net_profit: number;
  harvesters_saved: number;
  water_per_kg: number;
  recycling_index: number;
}

export interface ActiveEvent {
  id: string;
  type: string;
  params: Record<string, string | number | boolean | number[]>;
  start: number;
  end: number;
  target: string | null;
  scripted: boolean;
}

export interface WormEvent {
  cell: [number, number];
}

export interface StormCell {
  id: number;
  cx: number;
  cy: number;
  radius: number;
  intensity: number;
}

export interface Thumper {
  id: string;
  cell: [number, number];
  ticks_left: number;
  saving: number | null;
}

export interface RescueAssignment {
  rescuer_id: string;
  harvester_id: string;
  eta: number;
  tick: number;
}

export interface RescueUnsaved {
  harvester_id: string;
  shortfall_ticks: number;
}

export interface RescueState {
  assignments: RescueAssignment[];
  unsaved: RescueUnsaved[];
}

export interface ParetoPlan {
  weights: { beta: number; profit: number };
  exp_tonnes: number;
  exp_loss: number;
  water_use: number;
  selected: boolean;
}

export interface SensorSite {
  cell: [number, number];
  gain: number;
}

export interface Assumptions {
  spice_price: number;
  machine_value: number;
  gamma: number;
  c_fuel: number;
  recycling_index: number;
  thumper_cost: number;
  shortage_penalty_per_hour: number;
}

export interface ModelState {
  risk: string;
  water: string;
}

export interface PresetInfo {
  name: string;
  aliases: Record<string, string>;
  hazard?: string; // backend sends as required, kept optional for mock compat
  currency?: string; // backend sends as required, kept optional for mock compat
}

export interface Snapshot {
  service?: 'world' | 'integrity';
  tick: number;
  sim_time: number; // integer sim minutes
  speed: number;
  policy: PolicyName;
  seed: number;
  risk_b64: string;
  risk_hi_b64?: string;
  storm_b64: string;
  entities: EntityBase[];
  hotspots: Hotspot[];
  shipments: Shipment[];
  alerts: Alert[];
  kpis: Kpis;
  kpis_solari: KpisSolari;
  active_events: ActiveEvent[];
  worm_events: Array<[number, number]>;
  storms: StormCell[];
  thumpers: Thumper[];
  rescue: RescueState;
  pareto: ParetoPlan[];
  imputed_cells: Array<[number, number]>;
  sensor_sites: SensorSite[];
  assumptions: Assumptions;
  model: ModelState;
  flagged_tx: FlaggedTransaction[];
  ledger_head: LedgerHead;
  chain: Block[];
  preset?: PresetInfo;
}

export type TapeService = 'world' | 'integrity' | 'mock';

export interface TapeMeta {
  seed: number;
  policy: PolicyName;
  ticks: number;
  tape_hash: string;
  service: TapeService;
  scenario?: string;
  preset?: string;
  contract_version?: string;
  label?: string;
  mock?: boolean;
}

export interface Tape {
  meta: TapeMeta;
  world: Record<string, unknown>;
  frames: Snapshot[];
}


