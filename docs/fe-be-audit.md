# Frontend ↔ Backend Contract Audit
**Date:** 2026-12-31  
**Scope:** Full frontend-to-backend contract for Arrakis Sentinel  
**Backend source of truth:** `C:\Users\Lenovo\arrakis-sentinel\world-service\sentinel_world\api\schemas.py` and `...\integrity-service\sentinel_integrity\schemas.py`  
**Frontend source of truth:** `src/api/types.ts`, `src/app/source/`, `src/connect/`

---

## Executive Summary

The contract is **largely sound** for tape/mock mode. Five issues will cause failures or silent data loss in **live mode** (`tapeMode: 'live'`), which is the current default in `backend.config.ts`. The most critical is a broken inject wire: event-dock buttons and keyboard shortcuts **never reach the backend** because `EventDockAdapter` omits `onInject`. Two control actions (`step_back`, `scrub`) sent to the backend do not exist in its `ControlRequest` schema. One policy name (`collect`) exists on the backend but is unknown to the frontend validator, causing hard validation failures if that policy is ever active. Two field-type mismatches exist between the backend Python types and the frontend TypeScript types that could pass silently in live mode but would corrupt displayed data.

---

## Findings

### BLOCKER-1 — Event inject is fully disconnected in live mode

**File:** `src/connect/panels/core/EventDockAdapter.tsx` (all lines)  
**Also:** `src/connect/keyboard.ts` actions `injectStorm`, `injectWorm`, `injectFraud`, `injectSpoof`, `injectTamper`

**What is wrong:**  
`EventDockAdapter` renders `<EventDock {...props} />` without passing `onInject`. The `EventDock` component type marks `onInject` as optional (`onInject?: (type: InjectEventType) => void`) so TypeScript does not warn, but clicking any inject button silently does nothing. The keyboard handler in `src/connect/keyboard.ts` handles `injectStorm` etc. as keymap actions, but there is no case for those actions in the keyboard handler — grep finds the keymap config registers them but the handler switch statement has no matching cases. `LiveBackendSource.inject()` exists and is correctly implemented (`type: 'inject', event: eventType, params`), but no code path calls it from the UI layer.

**Backend expects:** `InjectRequest { type: Literal["storm_front","worm_surge","sensor_spoof","water_diversion","supply_cut","fraud_burst","ledger_tamper"], params: dict }`  
**Frontend sends:** nothing — the `onInject` prop is never wired.

**Fix:** In `EventDockAdapter`, get the live source, cast it to `LiveBackendSource`, and pass `onInject={(type) => source.inject(type, {})}`. Add matching cases for `injectStorm`, `injectWorm`, etc. in `src/connect/keyboard.ts`.

---

### BLOCKER-2 — `step_back` and `scrub` control actions do not exist in backend ControlRequest

**File:** `src/app/store/createSentinelStore.ts` lines 376, 389  
**Also:** `src/app/source/types.ts` `ControlAction` type

**What is wrong:**  
The store sends `{ action: 'step_back', value: 1 }` and `{ action: 'scrub', value: tick }` over the WebSocket via `LiveBackendSource.control()`. The backend `ControlRequest` schema (world-service) only accepts:

```
"play" | "pause" | "step" | "speed" | "reset" | "set_policy" | "set_seed" | "set_preset" | "set_scenario" | "seek"
```

`step_back` and `scrub` are not in that list. The backend will reject these with a Pydantic validation error. In `LiveSource.control()` the message is wrapped as `{ type: 'control', payload: { action, value } }`, while `LiveBackendSource.control()` uses `sendRaw` with the flat format `{ type: 'control', action, value }`. The backend probably expects the flat format, but the wrapped format from `LiveSource.control()` (used for other paths) will also fail silently.

**Fix:** Map `step_back` → `step` with a negative value (or simply ignore it in live mode), and map `scrub` → `seek`. Remove `step_back` and `scrub` from `ControlAction` for live mode, or add a translation layer in `LiveBackendSource.control()`.

---

### HIGH-1 — `collect` policy name exists on backend, unknown to frontend validator

**File:** `src/app/source/joinedFrame.ts` `VALID_POLICIES` set (line ~18)  
**Also:** `src/api/types.ts` `PolicyName` type

**What is wrong:**  
Backend `schemas.py` defines `PolicyName = Literal["baseline", "sentinel_no_trust", "sentinel_full", "collect"]`. The frontend `VALID_POLICIES` set and `PolicyName` union only contain the first three. If the backend sends a snapshot with `policy: "collect"`, `validateJoinedFrameAt` will throw `TapeValidationError` with `unsupported policy "collect"`, dropping the frame entirely and stalling the live feed. The frontend type `PolicyName` is also incomplete.

**Fix:** Add `"collect"` to `VALID_POLICIES`, `PolicyName`, and `POLICY_NAMES` in `src/api/types.ts`, and handle it wherever `policy` is displayed.

---

### HIGH-2 — LiveSource wraps control payload differently from LiveBackendSource

**File:** `src/app/source/LiveSource.ts` `control()` method (lines 123–135)  
**vs.** `src/app/source/LiveBackendSource.ts` `control()` method (lines 233–240)

**What is wrong:**  
`LiveSource.control()` sends `{ type: 'control', payload: { action, value } }` (nested under `payload`).  
`LiveBackendSource.control()` bypasses this by calling `sendRaw({ type: 'control', action, value })` (flat).  
The backend `ControlRequest` Pydantic model is a flat object `{ action, value }`. The world-service WebSocket handler presumably unpacks the outer envelope and passes the inner object to `ControlRequest`. If the handler pattern-matches on `type == 'control'` and feeds `payload` directly to Pydantic, the flat format from `LiveBackendSource` is correct. However if any code path uses the base `LiveSource.control()` for the world connection (e.g. in tests that use `LiveSource` directly instead of `LiveBackendSource`), the nested format will silently fail validation on the backend. Document clearly which format the WS handler expects, and ensure only one format is used.

---

### HIGH-3 — `Shipment.carrier` is `string | null` in frontend but `str` (non-null) in backend

**File:** `src/api/types.ts` line 77: `carrier: string | null`  
**Backend:** `sentinel_world/api/schemas.py` `Shipment.carrier: str` (no `None`)

**What is wrong:**  
The frontend type allows `carrier` to be `null`. The backend schema declares it as a required `str`. This means:
1. The backend will never send `null` for `carrier`, so the frontend defensive `null` guard is harmless but indicates a stale assumption.
2. More importantly, `src/connect/scene/adapters.ts` `mapRoutesToView` reads `sh.from` and `sh.to` without guards but `carrier` is never read there, so no crash. However, if any future code branches on `carrier === null`, it will never fire with live data, causing latent logic bugs.
3. The `from_` alias fix in `normalizeWorldFrame` is correct and necessary — Pydantic v2 with `populate_by_name=True` and `alias="from"` serialises the Python field as `from_` in some serialiser modes. The fix handles both cases.

**Fix:** If the backend can send a carrier-less shipment in future, add `Optional[str]` to the backend schema. Otherwise remove `| null` from the frontend type to keep them in sync.

---

### HIGH-4 — `FlaggedTransaction.from_id` / `to_id` are non-nullable in integrity backend but nullable in frontend

**File:** `src/api/types.ts` lines 94–95: `from_id: string | null; to_id: string | null`  
**Backend:** `sentinel_integrity/schemas.py` `FlaggedTx.from_id: str` and `to_id: str` (both non-null, no `Optional`)

**What is wrong:**  
The integrity service schema has `from_id: str` and `to_id: str` as plain required strings, not `Optional`. The frontend type marks both as `string | null` and the validator `validateFlaggedTxAt` calls `validateNullableStringAt` for both. In live mode the integrity service will always provide strings, so this is safe but the types are out of sync. If code ever guards on `tx.from_id === null` for live-mode data, it will never be true.

**Fix:** Change backend schema to `Optional[str]` (if nulls are possible) or remove `| null` from frontend (if they are always present). Keep types in sync.

---

### HIGH-5 — `Snapshot.service` field sent by backend is not in frontend `Snapshot` type

**File:** `src/api/types.ts` — `Snapshot` interface has no `service` field  
**Backend:** `sentinel_world/api/schemas.py` `Snapshot.service: Literal["world"]` — always present  
**Also:** `sentinel_integrity/schemas.py` `Snapshot.service: Literal["integrity"]`

**What is wrong:**  
The backend always includes `service: "world"` in every snapshot frame. `normalizeWorldFrame` in `LiveBackendSource` does a spread of the raw record into `Snapshot`, so `service` will be present at runtime but the TypeScript type does not declare it. `validateJoinedFrameAt` does not check for `service`, so it passes through unvalidated. This is benign today but means:
- The frontend cannot distinguish world-only from integrity frames by type alone.
- If any downstream code reads `frame.service`, TypeScript will error.

**Fix:** Add `service?: 'world' | 'integrity'` to the `Snapshot` interface, or strip it in `normalizeWorldFrame`.

---

### MEDIUM-1 — `WorldStatic.service` field not checked in `validateWorldStaticAt`

**File:** `src/app/source/joinedFrame.ts` `validateWorldStaticAt` function  
**Backend:** `sentinel_world/api/schemas.py` `WorldStatic.service: Literal["world"]`

**What is wrong:**  
The backend `WorldStatic` always includes `service: "world"`. The frontend validator `validateWorldStaticAt` does not check this field, so a mis-routed integrity or other JSON blob could pass static validation and corrupt terrain grids.

**Fix:** Add `if (world.service !== 'world') failAt('world.service', ...)` as the first check.

---

### MEDIUM-2 — `Snapshot.speed` backend type is `int`, frontend expects `number` (float allowed)

**File:** `src/api/types.ts` `Snapshot.speed: number`  
**Backend:** `sentinel_world/api/schemas.py` `Snapshot.speed: int`

**What is wrong:**  
Minor type mismatch. The backend sends integer speed values (1, 2, 4, 8). The frontend type is `number` (float). `toSpeed()` in `mappers.ts` correctly clamps to `1 | 2 | 4 | 8`, so there is no runtime impact. However, `validateJoinedFrameAt` calls `validateFiniteNumberAt` which allows floats — it would accept `speed: 1.5` without error even though the backend would never produce it.

**Fix:** Low-risk as-is. Document the int constraint or add an integer check in the validator.

---

### MEDIUM-3 — `Entity.route` declared as `list[list[int]]` in backend but frontend types it as `Array<[number, number]>`

**File:** `src/api/types.ts` `EntityBase.route?: Array<[number, number]>`  
**Backend:** `sentinel_world/api/schemas.py` `Entity.route: list[list[int]] | None`

**What is wrong:**  
Backend sends integer cell coordinates (e.g. `[[12, 34], [15, 36]]`). Frontend type expects exactly two-element tuples, which is correct. The backend `list[list[int]]` is unbounded — a future backend change could add a Z coordinate (3-element lists) without a schema version bump. The validator `validateCoordListAt` enforces exactly 2 elements (`isCoordPair`), which would then throw and drop frames. No current bug, but fragile.

**Fix:** Document the two-element constraint in the backend schema (`cell: list[int] = Field(min_length=2, max_length=2)`).

---

### MEDIUM-4 — `PresetInfo.hazard` and `PresetInfo.currency` are required on backend but optional on frontend

**File:** `src/api/types.ts` `PresetInfo` interface: `hazard?: string; currency?: string`  
**Backend:** `sentinel_world/api/schemas.py` `PresetInfo.hazard: str` and `PresetInfo.currency: str` (both required, non-optional)

**What is wrong:**  
The backend always sends `hazard` and `currency` in `PresetInfo`. The frontend marks them as optional. This is a one-way mismatch (backend is stricter), so no runtime crash — the frontend will always receive both fields. However, `mapThreatPanelProps` reads `stormEvent?.params.edge` but never reads `preset.hazard` or `preset.currency`, which may be intentional. No current bug.

**Fix:** Remove `?` from `hazard` and `currency` in the frontend `PresetInfo` type to match the backend contract.

---

### MEDIUM-5 — `validateJoinedFrameAt` requires all WORLD + INTEGRITY KPI keys on live world-only frames

**File:** `src/app/source/joinedFrame.ts` lines where `validateNumericKeysAt` is called with `[...WORLD_KPI_KEYS, ...INTEGRITY_KPI_KEYS]`  
**Also:** `src/app/source/LiveBackendSource.ts` `normalizeWorldFrame` (does not add integrity KPI defaults)

**What is wrong:**  
`validateJoinedFrameAt` validates `kpis` against the full combined list of 22 keys (16 world + 6 integrity). `normalizeWorldFrame` only sets `flagged_tx`, `ledger_head`, and `chain` defaults for world-only frames. It does **not** zero-fill the 6 integrity KPI keys (`fraud_loss`, `flagged`, `blocked`, `escrow_held`, `escrow_released`, `escrow_frozen`). If `LiveBackendSource` ever runs the frame through `validateJoinedFrameAt` (e.g. if `skipValidation` is removed), it will throw because `kpis.fraud_loss` etc. are missing. Currently `skipValidation: true` is set on both sources in `LiveBackendSource`, so this is masked. This is a latent correctness bug that will surface if validation is ever re-enabled on live frames.

**Fix:** In `normalizeWorldFrame`, add zero defaults for all integrity KPI keys:
```typescript
kpis: isRecord(raw.kpis) ? {
  ...raw.kpis,
  fraud_loss: 0, flagged: 0, blocked: 0,
  escrow_held: 0, escrow_released: 0, escrow_frozen: 0,
} : { fraud_loss: 0, flagged: 0, blocked: 0, escrow_held: 0, escrow_released: 0, escrow_frozen: 0 },
```

---

### MEDIUM-6 — Inject wire: `LiveBackendSource.inject()` sends `event` key but backend may expect `type` key

**File:** `src/app/source/LiveBackendSource.ts` lines 243–247  
**vs.** `src/app/source/LiveSource.ts` lines 141–147

**What is wrong:**  
`LiveBackendSource.inject()` sends:
```json
{ "type": "inject", "event": "storm_front", "params": {} }
```
`LiveSource.inject()` sends:
```json
{ "type": "inject", "payload": { "type": "storm_front", "params": {} } }
```
The backend `InjectRequest` model has `type` (the event type) and `params`. Whichever WS envelope format the backend handler uses to unpack the inner message, the two implementations are inconsistent. If the handler expects `payload.type`, `LiveBackendSource`'s `event` key will silently be ignored and `params` will come through empty. If it expects a flat `event` key, `LiveSource`'s nested format fails. Neither format matches the Pydantic `InjectRequest` field name `type` directly.

**Fix:** Standardise to: `{ "type": "inject", "payload": { "type": eventType, "params": params } }` in `LiveBackendSource.inject()` to match `LiveSource.inject()`, and confirm the backend WS handler unpacks `payload`.

---

### LOW-1 — `Snapshot.risk_hi_b64` is always present (non-optional) in backend schema

**File:** `src/api/types.ts` `Snapshot.risk_hi_b64?: string`  
**Backend:** `sentinel_world/api/schemas.py` `Snapshot.risk_hi_b64: str` (required, non-optional)

**What is wrong:**  
The frontend marks `risk_hi_b64` as optional. The backend always sends it. `decodeFrameGrids` in `adapters.ts` correctly guards with `frame.risk_hi_b64 ? ...`. No runtime impact — the guard just always fires. Optionality in the frontend type could mislead future developers.

**Fix:** Remove `?` from `risk_hi_b64` in the frontend `Snapshot` type, or confirm whether the backend can omit it in certain modes.

---

### LOW-2 — Timeline `maxTick` logic assumes tape bounds; live mode has no `totalTicks`

**File:** `src/connect/panels/core/mappers.ts` `mapTimelineProps` lines ~355–360  
**Also:** `src/app/source/types.ts` `TapeBounds`

**What is wrong:**  
`mapTimelineProps` computes `maxTick` as `Math.max(clock.maxTick, frames.length > 0 ? frames.length : currentTick)`. In live mode `LiveBackendSource.getFrames()` returns at most the last one frame (line `return this.lastWorldFrame ? [this.lastWorldFrame] : []`), so `frames.length` is always 0 or 1. The timeline will show `maxTick = currentTick` with no future extent, which is correct for live mode — but the lane (sparkline) will always show a single point. This is a UX limitation, not a contract bug. The seek/scrub controls in live mode will call `control({ action: 'seek', value: tick })` which the backend handles, but requesting a tick beyond the current live tick is undefined behavior.

**Fix:** In live mode, disable the timeline scrubber (or render a "LIVE" indicator), and document that `maxTick = currentTick` is intentional.

---

### LOW-3 — `ledger_head.index` integrity check in `validateIntegrityFrameAt` will fail live frames

**File:** `src/app/source/backendTapes.ts` `validateIntegrityFrameAt` lines ~220–225

**What is wrong:**  
Tape validation checks `ledger_head.index === tick - 1` (1-based tick coverage). Live frames from the integrity WS may not follow this exact tick-based indexing if the ledger grows independently of simulation ticks. This check only runs on tape mode (backendTapes loading), not live mode (skipValidation=true), so it does not cause a live failure — but if tape integrity files are ever generated with a different ledger advance rate, loading will fail.

**Fix:** Verify the backend ledger always advances exactly one block per tick, or loosen the check to `ledger_head.index >= tick - 1`.

---

### LOW-4 — `mappers.ts` `mapReplayPanelProps` hardcodes `SEN-10` sensor ID

**File:** `src/connect/panels/extra/mappers.ts` line ~175: `f.entities.find((e) => e.id === 'SEN-10')`

**What is wrong:**  
The replay panel tries to find a sensor with the hardcoded ID `'SEN-10'` before falling back to any `sensor` kind entity. This ID is mock-data specific. In live mode with a different seed, the sensor IDs will differ. The fallback to `e.kind === 'sensor'` will fire, so this is not a crash — but it is an implicit mock assumption leaking into production code (violates AGENTS.md F4/F11).

**Fix:** Remove the hardcoded `'SEN-10'` lookup; always use `f.entities.find((e) => e.kind === 'sensor')`.

---

### LOW-5 — `mapLedgerEditorProps` hardcodes `ownerId` values (`vendor-3`, `sensor-1`)

**File:** `src/connect/panels/extra/mappers.ts` lines ~217–218  
```typescript
ownerId: bad ? 'vendor-3' : 'sensor-1',
```

**What is wrong:**  
Block `ownerId` is hardcoded to `'vendor-3'` and `'sensor-1'` regardless of live data. In live mode these IDs may not exist or may not be the tampered entities. The backend block data (`chain: list[Block]`) only carries `index`, `hash`, `ok` — it does not carry an `ownerId`. The frontend is fabricating this for display. It will show the wrong entity name in live mode. Violates AGENTS.md F7 (client holds no business logic) and F11 (do not present generated numbers as results).

**Fix:** Either remove `ownerId` from the display entirely, or derive it from `flagged_tx` for the bad block index.

---

## Field-by-Field Snapshot Schema Comparison

| Backend field | Backend type | Frontend type | Status |
|---|---|---|---|
| `service` | `Literal["world"]` required | **missing** | HIGH-5 |
| `tick` | `int` | `number` | OK (int is a number) |
| `sim_time` | `int` | `number` | OK |
| `speed` | `int` | `number` | MEDIUM-2 |
| `policy` | includes `"collect"` | missing `"collect"` | HIGH-1 |
| `seed` | `int` | `number` | OK |
| `preset` | required `PresetInfo` | optional `PresetInfo` | MEDIUM-4 |
| `risk_b64` | `str` | `string` | OK |
| `risk_hi_b64` | `str` required | `string` optional | LOW-1 |
| `storm_b64` | `str` | `string` | OK |
| `entities[].route` | `list[list[int]]` unbounded | `Array<[number,number]>` | MEDIUM-3 |
| `shipments[].from_` / alias `from` | `str` required | `string` (via alias fix) | OK with normalizeWorldFrame |
| `shipments[].carrier` | `str` required | `string \| null` | HIGH-3 |
| `flagged_tx[].from_id` | `str` required | `string \| null` | HIGH-4 |
| `flagged_tx[].to_id` | `str` required | `string \| null` | HIGH-4 |
| `kpis.fraud_loss` etc. (6 integrity KPIs) | absent in world snapshot | required by validator | MEDIUM-5 |
| `preset.hazard` | `str` required | `string` optional | MEDIUM-4 |
| `preset.currency` | `str` required | `string` optional | MEDIUM-4 |
| All other Snapshot fields | match | match | OK |

## WorldStatic Schema Comparison

| Backend field | Frontend check in `validateWorldStaticAt` | Status |
|---|---|---|
| `service: Literal["world"]` | **not checked** | MEDIUM-1 |
| `size` | checked == `runtimeConfig.gridSize` | OK |
| `cell_km` | checked > 0 | OK |
| `tick_minutes` | checked == `runtimeConfig.tickMinutes` | OK |
| `elevation_b64`, `dune_b64`, `rock_b64`, `spice_b64` | grid validated | OK |
| `fields[].index`, `.cell`, `.stock_t`, `.spice` | all validated | OK |
| `roster[].id`, `.kind`, `.name`, `.cell` | all validated | OK |
| `preset` | checked `isRecord` only | OK (extra fields ignored) |

## Integrity Snapshot Schema Comparison

| Backend field | Frontend handling in `mergeIntegrity` | Status |
|---|---|---|
| `service: Literal["integrity"]` | not checked | MEDIUM-1 analog |
| `tick` | used for frame matching | OK |
| `entities[].trust` | overlaid onto world entities | OK |
| `entities[].status` | overlaid (only ok/degraded/quarantined) | OK |
| `flagged_tx[].from_id` | `str` in backend, `\| null` in FE | HIGH-4 |
| `flagged_tx[].to_id` | same | HIGH-4 |
| `ledger_head` | merged | OK |
| `chain` | merged | OK |
| `kpis` (6 keys) | merged | OK |
| `alerts` | merged, deduped | OK |

## Control Command Comparison

| Frontend ControlAction | Backend ControlRequest action | Status |
|---|---|---|
| `play` | `play` | OK |
| `pause` | `pause` | OK |
| `step` | `step` | OK |
| `step_back` | **not in backend schema** | BLOCKER-2 |
| `speed` | `speed` | OK |
| `scrub` | **not in backend schema** | BLOCKER-2 |
| `seek` | `seek` | OK |
| `reset` | `reset` | OK |
| `set_policy` | `set_policy` | OK |
| `set_seed` | `set_seed` | OK |
| — | `set_preset` (backend only, FE never sends) | n/a |
| — | `set_scenario` (backend only, FE never sends) | n/a |

## Inject Event Type Comparison

| Frontend InjectEventType | Backend InjectRequest type | Status |
|---|---|---|
| `storm_front` | `storm_front` | OK (name correct, **never sent** — BLOCKER-1) |
| `worm_surge` | `worm_surge` | OK (name correct, **never sent**) |
| `fraud_burst` | `fraud_burst` | OK (name correct, **never sent**) |
| `sensor_spoof` | `sensor_spoof` | OK (name correct, **never sent**) |
| `ledger_tamper` | `ledger_tamper` | OK (name correct, **never sent**) |
| — | `water_diversion` (backend only) | n/a |
| — | `supply_cut` (backend only) | n/a |

---

## Prioritised Fix List

1. **BLOCKER-1** Wire `onInject` in `EventDockAdapter`; implement inject keyboard handler cases.
2. **BLOCKER-2** Map/block `step_back` and `scrub` in `LiveBackendSource.control()`.
3. **HIGH-1** Add `"collect"` policy everywhere.
4. **HIGH-5** Add `service` field to `Snapshot` type or strip it in normalizer.
5. **MEDIUM-5** Zero-fill integrity KPIs in `normalizeWorldFrame`.
6. **MEDIUM-6** Standardise inject envelope format across `LiveSource` and `LiveBackendSource`.
7. **HIGH-3/4** Align `carrier`, `from_id`, `to_id` nullability.
8. **MEDIUM-1** Add `service` check to `validateWorldStaticAt`.
9. **MEDIUM-4** Make `hazard`/`currency` required on FE `PresetInfo`.
10. **LOW-4/5** Remove hardcoded `SEN-10` and `vendor-3`/`sensor-1` IDs from mappers.
