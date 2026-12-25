/**
 * Client Snapshot data contract (AGENTS.md F8).
 * Matches docs/PLAN.md sections 5 and 5.1.
 * Will be replaced by generated types once the backend OpenAPI schema exists.
 */

export type PolicyName = 'baseline' | 'sentinel_no_trust' | 'sentinel_full';

export const POLICY_NAMES: readonly PolicyName[] = [
  'baseline',
  'sentinel_no_trust',
  'sentinel_full',
] as const;

export type EntityStatus = 'ok' | 'degraded' | 'quarantined' | 'lost';

export type EntityKind =
  | 'outpost'
  | 'refinery'
  | 'depot'
  | 'vendor'
  | 'harvester'
  | 'carrier'
  | 'sensor'
  | 'rescuer';

export type AlertSeverity = 'info' | 'warn' | 'critical';

export interface EntityBase {
  id: string;
  kind: EntityKind;
  name: string;
  pos: [number, number];
  trust: number;
  status: EntityStatus;
  task?: string;
  route?: Array<[number, number]>;
  cargo_t?: number;
  fuel?: number;
  pop?: number;
  tank_l?: number;
  cap_l?: number;
  forecast_p10?: number;
  forecast_p50?: number;
  forecast_p90?: number;
  shortage?: boolean;
  reading?: number;
  consistency?: number;
}

export interface Hotspot {
  cell: [number, number];
  p: number;
  eta_ticks: number;
  drivers: string[];
}

export interface Shipment {
  from: string;
  to: string;
  kl: number;
  route: Array<[number, number]>;
}

export interface Alert {
  id: string;
  severity: AlertSeverity;
  text: string;
  entity_id: string;
  tick: number;
}

export interface FlaggedTransaction {
  id: string;
  score: number;
  reasons: string[];
  tick?: number;
  amount_solari?: number;
}

export interface LedgerHead {
  index: number;
  hash: string;
  ok: boolean;
  first_bad: number | null;
}

export interface Kpis {
  spice_delivered: number;
  harvesters_lost: number;
  water_shortage_hours: number;
  fraud_loss: number;
  mission_health: number;
}

export interface ActiveEvent {
  type: string;
  params: Record<string, string | number | boolean>;
  start_tick?: number;
  end_tick?: number;
}

export interface Thumper {
  id: string;
  cell: [number, number];
  ticks_left: number;
}

export interface RescueAssignment {
  rescuer_id: string;
  harvester_id: string;
  eta: number;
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
  weights: Record<string, number>;
  exp_tonnes: number;
  exp_loss: number;
  water_use: number;
  selected: boolean;
}

export interface KpisSolari {
  revenue: number;
  fuel: number;
  replacement: number;
  fraud_loss: number;
  shortage_penalty: number;
  net_profit: number;
  harvesters_saved: number;
  water_per_kg: number;
}

export interface PresetInfo {
  name: string;
  aliases: Record<string, string>;
}

export interface Snapshot {
  tick: number;
  sim_time: string;
  speed: number;
  policy: PolicyName;
  risk_b64: string;
  storm_b64: string;
  entities: EntityBase[];
  hotspots: Hotspot[];
  shipments: Shipment[];
  alerts: Alert[];
  flagged_tx: FlaggedTransaction[];
  ledger_head: LedgerHead;
  kpis: Kpis;
  active_events: ActiveEvent[];
  risk_hi_b64?: string;
  thumpers?: Thumper[];
  rescue?: RescueState;
  pareto?: ParetoPlan[];
  kpis_solari?: KpisSolari;
  imputed_cells?: Array<[number, number]>;
  sensor_sites?: Array<[number, number]>;
  preset?: PresetInfo;
}

export interface TapeMeta {
  seed: number;
  policy: PolicyName;
  ticks: number;
  tape_hash: string;
  contract_version: string;
  label?: string;
  mock?: boolean;
}

export interface Tape {
  meta: TapeMeta;
  world: Record<string, unknown>;
  frames: Snapshot[];
}
