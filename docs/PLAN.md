# Arrakis Sentinel: Dunesday Track 2 master plan (final scope)

Dec 23, 2026 · @Denver

## 1. Verdict and locked decisions

Build Arrakis Sentinel: one simulated Arrakis where threat prediction, water management, harvest planning and fraud detection feed a single trust-aware planner, shown as a 3D digital twin.

The official guidelines change four things from our earlier draft:

- **All four example systems are in scope.** Track 2 lists threat prediction, water management, extraction optimisation and fraud detection. Rule 3 only requires one. Covering all four, joined by one mechanism, is what separates us from a single-model dashboard.
- **Fraud detection means transactions.** The earlier “sabotage” idea becomes one pattern inside a transaction-screening engine that is cross-checked against physical telemetry.
- **Water is a full pillar.** It gets its own forecast, optimiser and panel.
- **Simulated data is explicitly allowed.** A synthetic world is compliant if we state it openly and measure every model against known ground truth.

The rules fix the rest: one track, one submission per team, built during the hackathon, original work, a working or partially working prototype, a source repository, and a 5 to 6 slide deck in the prescribed order. Round deadlines are not published, so section 13 lists what to confirm.

| Decision | Locked choice | Reason |
| --- | --- | --- |
| Track | Track 2, Arrakis Pulse | Team choice |
| Product name | Arrakis Sentinel | Short, memorable, fits the theme |
| Scope | All four pillars, one trust loop | Answers the objective and the 25% problem-solving criterion |
| Data | Fully synthetic, seeded, generated in the repo | Allowed by the rules, reproducible, no licensing risk |
| Backend | Python 3.11, FastAPI, numpy, scipy, scikit-learn, networkx | One language for simulation, ML and optimisation |
| Frontend | React, TypeScript, Vite, three.js via React Three Fiber | 3D scene plus a dense control UI |
| Source of truth | The Python simulation engine; the browser only renders | No duplicated logic, no contract drift |
| Demo safety | Record and replay of runs (“tape”) | Demo runs with no backend and no network |
| Evidence | Three-policy ablation over 20 seeds plus model metrics | Proves the system helps, not just that it runs |
| Process | Short phases, each ending in a gate with commands that must pass | Always have something submittable |

### Final scope: what changed after the first draft

The team locked a final scope on 23 December. It keeps everything above and adds the items below. Where an earlier section and this one disagree, this one wins. The new items are specified in sections 3 (catalogue), 4.1 (methods), 5.1 (stack), 6.7 (data, tests, evaluation), 9.1 (phases) and 10.1 (agent prompts).

| Decision | Locked choice | Reason |
| --- | --- | --- |
| Product shape | A configurable platform: a core plus switchable modules, set up per customer by configuration files. Presets: Arrakis (demo) and mining (Should) | Gives the business model slide a real mechanism and shows the engine is not hard-wired to Dune |
| Pillars | Five: Threat Oracle, Harvest Planner, Rescue Dispatch, Water Ledger, Integrity Engine | Rescue dispatch uses the risk forecast and the assignment solver we already have |
| Planning objective | Net profit in solari, with expected loss priced from risk, not tonnes alone | Makes the risk map worth money and turns the ablation into a loss-avoided figure |
| Uncertainty | Risk gets a 90% upper bound and the planner uses a blend of the estimate and the bound. Water bands are conformalised | Lets us say the plan stays safe when predictions are off, and test it |
| Integrity additions | Fraud rings, GPS-versus-yield mass balance (under-declaration and fuel theft), escrow freeze, tamper-it-yourself | Covers collusion and smuggling, with a strong local hook: illegal sand mining |
| Real data | NASA POWER desert weather sets climate parameters. Worms are fictional, so no real data can label them | Honest use of real data. Claims on slides are limited to what it does |
| Language console | Could. A typed-command parser is the fallback and the demo never depends on a network call | A failed API call cannot end the demo |
| Offline-first field units with CRDTs | Cut. Listed under Future Scope | Heavy to build properly and not needed for the rubric |
| Scope guard | Must items first, evidence before polish, Could items only after G6 | Depth in the 25% criteria beats breadth |

## 2. Winning thesis and rubric strategy

We win by earning the 50% that sits in Technical Implementation and Problem-Solving with measured results, then locking the other 50% with a demo that cannot fail.

Most entries will pick one example system and ship a dashboard around one model. Integration and evidence are the gap, so those are what we build.

| Criterion | Weight | What a judge needs to see | Our proof | Where it lives |
| --- | --- | --- | --- | --- |
| Innovation and Creativity | 20% | Something that is not a standard dashboard | One trust score links fraud signals, sensor integrity, routing and water allocation. Financial records are reconciled against physical telemetry. A sensor spoof hides a worm and the system recovers. | Demo act 3, deck slide 2 |
| Technical Implementation | 25% | Real algorithms, clean architecture, tests, working code | Calibrated gradient-boosted risk model, quantile water forecast, LP water allocation, Hungarian harvest assignment, A\* routing, fraud ensemble with graph cycles, hash-chained ledger, deterministic engine, CI | Repo, deck slide 3 |
| Problem-Solving and Effectiveness | 25% | Evidence that it solves the stated problem | Three-policy ablation over 20 seeds with confidence intervals, model metrics against baselines, honest synthetic-data caveat | Impact panel, EVAL.md, deck slide 2 |
| User Experience and Interface | 15% | Clarity, polish, usability on a projector | Single-screen command center, semantic colour, layer toggles, keyboard shortcuts, presentation mode | Live demo, design system |
| Presentation and Demonstration | 15% | Story, timing, composed answers | Five-minute four-act script, failover ladder, rehearsed Q&A | Section 8 |

Four operating principles keep the build honest:

1. Every claim on a slide is backed by a number in the repo that a judge can regenerate with one command.
2. No feature without a demo moment, and no demo moment without a test.
3. Synthetic data is a stated assumption on the slide and in the app, never something a judge discovers.
4. Every team member can explain every module. The final round includes technical questions, so code nobody can explain is a liability.

## 3. Product definition

Arrakis Sentinel is a command center for a simulated desert economy. It predicts threats, rations water, plans harvests and polices transactions through one shared trust score.

**Primary user:** the operations commander of an outpost network, who must decide each hour where to send harvesters, where to ship water, and which counterparties to trust.

**Pitch line:** On Arrakis three things kill you: the worm you cannot see, the water you cannot ration, and the partner you cannot trust. Sentinel handles all three in one loop.

### The four pillars

| Pillar | Official example it answers | What it does | Core method | What the judge sees |
| --- | --- | --- | --- | --- |
| Threat Oracle | Environmental Threat Prediction | Forecasts worm risk per map cell for the next 2 hours and tracks storm fronts | Gradient-boosted classifier with isotonic calibration; storm advection nowcast | Risk heatmap, ranked hotspots with ETA, forecast versus actual |
| Water Ledger | Smart Water Management | Tracks tanks, forecasts levels with uncertainty bands, allocates shipments | Quantile gradient boosting; linear program | Tank gauges with p10 to p90 bands, shortage alerts, shipment arrows |
| Harvest Planner | Resource Extraction Optimisation | Chooses fields, assigns harvesters, routes safely, delivers to trusted refineries | Site scoring, Hungarian assignment, A\* | Routes on terrain, spice delivered, losses avoided |
| Integrity Engine | Fraud Detection | Scores transactions and sensor data, maintains trust, keeps a tamper-evident ledger | Robust statistics, isolation forest, graph cycles, physical reconciliation, hash chain | Flagged transactions with reason codes, ledger chain, trust rings |

### Feature catalogue and tiers

Must-haves define submission candidate 1. Should-haves are built in the polish phase. Stretch items are only attempted after the freeze checklist passes.

| ID | Feature | Tier |
| --- | --- | --- |
| M1 | Procedural 3D terrain with sand shader and entity markers | Must |
| M2 | Deterministic seeded simulation engine with a 7-day run | Must |
| M3 | Threat Oracle: risk overlay, hotspot list, calibration shown | Must |
| M4 | Water Ledger: forecast bands and LP shipments | Must |
| M5 | Harvest Planner: Hungarian assignment, A\* routes, trust-aware destinations | Must |
| M6 | Integrity Engine: at least 5 fraud patterns detected with reason codes | Must |
| M7 | Hash-chained ledger with tamper detection and visible chain | Must |
| M8 | Trust score per entity that changes routing, allocation and sensor weighting | Must |
| M9 | Event dock: storm, worm surge, fraud burst, sensor spoof, ledger tamper | Must |
| M10 | Record and replay tape with timeline scrubber | Must |
| M11 | Impact panel: three-policy ablation and model metrics | Must |
| M12 | Repo, README, tests, CI, 6-slide deck, demo script | Must |
| S1 | Cinematic demo mode with camera paths | Should |
| S2 | Entity explain cards: trust history and reason codes | Should |
| S3 | Layer toggles and keyboard shortcuts | Should |
| S4 | Forecast versus actual overlay on the timeline | Should |
| S5 | Presentation mode: larger UI scale, higher contrast | Should |
| S6 | Hosted live URL | Should |
| S7 | 90-second demo video | Should |
| S8 | Policy flip: switch between the three recorded runs of the same scenario at the same tick | Should |
| X1 | Volumetric storm fog | Stretch |
| X2 | Live split-screen: Sentinel on versus baseline | Stretch |
| X3 | Sound design | Stretch |
| X4 | D\* Lite incremental replanning | Stretch |
| X5 | What-if planner: drag a harvester, see predicted risk and cost | Stretch |

### Final-scope feature additions

These rows extend the table above. IDs N1 to N23 are new; X3 (sound) is folded into N22 and X5 (what-if planner) into N19.

| ID | Feature | Tier | Specified in |
| --- | --- | --- | --- |
| N1 | Config layer with the Arrakis preset: entities, hazards, thresholds, objectives and modules in YAML | Must | 4.1 A |
| N2 | Risk upper bound and robust planning | Must | 4.1 B |
| N3 | Profit-aware objective and solari KPIs | Must | 4.1 C |
| N4 | Mass-balance check from GPS hours and cargo: under-declaration and fuel theft | Must | 4.1 G |
| N5 | Fraud rings: community detection on the transaction graph | Must | 4.1 H |
| N6 | Black-box replay of a lost harvester from the tape | Must | 4.1 Q |
| N7 | Impact panel in solari with loss avoided against baseline (extends M11) | Must | 4.1 C |
| N8 | Thumper placement: decoys that pull worms away from routes | Should | 4.1 D |
| N9 | Pareto plan picker: yield, water use and risk | Should | 4.1 E |
| N10 | Tamper-it-yourself: a judge edits a ledger entry and the chain flags it | Should | 4.1 J |
| N11 | Rescue dispatch with a hard arrival deadline | Should | 4.1 F |
| N12 | Sensor self-healing and new-sensor placement | Should | 4.1 I |
| N13 | Escrow freeze on unreconciled spice sales | Should | 4.1 J |
| N14 | Water-per-kilogram score and recycling index | Should | 4.1 K |
| N15 | Role views: planner, field crew, auditor, with an action log | Should | 4.1 L |
| N16 | Mining preset: the same engine reconfigured | Should | 4.1 A |
| N17 | Spice-blow kriging with a scout bandit | Could | 4.1 M |
| N18 | Natural-language command console with a typed fallback | Could | 4.1 N |
| N19 | What-if forks: two strategies side by side | Could | 4.1 O |
| N20 | Dynamic spice pricing | Could | 4.1 P |
| N21 | Risk-priced insurance pool | Could | 4.1 P |
| N22 | Sound design | Could | Section 7 |
| N23 | Offline-first field units with CRDTs | Cut | Future Scope |

## 4. The core loop and the math

One cost links the four pillars: distance on terrain, plus threat, plus distrust. A sabotage event visibly changes what the system does, and that is the whole demo.

The loop runs every tick: **Sense** (sensors and transactions enter the ledger), **Predict** (risk map, storm map, water forecast), **Decide** (assign, route, allocate), **Verify** (score evidence, update trust), **Act** (execute, quarantine, replan). Trust also feeds back into Sense: a sensor with low trust is down-weighted, so a spoofed sensor stops corrupting the risk map once it is caught.

### Formulas

Grid path cost for a step from cell u to neighbour v (8-connected). R(v) is the worm risk index in \[0,1\] (calibrated event probability divided by its 99.5th percentile on training worlds, clipped at 1, stored with the model), S(v) is storm intensity in \[0,1\], h is normalised elevation.

```latex
c(u \to v) = d(u,v)\,\bigl(1 + \kappa_s\,|\Delta h_{uv}|\bigr)\,\bigl(1 + \kappa_w\,S(v)\bigr) + \beta\,R(v)
```

Destination score for a harvester or caravan at position p choosing a refinery, depot or vendor d. Quarantined entities (trust fell below 0.35 and has not yet recovered to 0.60) are excluded outright.

```latex
J(d) = \mathrm{pathcost}(p,d) + \delta\,(1 - T_d), \qquad d \text{ eligible only if not quarantined}
```

Trust update with fast loss and slow recovery. Evidence e is in \[0,1\].

```latex
T_i \leftarrow T_i + \eta_{\uparrow}\,(1 - T_i)\,(1 - e_i) - \eta_{\downarrow}\,T_i\,e_i
```

Evidence is event-based, with no memory. At each tick it is the maximum of three signals: the highest score among the entity’s flagged transactions this tick (0 if none), 1 if its records fail the hash check, and 1 minus the sensor consistency when consistency is below 0.5 (otherwise 0). Recovery comes only from the slow gain term. Required test: an honest entity falsely flagged on 3% of ticks at score 0.6 keeps a mean trust of at least 0.7 over 672 ticks, and sustained evidence of 1 takes trust below 0.35 within 4 ticks.

Water allocation linear program, solved with `scipy.optimize.linprog` (HiGHS). Flows f are in kilolitres from source s to outpost o, u is unmet need.

```latex
\min_{f,u}\; \sum_{o} w_o\,u_o + \sum_{s,o}\Bigl(\tfrac{\mathrm{pathcost}(s,o)}{100} + \lambda_T\,(1 - T_s)\Bigr) f_{so}
```

Subject to: supply per source, zero if the source is quarantined; need per outpost; total carrier capacity per window; all variables non-negative.

```latex
\sum_{o} f_{so} \le \mathrm{stock}_s\,\mathbb{1}[s \text{ not quarantined}], \quad \sum_{s} f_{so} + u_o \ge \mathrm{need}_o, \quad \sum_{s,o} f_{so} \le \mathrm{cap}_{\text{carriers}}
```

Need is the shortfall to a target level under the pessimistic forecast: need\_o = max(0, target\_o minus level p10 at +24 ticks) times tank capacity in kL, with the target at 60% of capacity.

Harvest assignment value of harvester h to field f, maximised with the Hungarian algorithm (`scipy.optimize.linear_sum_assignment`). Q\_f is site quality, Y nominal yield per tick, W the work window. A pair with V at or below 0 stays idle.

```latex
V_{hf} = Y\,W\,Q_f - \varphi\,\bigl(\mathrm{pathcost}(h,f) + \min_{d}\,J_f(d)\bigr), \qquad Q_f = \mathrm{spice}_f\,(1 - \bar R_f)
```

Sensor weighting in feature building: weight 1 if trust is 0.6 or more, 0 if below 0.35 (value replaced by inverse-distance interpolation from trusted neighbours), linear in between.

### Default parameters

All live in `config/params.yaml`. Tune only there.

| Parameter | Symbol | Default | Meaning |
| --- | --- | --- | --- |
| Slope penalty | kappa\_s | 8 | Cost per unit elevation change |
| Storm slowdown | kappa\_w | 3 | Cost multiplier at full storm |
| Threat weight | beta | 40 | Cost units per unit of risk |
| Distrust weight | delta | 80 | Cost units per unit of distrust |
| Water trust weight | lambda\_T | 1.5 | Cost per kilolitre per unit of distrust |
| Unmet water weight | w\_o | 20 x sqrt(pop / mean pop) | Priority of an outpost |
| Trust gain rate | eta\_up | 0.02 | Recovery per tick |
| Trust loss rate | eta\_down | 0.25 | Loss per tick under full evidence |
| Initial trust | T0 | 0.9 | Every entity at start |
| Quarantine below |  | 0.35 | Excluded from decisions |
| Release above |  | 0.60 | Hysteresis to leave quarantine |
| Evidence |  | Event-based, no decay | Score of flagged transactions at this tick |
| Fraud flag threshold |  | 0.60 | Transaction flagged |
| Nominal yield | Y | 0.8 tonnes per tick | Per harvester |
| Work window | W | 12 ticks | One extraction assignment |
| Fuel and distance factor | phi | 0.02 tonnes per cost unit | Converts cost to tonnes |
| Cell size and tick |  | 1 km, 15 sim minutes | 96 ticks per sim day |
| Forecast refresh |  | every 4 ticks | Risk, water |
| Harvest replan |  | every 12 ticks, or when max risk on a route exceeds 0.45 |  |
| Water replan |  | every 8 ticks, or on a shortage flag |  |

### Engine tick order

1. Advance environment: wind, storm fronts, seismic field, hidden worm process.
2. Emit sensor telemetry (with noise, or spoofed if an attack is active) and append to the ledger.
3. Every 4 ticks: build features, run the risk model, refresh storm nowcast and water forecast.
4. Generate transactions for the tick, inject scripted fraud, score them.
5. Update evidence and trust for every entity, apply quarantine and release rules.
6. Verify the ledger tail. Run a full verification when an inject or user asks.
7. Run planners on their triggers: harvest assignment and routing, water LP.
8. Move entities, resolve worm and storm effects, extraction, deliveries, tank levels.
9. Compute KPIs, write the snapshot, send it to clients, append to the tape.

### The three policies compared

The same scenario seed and the same events run under each policy, so differences are caused only by the policy.

| Policy | Prediction | Trust and fraud action | Planning |
| --- | --- | --- | --- |
| Baseline (reactive operator) | None: beta = 0, no forecasts | None: trust frozen at 0.9, fraud never screened | Nearest field, risk-blind shortest path, ship water when a tank falls below 20%, split by population |
| Sentinel without trust | Full risk, storm and water forecasts | Screening runs and logs flags but changes no decision: delta = 0, lambda\_T = 0, no quarantine, sensor weight always 1 | Full optimisers |
| Sentinel full | Full | Full: trust, quarantine, sensor re-weighting | Full optimisers |

### 4.1 Final-scope methods

Every method below is a design. Targets are for iteration and results are reported as measured. New parameters go in `config/params.yaml`; entity and domain settings go in the preset files described in A.

**A. Config layer and presets (N1, N16).** The engine reads names, hazards and weights from YAML, never from code.

- `config/presets/arrakis.yaml` and `config/presets/mining.yaml`, each validated by a pydantic `Preset` model at start-up.
- Sections: `entities` (kind aliases and display names, for example harvester to haul truck), `hazard` (label, sensor unit, source type), `thresholds` (quarantine, flag, water minimum), `objective` (weights for profit, risk, water), `modules` (which of the five pillars and extras are enabled), `roles` (visible panels per role) and `integrations` (names of the export hooks, stubs only).
- Renaming changes labels and parameter values. The simulation, models and planners are shared. The mining preset is a configuration demo of the same engine, not a second validated model, and the deck says so.
- A test loads both presets, runs 96 ticks each, and checks that the snapshot schema is identical.

**B. Risk upper bound and robust planning (N2).**

- Plain split conformal intervals degenerate on binary labels, so the risk bound is bin-based. On validation seeds 61 to 70, group samples into 10 equal-count bins of predicted probability and compute the 90% Clopper-Pearson upper limit of the observed event rate in each bin. Call it p\_hi.
- Divide by the same 99.5th-percentile scale as R (section 4) to get R\_hi. Water bands use conformalised quantile regression on the same validation seeds.
- The planner uses a blend of the estimate and its bound:

```latex
\tilde R(v) = (1 - \rho)\,R(v) + \rho\,R_{\text{hi}}(v), \qquad \rho = 0.5
```

- The blended risk replaces R in the path cost, the assignment value and the destination score. Add parameter `rho` to the table in section 4 (default 0.5).
- Robustness test: re-run the ablation on seeds 71 to 80 with the true worm rate multiplied by 1.5 while the model is unchanged. Report harvesters lost with rho = 0.5 against rho = 0. The claim on the slide is exactly what the numbers show.

**C. Profit objective and solari KPIs (N3, N7).** The harvest assignment value becomes net profit. P is the spice price in solari per tonne, M the replacement value of a harvester, and gamma the expected-loss slope.

```latex
V_{hf} = P\,Y\,W\,Q_f - c_{\text{fuel}}\,\mathrm{pathcost}(h,f) - M\,\min\Bigl(1,\ \gamma \sum_{v \in \mathrm{route}(h,f)} \tilde R(v)\Bigr) - \delta\,\bigl(1 - T_d\bigr)
```

- Defaults: P from the transaction generator in `params.yaml`; M = 6 full cargo loads at P; gamma = 0.02; c\_fuel set so fuel is about 8% of revenue on a typical sortie. These are modelling assumptions and the app labels them so.
- The baseline policy ignores the risk and trust terms, as before.
- New KPIs, all in solari over 7 sim days: gross revenue, fuel cost, harvester replacement cost, fraud loss, shortage penalty (a fixed cost per outpost-hour below 15% water), and net profit. Loss avoided is net profit of a policy minus net profit of baseline on the same seed.
- The Impact panel shows net profit and loss avoided with the paired 95% interval for each policy.

**D. Thumper placement (N8).**

- Thumpers are a deployable decoy: up to 2 active at once, each lasting 12 ticks, cost 300 solari per deployment. They are a new action in the engine and an extra parameter set `thumper` in `params.yaml` (radius 12, relocation probability 0.6, decoy radius 3).
- Mechanism in the world: a worm event that would start within the radius of an active thumper is relocated to within the decoy radius with the relocation probability. The hidden process owns this logic.
- The planner knows the parameters, as an operator knows what a thumper does, but never imports the hidden process. It estimates the effect analytically: R is scaled down along routes inside the radius and an extra risk spike is added at the decoy site, away from any route.
- Placement is greedy over candidate sand cells within the radius of a route, choosing the cell that lowers the summed \\tilde R along active routes by the most, net of the deployment cost. Deploy only if the saving exceeds the cost.
- Report harvesters lost with and without thumpers on seeds 71 to 90. If thumpers do not help, remove the feature from the demo and keep the result in `EVAL_NOTES.md`.

**E. Pareto plan picker (N9).**

- Sweep the objective weights (risk weight beta and profit weight) over a 5 by 5 grid, solve the assignment and routing for each, and record expected tonnes, expected loss and water use. Keep the non-dominated plans.
- The panel plots expected yield against expected loss with water use as point size. Clicking a point applies its weights to the live planner.
- Budget: all 25 solves in under 300 ms.

**F. Rescue dispatch (N11).**

- A new roster kind `rescuer` (3 carryalls, speed 4 cells per tick, based at depots). A worm alert fires when a hotspot has probability at least 0.30 and a harvester is within 3 cells of the hotspot or on a route through it. The deadline for that harvester is its `eta_ticks` minus 1.
- Cost of rescuer r for harvester h is flight time. A pair is feasible only if flight time does not exceed the deadline. Solve with the Hungarian method, infeasible pairs priced at a large constant.
- Output: assignments, and a list of harvesters that cannot be saved with the current fleet, each with the shortfall in ticks. A rescued harvester is removed from the danger disc and returns to idle.
- New KPI: harvesters saved. Baseline never dispatches.

**G. Mass-balance check (N4).** Harvesters report GPS position every tick, so field time and cargo are known to the engine.

- Expected tonnes for a delivery are Y times the field ticks times Q\_f, capped at cargo capacity. Under-declaration residual: (expected minus declared) divided by expected. A delivery is flagged when the residual is above 0.30 and the robust z-score of residuals for that harvester is above 3.
- Fuel theft: fuel bought by a crew is compared with the fuel burned along its path. Flag when purchased exceeds burned by more than 40% and the robust z-score is above 3.
- Injected patterns: under-declared harvest (declared 30% to 70% below cargo, the remainder sold off the ledger) and fuel theft (purchases 50% to 150% above burn).
- Detector weight 0.90, same as the existing physical reconciliation. This is the check that mirrors comparing GPS logs with weighbridge records in sand mining.

**H. Fraud rings (N5).**

- Build a weighted graph over the last 96 ticks. Run Louvain community detection (`networkx.community.louvain_communities`, fixed seed) on the undirected projection.
- A community is a ring candidate when it has 3 to 8 members, at least 80% of its members’ volume stays inside it, reciprocity is at least 0.5, and net flow is balanced: absolute in minus out is at most 10% of volume for most members.
- The ring score is the product of internal share and reciprocity. Detector weight 0.80. Reason code: `ring`.
- Injected pattern: collusion ring (4 to 6 entities trading among themselves for 48 ticks with balanced flows and no simple 2 to 4 cycle). Metrics are reported per pattern like the others.

**I. Sensor self-healing and placement (N12).**

- Storms bury sensors: when local storm intensity exceeds 0.7, each sensor goes offline with probability 0.02 per tick and returns after 24 ticks. Offline and quarantined sensors are replaced by the inverse-distance mean of trusted neighbours, and the app marks the cell as imputed.
- Placement recommendation: greedy maximum coverage. A cell is covered if a trusted sensor is within 4 cells. Weight cells by mean risk index and spice density, and recommend up to 3 new sensor sites, with the coverage gain shown for each.

**J. Escrow and tamper-it-yourself (N10, N13).**

- Spice-sale payments are held in escrow for one tick. They are released when the physical reconciliation residual has a z-score below 2 and the receiver is not quarantined, and frozen otherwise. This is the mechanism behind the automatic hold in the fraud-loss KPI (section 6.6).
- Tamper-it-yourself: the Integrity panel lists recent ledger blocks. In judge mode a block can be edited. The edit is applied to the live chain but never to the replica. `POST /api/ledger/verify` returns `first_bad`, the chain turns red, and the owner of the edited record loses trust through the per-record digests (section 6.5). The detector does not guess a saboteur beyond what the digests show.

**K. Water footprint (N14).** Water per kilogram of spice is litres bought for harvest crews divided by kilograms delivered. The recycling index is a fixed parameter (default 0.92) that scales crew water demand. Both are shown as KPIs and labelled as assumptions.

**L. Role views (N15).**

- Roles: planner (all controls), field crew (mobile layout, own harvester, read-only), auditor (ledger, trust, action log, read-only).
- The server checks a role header on `POST /api/control` and `POST /api/inject`; non-planner roles get a 403. Every accepted action is written to an action log (SQLite): tick, role, action, parameters.
- This is a demonstration of role separation, not production authentication, and the README says so.

**M. Spice kriging and scout bandit (N17, Could).**

- The world holds hidden undiscovered deposits. Scouts (idle rescuers) sample spice density with noise sigma 0.1 at visited cells.
- A Gaussian process (`GaussianProcessRegressor`, RBF plus white noise) gives a mean and a confidence map. Thompson sampling over candidate cells picks where scouts go next, trading exploration against sending harvesters to known fields.
- Metric: deposits discovered within 3 sim days against random scouting on seeds 71 to 90.

**N. Language console (N18, Could).**

- Input such as “Send 3 harvesters to the richest fields under 20% worm risk, keep water above 40%” becomes a pydantic `PlanConstraints` object: `n_harvesters`, `max_risk`, `min_water_fraction`, `objective`.
- The primary path is one LLM call with structured output, validated against the schema. The fallback is a typed-template parser that needs no network. The parsed constraints are shown for confirmation before they apply. Free text is never executed.

**O. What-if forks (N19, Could).** Fork a deep copy of the engine at the current tick, run a second policy or setting, and show both KPI sets live. Live mode only; determinism guarantees the fork is exact.

**P. Pricing and insurance (N20, N21, Could).** Spice price follows a mean-reverting AR(1) around its base with occasional shocks. An insurance pool charges each sortie a premium of M times the sortie’s expected loss times 1.25, and pays M for each loss. The panel shows pool balance by policy.

**Q. Black-box replay (N6).** After a harvester is lost, the client replays the 24 ticks before the loss from the tape. It lists only recorded facts: risk index at the loss cell each tick, the hotspot drivers, whether the route was replanned, the consistency of nearby sensors, and the trust of any sensor involved. The headline is “the last tick at which the risk at the loss cell crossed 0.45 and the route had not changed”, or “no warning was available” when none did.

**R. Real-data use.** `scripts/fetch_power.py` fetches NASA POWER daily weather for a Thar-like point once, writes `data/power_thar.csv` with its source and licence note, and the generator reads that file to set the diurnal temperature range, humidity range and the evaporation constant. The app never calls the network at run time. Real seismic data is not used to label anything.

## 5. Architecture and stack

Python owns the truth and the browser renders it: one engine, one generated contract, and a recorded tape as the failover.

*Diagram: One trust score links four modules; the browser only renders (architecture · build time, core, delivery)*

BUILD TIME\
SENTINEL CORE (PYTHON)\
DELIVERY\
Seeded world · hidden worm process\
Train and evaluate · writes models, metrics\
Ablation runs · 3 policies, 20 seeds\
Threat Oracle · risk, storm maps\
Integrity Engine · fraud and ledger\
Trust store: one score per entity\
Water Ledger · forecast and LP\
Harvest Planner · assign and route\
FastAPI · REST and WebSocket\
React + three.js · 3D scene, panels\
Tape file · gzipped snapshots\
sensor weights\
evidence\
caps flows\
destinations\
live\
replay

The risk and storm maps from the Threat Oracle feed both planners; those links are left off the drawing so the trust links stay readable. The client reads the same snapshots from the live socket or from a recorded tape, and cannot tell which.

### Components

| Component | Responsibility | Tech | Entry point |
| --- | --- | --- | --- |
| World generator | Seeded terrain, entity roster, hidden worm process | numpy, scipy.ndimage | `build_world(seed)` |
| Simulation engine | Tick loop, event injection, KPIs, policies | Python, numpy | `Engine.step()`, `Engine.inject()` |
| Threat Oracle | Feature builder, risk model, storm nowcast | scikit-learn | `predict_risk(features)` |
| Water Ledger | Quantile forecast, allocation LP | scikit-learn, scipy | `forecast_water()`, `plan_water()` |
| Harvest Planner | Site scoring, Hungarian assignment, A\* | scipy, heapq | `plan_harvest()` |
| Integrity Engine | Fraud detectors, trust store, hash-chained ledger | scikit-learn, networkx, hashlib | `score_batch()`, `Ledger.verify()` |
| API | REST plus WebSocket, schema source | FastAPI, pydantic v2, uvicorn | `sentinel.api.main:app` |
| Tape recorder | Gzipped JSON of every snapshot for replay | Python, gzip | `scripts/record_tape.py` |
| Client | 3D scene, panels, timeline, event dock | React, TypeScript, Vite, React Three Fiber, drei, postprocessing, zustand, framer-motion, Tailwind, d3-scale, d3-shape | `frontend/src/main.tsx` |
| Offline scripts | Train, evaluate, ablate, record | Python | `scripts/` |

Use the latest stable release of every library at project start, pin it in the lockfile, and do not upgrade mid-build. Any dependency beyond this list is recorded with a reason in `docs/DEPENDENCIES.md`.

### Repository layout

```text
arrakis-sentinel/
  AGENTS.md  README.md  Makefile  docker-compose.yml  .env.example
  docs/        PLAN.md  ARCHITECTURE.md  EVAL.md  DEMO_SCRIPT.md  DEPENDENCIES.md
  config/      params.yaml  scenario_demo.yaml
  backend/
    pyproject.toml
    sentinel/
      world/     terrain.py  entities.py  hidden_process.py
      sim/       engine.py  events.py  scenario.py  tape.py  policies.py
      ml/        features.py  risk_model.py  storm.py  water_model.py  train.py  evaluate.py
      ml/fraud/  generators.py  features.py  detectors.py  ensemble.py
      planning/  astar.py  costs.py  harvest.py  water_lp.py
      trust/     trust.py  ledger.py  sensor_check.py
      api/       main.py  schemas.py  ws.py
    tests/
    artifacts/   models/  eval/  tapes/
  frontend/
    package.json  vite.config.ts  tailwind.config.ts
    src/
      app/       App.tsx  store.ts  source.ts  decode.ts
      api/       types.gen.ts  client.ts
      scene/     Terrain.tsx  RiskOverlay.tsx  Entities.tsx  Routes.tsx  Weather.tsx  Effects.tsx  CameraRig.tsx  shaders/
      ui/        TopBar.tsx  ThreatPanel.tsx  WaterPanel.tsx  IntegrityPanel.tsx  EventDock.tsx  Timeline.tsx  ImpactPanel.tsx  EntityCard.tsx
      styles/    tokens.css
    tests/
  scripts/       record_tape.py  run_ablation.py  make_assets.sh
```

### Contract rules

- Pydantic models in `api/schemas.py` are the only definition of the data shape. TypeScript types are generated with `openapi-typescript` into `frontend/src/api/types.gen.ts` and never edited by hand.
- CI regenerates the types and fails if the committed file differs.
- The client store reads from one `source.ts` interface with two implementations, live WebSocket and tape player. No component knows which one is active.
- Grids are 64 by 64. Static layers and per-tick fields travel as base64 of a uint8 array, value = round(x times 255), row-major, index = y times 64 plus x.
- Positions are float cell coordinates, origin top-left, x to the right, y down.

### Snapshot contents

The `Snapshot` model carries everything one frame needs.

| Field | Content |
| --- | --- |
| `tick`, `sim_time`, `speed`, `policy` | Clock and active policy: `baseline`, `sentinel_no_trust`, `sentinel_full` |
| `risk_b64`, `storm_b64` | Worm risk and storm intensity grids |
| `entities[]` | Every outpost, refinery, depot, vendor, harvester, carrier and sensor with `id`, `kind`, `name`, `pos`, `trust`, `status` (`ok`, `degraded`, `quarantined`, `lost`) |
| Per-kind fields | Harvester: `task`, `route[]`, `cargo_t`, `fuel`. Outpost: `pop`, `tank_l`, `cap_l`, forecast `p10/p50/p90` at +24 ticks, `shortage`. Sensor: `reading`, `consistency` |
| `hotspots[]` | Top 8 risk cells: `cell`, `p`, `eta_ticks`, `drivers[]` |
| `shipments[]` | Active water flows: `from`, `to`, `kl`, `route[]` |
| `alerts[]` | `id`, `severity` (`info`, `warn`, `critical`), `text`, `entity_id`, `tick` |
| `flagged_tx[]` | Last 20 flagged transactions with `score`, `reasons[]` |
| `ledger_head` | `index`, `hash`, `ok`, `first_bad` |
| `kpis` | Spice delivered, harvesters lost, water-shortage hours, fraud loss, mission health 0 to 100 |
| `active_events[]` | Injected events still in effect |

### Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /api/world` | Static layers and the entity roster |
| `GET /api/state` | Current `Snapshot` (also puts the schema in OpenAPI) |
| `POST /api/control` | `{action: play, pause, step, speed, reset, set_policy, set_seed, value}` |
| `POST /api/inject` | `{type, params}` with type in `storm_front`, `worm_surge`, `fraud_burst`, `sensor_spoof`, `ledger_tamper`, `supply_cut`, `water_diversion` |
| `GET /api/ledger?from=&limit=` | Ledger blocks |
| `POST /api/ledger/verify` | Full chain verification, returns first bad index |
| `GET /api/explain/{entity_id}` | Trust history, evidence, reason codes |
| `GET /api/eval` | Model metrics and ablation tables from `artifacts/eval` |
| `GET /api/tapes`, `GET /api/tapes/{name}` | List and fetch recorded runs |
| `WS /ws` | Server sends `snapshot` and `event` messages; client sends `control` and `inject` with the REST payloads |

A tape is a gzipped JSON file `{meta: {seed, policy, ticks, tape_hash}, world, frames: Snapshot[]}`.

### Budgets and guarantees

- **Determinism:** one `numpy.random.Generator` per subsystem, spawned from `SeedSequence(seed)`. No global RNG anywhere. The same seed and the same injects produce an identical tape; the tape\_hash is the SHA-256 of the canonical JSON of the frames (floats rounded to 4 decimals, keys sorted), never of the gzip file; CI checks the `tape_hash`.
- **Engine speed:** at least 40 ticks per second headless on a laptop, including model inference every 4 ticks.
- **Payload:** snapshot at most 60 KB; sent at up to 8 Hz; a 672-tick tape at most 10 MB gzipped.
- **Frontend:** 60 fps target at 1080p on integrated graphics, never below 30; no React re-render per frame; scene state read through refs inside `useFrame`.
- **Hosting:** locally `make dev`. Publicly, the frontend runs in tape-only mode on a static host and always works; a hosted backend is optional and labelled Live when reachable.
- **Security hygiene:** no secrets in the repo, `.env.example` only, CORS limited to known origins, all inject parameters validated by pydantic.

### 5.1 Final-scope stack and contract additions

The stack above stays. These rows are added. Anything marked Could is installed only when that feature starts.

| Need | Choice | Notes |
| --- | --- | --- |
| Config presets | PyYAML and pydantic `Preset` models | Both presets load at start-up and in tests |
| Risk upper bounds | `scipy.stats.beta.ppf` for Clopper-Pearson | No new dependency |
| Water bands | Conformalised quantile regression, about 30 lines of numpy | Written by us |
| Fraud rings | `networkx.community.louvain_communities` with a fixed seed | Already a dependency |
| Rescue and harvest assignment | `scipy.optimize.linear_sum_assignment` | Already a dependency |
| Ledger, action log | `sqlite3` from the standard library | One file under `artifacts/` |
| Real weather data | `scripts/fetch_power.py` using `urllib` once, output committed to `data/power_thar.csv` | Source and licence noted in `docs/DEPENDENCIES.md` |
| Spice kriging (Could) | scikit-learn `GaussianProcessRegressor` | Already a dependency |
| Language console (Could) | The Anthropic Python SDK, one call with structured output, plus a typed-template parser | Added to `DEPENDENCIES.md` only if built; API key in `.env`, never in the repo |
| Sound (Could) | Web Audio API, muted by default | No library |
| Role views | A role header, a small middleware, and a role switch in the UI | Demonstration only, not authentication |

**Repository additions.**

```text
  config/presets/   arrakis.yaml  mining.yaml
  data/             power_thar.csv  README.md (source and licence)
  backend/sentinel/
    config/         preset.py  loader.py
    planning/       robust.py  pareto.py  rescue.py  thumper.py  profit.py
    trust/          mass_balance.py  rings.py  escrow.py  sensor_heal.py  placement.py
    ml/             uncertainty.py  kriging.py (Could)  bandit.py (Could)
    api/            roles.py  action_log.py  console.py (Could)
  backend/artifacts/ action_log.sqlite  eval/
  frontend/src/ui/  ParetoPanel.tsx  RescuePanel.tsx  ThumperLayer.tsx  ReplayPanel.tsx  LedgerEditor.tsx  RoleSwitch.tsx
  scripts/          fetch_power.py  calibrate_base_rate.py  make_fixture_tape.py  record_tapes.py
```

**Snapshot additions.**

| Field | Content |
| --- | --- |
| `risk_hi_b64` | The R\_hi grid, uint8, same encoding as `risk_b64` |
| `thumpers[]` | `id`, `cell`, `ticks_left` |
| `rescue` | `assignments[]` (`rescuer_id`, `harvester_id`, `eta`) and `unsaved[]` (`harvester_id`, `shortfall_ticks`) |
| `pareto[]` | Non-dominated plans: `weights`, `exp_tonnes`, `exp_loss`, `water_use`, `selected` |
| `kpis_solari` | `revenue`, `fuel`, `replacement`, `fraud_loss`, `shortage_penalty`, `net_profit`, `harvesters_saved`, `water_per_kg` |
| `imputed_cells[]` | Cells filled from neighbours, and `sensor_sites[]` recommendations |
| `preset` | Name of the active preset and its entity aliases |

**Endpoint additions.**

| Method and path | Purpose |
| --- | --- |
| `POST /api/thumper` | Deploy a thumper at a cell, or `{auto: true}` to accept the recommendation |
| `POST /api/pareto/select` | Apply the weights of one Pareto plan |
| `POST /api/ledger/edit` | Judge mode only: edit a block on the live chain, not the replica |
| `GET /api/replay/{harvester_id}` | The recorded 24-tick pre-loss summary (also computable from a tape in the client) |
| `GET /api/actions` | Action log, auditor role |
| `POST /api/console` | Could: text in, parsed `PlanConstraints` out for confirmation |

The tape format is unchanged, so tapes recorded before a feature lands remain valid; new snapshot fields default to empty.

## 6. Data and models

Everything is generated in the repo by seeded generators with known ground truth, which lets us measure every model honestly. The slides and the app both say the data is synthetic.

### 6.1 World generation

**Grid and layers.** 64 by 64 cells, 1 km each, one tick is 15 sim minutes. Static layers: elevation, dune depth, rock mask, rock distance, spice density.

- **Elevation:** sum over k = 0 to 4 of 0.5^k times a Gaussian-filtered white-noise field with sigma 16 / 2^k, normalised to \[0,1\].
- **Dune depth:** 0.5 + 0.5 sin(0.9 (x cos t + y sin t) + 3 w), with t = 0.6 rad and w a Gaussian-filtered noise field (sigma 6); zero on rock.
- **Rock:** the highest-elevation connected regions, about 18% of cells. Rock distance uses `scipy.ndimage.distance_transform_edt`.
- **Spice:** smoothed noise thresholded into blobs on sand only, scaled to \[0,1\], giving exactly 14 fields (regenerate until there are 14). Each field has a finite stock of 150 to 400 tonnes. A check confirms that no policy depletes more than 70% of total stock in 7 sim days; if one does, raise the stocks.

**Roster.** 8 outposts on rock (population 300 to 1,200, at least 10 cells apart), 2 refineries, 3 depots, 6 vendors (4 water, 2 spice brokers), 10 harvesters, 4 carriers, 24 sensors on a jittered 6 by 4 grid, then moved so that every spice field has a sensor within 4 cells. Names are invented and themed.

**Seeds.** Training worlds 1 to 60, validation 61 to 70, test 71 to 90. The demo world is seed 2027 and is never used for training or tuning; a test fails if 2027 appears in any training list.

**Environment.**

- **Wind:** a smooth vector field evolving as an AR(1) process with 0.98 per-tick correlation.
- **Temperature and humidity:** a diurnal sinusoid with noise; humidity moves inversely.
- **Storms:** Poisson arrivals at 0.5 per sim day, Gaussian blob of radius 8 to 14 cells, speed 0.5 to 1.0 cells per tick along the wind, life 40 to 90 ticks, S(v) = peak times exp(minus d squared over 2 r squared).
- **Seismic field:** AR(1) natural noise smoothed to a spatial correlation length of about 12 cells, plus a Gaussian bump (sigma 3) per active harvester, amplitude 1.0 while extracting and 0.4 while moving, plus decaying aftershocks. Sensors sample it with noise sigma 0.15.

**Hidden worm process.** The ground truth the models never see. Each z is the standardised latent field.

```latex
p_{\text{event}}(x,t) = \mathrm{clip}\bigl(p_0\,\exp(1.1\,z_{\text{seis}} + 0.9\,z_{\text{traffic}} + 0.7\,z_{\text{dune}} - 1.3\,z_{\text{rock}} + 0.5\,z_{\text{spice}} - 0.8\,z_{\text{recent}}),\,0,\,0.05\bigr)
```

An event creates a danger disc of radius 2 cells lasting 3 ticks. A harvester inside is destroyed with probability 0.85. The recent-event term counts events within 5 cells in the last 24 ticks.

The base rate p\_0 is set by `scripts/calibrate_base_rate.py`: under the baseline policy on validation seeds 61 to 70 over 672 ticks, mean losses are 3 to 5 harvesters per 7 sim days. Seed 2027 is never used for this. This calibrates scenario difficulty, not the comparison, and section 6.6 reports results at half and double the rate.

A test parses the imports of `ml/` and `planning/` and fails if either imports `world/hidden_process.py`. Models learn from generated data only.

### 6.2 Threat Oracle

**Samples.** Every cell every 4 ticks across training worlds. Negatives are subsampled 1 to 20 and re-weighted so calibration reflects the true base rate.

**Label.** At least one worm event within the 3 by 3 neighbourhood of the cell during the next 8 ticks (2 hours).

**Features (14).** Trust-weighted 3 by 3 mean seismic reading; seismic change over 4 ticks; harvester traffic density (EMA over 12 ticks, radius 3); wind speed; storm intensity; dune depth; rock distance in km; spice density; ticks since last event within 5 cells (cap 96); sine and cosine of hour; temperature; elevation; slope.

**Model.** `HistGradientBoostingClassifier` with max\_iter 300, learning rate 0.06, max\_leaf\_nodes 31, l2 1.0, early stopping on validation worlds. Calibrated with isotonic regression on validation worlds.

**Baselines to beat.** Climatology (constant base rate) and a heuristic that flags cells where the 3 by 3 seismic mean exceeds 1.5 standard deviations.

**Metrics on test worlds, targets.** Report actuals whatever they are; targets are for iteration, never edited to fit.

| Metric | Target |
| --- | --- |
| ROC-AUC | at least 0.85 |
| PR-AUC | at least 5 times the base rate |
| Calibration error: mean absolute gap between predicted and observed rate over 10 equal-count bins, divided by the base rate | at most 0.25 |
| Hotspot recall: events inside the top 5% risk cells | at least 0.50 |
| Brier score | lower than climatology, reported with skill score |

**Outputs.** Calibrated probability map and risk index map R (section 4), top-8 hotspot list with ETA and drivers (definitions in section 5), permutation feature importance, calibration curve, saved to `artifacts/eval/risk.json`.

**Storm nowcast.** Track the storm centroid over the last 4 ticks, estimate velocity, advect the current intensity field forward for up to 12 ticks, and widen it by 3% of radius per tick to express growing uncertainty. This feeds S in the path cost and the water forecast.

### 6.3 Water Ledger

**Physics.** Per outpost, demand per tick is population times 3.5 L per day divided by 96, times (1 + 0.25 S\_local), times a diurnal factor between 0.7 and 1.3. Tank capacity is 8 days of mean demand; initial level is 70% plus or minus 10%. A windtrap supplies capacity times humidity times a wind factor, with capacity at 70 to 110% of mean demand, so some outposts run a slow deficit. Output drops 40% when local storm intensity exceeds 0.5.

**Forecast.** `HistGradientBoostingRegressor` with quantile loss at 0.1, 0.5 and 0.9, predicting tank level as a fraction of capacity at +24 ticks. Features: current level fraction, demand EMA over 12 ticks, supply EMA over 12 ticks, maximum forecast storm intensity at the outpost over the next 24 ticks, sine and cosine of hour, population, windtrap ratio.

| Metric on test worlds | Target |
| --- | --- |
| p50 mean absolute error | at most 8% of capacity |
| Coverage of the p10 to p90 band | between 75% and 85% |

A shortage flag is raised when p10 falls below 15% of capacity. Allocation uses the linear program in section 4, with a target level of 60% of capacity. Four carriers hold 12 kL each per trip; a depot restocks slowly; vendor purchases create transactions that the Integrity Engine screens.

### 6.4 Harvest Planner

- **Fields:** the 14 strongest local maxima of smoothed spice density, with finite stock.
- **Harvesters:** cargo capacity 10 tonnes (extraction stops when full), fuel burn proportional to path cost, forced refuel at a trusted depot below 25% fuel.
- **Assignment:** Hungarian method on V from section 4. A pair with V at or below 0 stays idle.
- **Routing:** 8-connected A\* with an octile heuristic scaled by the minimum step cost. Replan when the maximum risk on the remaining route exceeds 0.45 or when the cost field changes by more than 10% on the route.
- **Delivery:** to the refinery with the lowest J. Delivered tonnes create a spice-sale transaction linked to the extraction event.
- **Correctness tests:** A\* cost equals Dijkstra cost on 200 random grids; Hungarian value equals brute force on 200 random 6 by 6 instances.

### 6.5 Integrity Engine

**Transactions.** About 3 to 8 per tick between crews, outposts, refineries, vendors and depots. Types: `spice_sale`, `water_purchase`, `fuel_purchase`, `wage`. Fields: `id`, `tick`, `from_id`, `to_id`, `type`, `amount_solari`, `quantity`, `unit_price`, `cell`, `ref_id`, `channel`. The `ref_id` links a sale to the extraction event or a purchase to the shipment that backs it.

**Injected fraud.** About 3% of transactions, six patterns, each with a physical cross-check where one exists.

| Pattern | How it is injected | Main signal | Physical cross-check |
| --- | --- | --- | --- |
| Phantom harvest | Spice sale quantity 30% to 200% above recorded cargo | Quantity residual z-score | Harvester cargo and time in field |
| Water diversion | Outpost consumption or invoice that breaks the water mass balance | Mass-balance residual | Tank level and shipment log |
| Structuring | 3 or more transactions at 90% to 99% of the 5,000 solari reporting threshold within 24 ticks | Count in band per entity | None |
| Wash trading | Cycle of length 2 to 4 with near-equal amounts within 24 ticks | Cycle count in transaction graph | No physical movement |
| Price manipulation | Unit price more than 35% from the rolling median for its type | Robust z-score (median and MAD) | None |
| Ghost vendor | New vendor with a burst of payments and no carrier ever visiting it | New-entity burst score | Zero physical contact |

**Detectors and ensemble.**

- Robust z-scores for price (weight 0.7), and for quantity residuals against recorded cargo as part of physical reconciliation (weight 0.9).
- Reporting-threshold band counter.
- Cycle detector with `networkx` on a rolling 24-tick transaction graph, cycles up to length 4.
- Physical reconciliation residuals against the engine’s own telemetry.
- `IsolationForest` (100 trees, contamination 0.03, scored every 4 ticks) on per-entity per-window features: transaction count, total amount, mean price z, new-entity flag, in/out ratio, cycle count, largest residual.
- Each detector yields s\_k in \[0,1\] through a logistic of its statistic. Ensemble score is noisy-or: s = 1 minus the product of (1 minus w\_k s\_k). Weights: reconciliation 0.9, cycles 0.8, ghost 0.8, band 0.7, price 0.7, isolation forest 0.6.
- Flag at s of 0.60 or more. Reason codes are the detectors with w\_k s\_k of 0.30 or more, strongest first.

| Metric on test worlds | Target |
| --- | --- |
| Recall per pattern at precision 0.70 or higher | at least 0.80 |
| False positive rate on clean traffic | at most 2% of transactions |
| Overall ROC-AUC | at least 0.90 |

**Hash-chained ledger.** One block per tick: `index`, `tick`, `prev_hash`, `tx_digest`, `telemetry_digest`, and `hash = sha256(index|tick|prev_hash|tx_digest|telemetry_digest)`. Digests are SHA-256 of canonical JSON (sorted keys, no spaces). The engine keeps an immutable replica. Verification recomputes every hash and compares with the replica. Tampering with block i makes verification return `first_bad = i`; the owner of the altered record gets ledger evidence 1 and loses trust; the chain turns red from i until the alert is acknowledged, then it is restored from the replica. This is tamper evidence for a single writer, not a blockchain with consensus, and the slides say so.

**Sensor consistency.** A sensor’s expected reading is the inverse-distance weighted mean of the natural seismic component at its 4 nearest sensors (each neighbour’s reading minus the bump predicted there from known harvester positions), plus the bump predicted at the sensor itself from those positions. With z = |reading minus expected| over the noise standard deviation, consistency = exp(minus max(0, z minus 2) / 2). A spoof is flagged when z exceeds 4 for 3 ticks in a row, or when a reading jumps by more than 3 standard deviations in one tick. Sensor evidence is 1 minus consistency.

### 6.6 Evaluation protocol

The evaluation answers one question: does Sentinel beat a reactive operator, and does the trust layer add value on top of prediction?

| KPI | Definition |
| --- | --- |
| Net spice delivered | Tonnes delivered over 7 sim days, minus tonnes skimmed by a compromised counterparty (30% of each delivery it receives while compromised; one refinery or broker per run, from a seeded tick) |
| Harvesters lost | Count of harvesters destroyed by worm or storm |
| Water-shortage exposure | Outpost-hours with tank level below 15% of capacity |
| Fraud loss | Sum of solari in fraudulent transactions that executed. A transaction is blocked, and does not count, if its sender or receiver is quarantined at that tick or its score is 0.9 or more (automatic hold). Baseline and Sentinel without trust never block, so they tie by design; the comparison that matters is Sentinel full against both |

- **Main experiment:** 3 policies by 20 seeds (test seeds 71 to 90) at the calibrated difficulty. Every run is 672 ticks. The event schedule comes from the seed alone, so all policies face the same events: per 7 sim days, 4 storm fronts, 3 sensor spoofs, 3 fraud bursts (two patterns each), 2 ledger tampers, 1 water diversion and one compromised counterparty, all at seeded random ticks.
- **Sensitivity:** 3 policies by 10 seeds (71 to 80) at 0.5 times and 2 times the worm base rate.
- **Statistics:** mean and 95% bootstrap interval (10,000 resamples) per KPI and policy; paired differences against baseline.
- **Gate:** Sentinel full beats baseline on at least 3 of 4 KPIs, with the paired interval excluding zero on at least 2. If it does not, fix the planner. Never change the baseline, the KPIs or the gate.
- **Reproducibility:** `make eval` regenerates everything under `artifacts/eval/` and `docs/EVAL.md` in under 90 minutes on a laptop. Nothing under `artifacts/eval/` is edited by hand, and every number on a slide is quoted from those files.
- **Honesty clause:** results are in simulation. The Impact panel and slide 2 say so in one line.

### 6.7 Final-scope data, tests and evaluation

**New injected fraud patterns.** Added to the table in 6.5. Each pattern is evaluated per pattern like the first six.

| Pattern | How it is injected | Main signal | Physical cross-check |
| --- | --- | --- | --- |
| Under-declared harvest | Declared sale 30% to 70% below delivered cargo; the rest sold off the ledger | Mass-balance residual | GPS field ticks and cargo |
| Fuel theft | Fuel purchases 50% to 150% above burn along the path | Fuel residual z-score | Path cost and fuel model |
| Collusion ring | 4 to 6 entities trade among themselves for 48 ticks with balanced flows | Community internal share and reciprocity | Little or no physical movement |

Ensemble weights: mass balance 0.90, ring 0.80. The noisy-or combination, the 0.60 flag threshold and the reason-code rule are unchanged. The false-positive target on clean traffic stays at 2% or lower.

**New required tests.**

- Both presets load, and a 96-tick run of each yields the same snapshot schema.
- R\_hi is at least R everywhere, and the share of held-out events above the bound in each bin is no more than 10% on test seeds 71 to 90.
- Water bands: coverage of the p10 to p90 band after conformal adjustment is between 78% and 82%.
- Profit value V equals a brute-force computation on 100 random small instances.
- The Pareto set contains no dominated plan, and 25 solves run in under 300 ms.
- Rescue assignment equals brute force on 100 random 3 by 4 instances with deadlines; unsaved harvesters are reported with the right shortfall.
- Thumper relocation: with a thumper active, events inside its radius land inside the decoy radius at the stated probability, over 10,000 draws, within a binomial tolerance.
- Escrow: a frozen payment never counts in revenue, and an honest delivery is released in the next tick.
- Role checks: a non-planner role gets 403 on control and inject.
- Black-box replay never reports a fact that is not in the tape.

**Evaluation additions.**

| Run | Policies | Seeds | Purpose |
| --- | --- | --- | --- |
| Main ablation, solari KPIs | baseline, sentinel\_no\_trust, sentinel\_full | 71 to 90 | Net profit, loss avoided, harvesters saved, fraud loss, shortage exposure |
| Robustness | sentinel\_full with rho 0.5 and rho 0, true worm rate x1.5 | 71 to 80 | Supports the claim that the plan holds when predictions are off |
| Thumper | sentinel\_full with and without thumpers | 71 to 90 | Keep the feature only if it helps |
| Rescue | sentinel\_full with and without rescue | 71 to 90 | Harvesters saved per 7 sim days |
| Kriging (Could) | scouting with the bandit against random | 71 to 90 | Deposits discovered in 3 sim days |

The gate in 6.6 is unchanged and still concerns the original four KPIs. The solari figures are derived from the same runs and are reported with their assumptions (P, M, gamma, fuel cost), which are listed on the Impact panel.

**Real-data honesty.** NASA POWER weather sets climate parameters only. The slides never say the worm model is trained on real data.

## 7. 3D experience and UI design system

The interface is a dark desert command console where colour carries meaning and the 3D world is always the hero. Restrained, precise, a little austere: no neon-cyberpunk, no gradients on panels, no decorative motion.

### Visual language

Each hue has exactly one meaning. Meaning is never carried by colour alone: every state also has a shape, an icon or a number.

| Token | Hex | Meaning |
| --- | --- | --- |
| `--bg` | `#0B0907` | App background, warm near-black |
| `--surface-1` | `#14100C` | Panels |
| `--surface-2` | `#1C1611` | Raised elements, hover |
| `--line` | `#2B221A` | Hairlines and borders |
| `--text` | `#EDE3D3` | Primary text, bone |
| `--text-dim` | `#A39684` | Secondary text |
| `--spice` | `#E8923A` | Spice, value, primary actions |
| `--water` | `#5BC0E8` | Water |
| `--trust` | `#3FD1A5` | Verified, trusted |
| `--warn` | `#F2C14E` | Degraded, caution |
| `--threat` | `#E5484D` | Threat, compromised, destroyed |

CI runs an automated contrast check: 4.5 to 1 for text and 3 to 1 for UI components against their surfaces.

**Typography.** Instrument Serif for large titles and hero numerals, IBM Plex Sans for UI text, IBM Plex Mono for telemetry, hashes and numbers (tabular figures). Self-host all fonts with `@fontsource` packages so the app works offline. Minimum text size 12 px; presentation mode scales the UI to 120%.

**Panels.** Surface-1 at 82% opacity with a 14 px backdrop blur, 1 px line border at 8% bone, radius 12, 16 px outer margin. No shadows.

### Screen layout at 1920 by 1080

| Region | Position and size | Content |
| --- | --- | --- |
| Top bar | Full width, 56 px | Wordmark; mission health ring (0 to 100); KPI chips (spice delivered, harvesters active, minimum water days, flagged transactions); sim clock; speed control; policy switch |
| Scene | Full screen behind the panels | The 3D world |
| Left top | 340 px wide, about 45% height | Threat Oracle: hotspot list with probability and ETA, storm ETA, calibration toggle |
| Left bottom | 340 px wide | Water Ledger: one row per outpost with a tank bar and a p10 to p90 whisker, shortage badge |
| Right | 360 px wide, full height | Integrity: ledger chain strip, flagged transactions with reason codes, trust leaderboard |
| Bottom | Centre, 120 px | Timeline scrubber with event markers and a forecast-versus-actual lane |
| Bottom right | Floating | Event dock with five inject buttons and cooldown rings |
| Overlay | On selection | Entity card with trust history sparkline and reason codes; Impact panel on `I` |

The policy switch flips between the three recorded runs of the same scenario at the same tick. Running the same moment under Baseline, Sentinel without trust and Sentinel full is the most convincing 10 seconds of the demo.

### 3D scene specification

- **Terrain:** upsample the 64 by 64 height grid bicubically to a 256 by 256 mesh. Extend `MeshStandardMaterial` with `onBeforeCompile`: sand colour by height and slope, procedural ripple normals aligned to wind, rock darker and rougher, spice veins as emissive amber where spice density exceeds 0.6, exponential fog and a low sun for long shadows.
- **Risk overlay:** the 64 by 64 risk texture sampled with smoothing, drawn as a soft heat layer with isolines at 0.3 and 0.6; cells above 0.6 pulse slowly.
- **Storms:** dust particles driven by the storm texture plus fog density modulated by it. Volumetric fog is a stretch item.
- **Worm events:** an expanding ring ripple that distorts the terrain normals, a dust burst, and a 200 ms camera shake of 0.3% amplitude (disabled under reduced motion).
- **Entities:** instanced meshes. Harvester: low-poly crawler. Carrier: small caravan dots. Outpost: domed cluster. Refinery: tower. Depot: tank. Sensor: pylon with a beacon.
- **Routes:** thick lines with an animated dash flow. Colour by owner: spice for harvesters, water for carriers.
- **Trust rings:** a ring decal at each entity’s base. Jade for 0.6 or more with a check shield icon, gold for 0.35 to 0.6 with a triangle, red below 0.35 with a crossed shield. Ring thickness scales with trust.
- **Sabotage visual:** a compromised node pulses red, a shockwave runs along its connections, and its routes dim as the planner abandons them.
- **Labels:** drei `Html` with distance-based decluttering, at most 12 visible.
- **Post-processing:** ACES tone mapping, bloom (threshold 0.85, intensity 0.6), vignette. Chromatic aberration only for 150 ms on critical alerts.

### Performance and quality tiers

| Tier | Pixel ratio cap | Bloom | Particles | Chosen when |
| --- | --- | --- | --- | --- |
| High | 2 | On | 4,000 | Median frame time under 12 ms over the first 120 frames |
| Medium | 1.5 | On | 1,500 | Median frame time 12 to 20 ms |
| Low | 1 | Off | 400 | Median frame time over 20 ms |

The store updates at snapshot rate (up to 8 Hz). Positions are interpolated between snapshots inside `useFrame`. Textures upload only when a new snapshot arrives. Budget: 150 draw calls or fewer. The key `Q` cycles tiers manually.

### Interaction

| Input | Action |
| --- | --- |
| Space | Play or pause |
| 1, 2, 3, 4 | Speed 1x, 2x, 4x, 8x |
| `[` and `]` | Step one tick back or forward while paused |
| R, G, B | Toggle risk, trust and water layers |
| P | Cycle policy at the same tick |
| D | Demo mode with camera paths |
| I | Impact panel |
| F | Fly the camera to the selected entity |
| Shift+S, W, F, X, T | Inject storm, worm surge, fraud burst, sensor spoof, ledger tamper |
| ? | Shortcut overlay |

Hover shows a tooltip; click selects and opens the entity card. Every inject gives visible feedback within 100 ms.

**Demo mode camera paths** are keyframe data in `CameraRig.tsx`: establishing orbit (20 s), risk reveal (low angle over the top hotspot), harvester chase cam, ledger-shock pull-back to the compromised node.

**Motion rules.** UI transitions 180 to 240 ms ease-out. Camera flights 1.2 to 1.8 s cubic ease-in-out. Number changes tween over 400 ms. Under `prefers-reduced-motion`, drop shake, bursts and tweens.

**Alerts and copy.** Three severities: info, warn, critical. Tone is terse and operational, for example “Worm risk 0.71 at D4, ETA 38 min” or “Ledger break at block 412, Vendor K7 quarantined”. No jokes in the UI.

**Charts in the UI.** Hand-built SVG sparklines and calibration plots with `d3-scale` and `d3-shape` only. No heavy chart library.

## 8. Demo script and judge experience

The live demo is a five-minute script in four acts, built so that no failure of GPU, network or backend can end it. Time limits for the final round are not published, so a two-minute cut is included.

### The scripted scenario

`config/scenario_demo.yaml` defines a 288-tick (3 sim day) scenario on world seed 2027. At speed 1x the engine runs 4 ticks per second, so it plays in 72 seconds without pauses; the presenter pauses at each act. The same events are scripted at fixed ticks for the recorded tapes and can be fired by hand in live mode.

| Tick | Scripted event | Purpose |
| --- | --- | --- |
| 120 | Storm front enters from the north-east | Act 2: forecast, reroute, water impact |
| 150 | Worm surge near the richest spice field | Act 2: risk map shifts, harvesters replan |
| 200 | Sensor spoof on the sensor beside that field, reporting calm | Act 3: the hidden worm |
| 230 | Fraud burst: phantom harvest and wash trading | Act 3: reason codes |
| 260 | Ledger tamper on block 255 | Act 3: chain break and quarantine |

The scenario is tuned so that under Baseline the spoofed sensor leads a harvester into the worm, and under Sentinel full the spoof is caught within 3 ticks. Tuning changes the scenario script only, never the policy code.

### Five-minute script

| Time | Act | On screen | Presenter action | Line |
| --- | --- | --- | --- | --- |
| 0:00 to 0:30 | Hook | Demo-mode orbit over the terrain, all trust rings jade | `D` | “On Arrakis three things kill you: the worm you cannot see, the water you cannot ration, and the partner you cannot trust. Sentinel handles all three in one loop.” |
| 0:30 to 1:30 | Predict and plan | Risk heatmap, hotspot list, harvester routes bending around risk, tank bars with p10 to p90 whiskers, shipment arrows | Play at 1x, click the top hotspot, click an outpost with a shortage badge | “This is a forecast, not a reaction. Risk is calibrated, and water is planned against the pessimistic forecast.” |
| 1:30 to 2:30 | Storm and worm surge | Risk shifts, routes replan, water forecast drops, shipments reroute | Play to tick 120 and 150 | “Nobody replanned. The optimiser did, within the same tick.” |
| 2:30 to 3:45 | Trust under attack | Sensor ring turns red, risk map heals, flagged transactions with reasons, ledger chain breaks and a vendor is quarantined, water re-sources from a trusted depot | Play to ticks 200, 230, 260 | “A spoofed sensor hid a worm. Sentinel caught it because the reading disagreed with its neighbours, dropped its trust, and the risk map rebuilt itself. Then fraud: a sale of 14 tonnes where telemetry shows 6.” |
| 3:45 to 4:30 | Proof | Same tick under three policies, then the Impact panel | `P` twice, then `I` | “Same moment, same events. Baseline loses a harvester. Over 20 seeds, here are the measured differences. It is simulation, and we say so.” |
| 4:30 to 5:00 | Close | Orbit pull-back | `D` | Real-world mapping and what comes next, then thanks |

The two-minute cut keeps the hook, the spoofed-sensor moment from act 3, and the policy flip.

### Failover ladder

Each step must be tested on the presentation machine before the event.

1. **Live mode:** local backend and local frontend, injects by hand.
2. **Tape mode:** frontend only, replays the recorded tapes with the same UI (`make tape-demo`). No backend, no network.
3. **Hosted tape mode:** the static public URL.
4. **Video:** the 90-second recording, stored on the laptop and on a phone.

**Pre-flight checklist** (run 30 minutes before):

- [ ] Laptop on power, high-performance plan, notifications off, display scaling at 100%
- [ ] Browser in full screen, quality tier chosen, presentation mode tested at 1280 by 720
- [ ] Backend up, one inject fired and verified, tapes present
- [ ] Fonts load with Wi-Fi off
- [ ] Video file opens from disk
- [ ] Slides open and exported as PDF as well

### First two minutes of an asynchronous review

If judges screen submissions before the final round, they see the README first. It must open with a 10-second hero clip, the one-line pitch, the live link, the video link, the deck link and the single command to run. Then the architecture image and the evidence table with the numbers from `docs/EVAL.md`.

### Question drill

The final round includes technical questions. Every member rehearses all of these.

| Question | Short answer |
| --- | --- |
| Is the data real? | Synthetic by design, allowed by the guidelines. Seeded and reproducible with known ground truth. Schemas match what real sensors and ledgers would provide. |
| You generated the data, so of course the models work. | Training, validation and test worlds are different seeds, the generator’s truth is hidden from model code by a test, models are compared to baselines, and results are labelled as simulation. |
| Why gradient boosting and not deep learning? | Tabular features, modest data, calibrated probabilities, fast inference, explainable importances. |
| How can trust be gamed? | Asymmetric update and hysteresis make it hard to launder quickly. Adaptive adversaries are future work. |
| Why A\* and not reinforcement learning? | Optimal, explainable, replans in milliseconds, testable against Dijkstra. RL is a documented extension. |
| Is the ledger a blockchain? | No. A hash chain gives tamper evidence for one writer. Consensus would be needed for multiple writers. |
| What if the forecast is wrong? | Probabilities are calibrated and the planner minimises expected loss. Forecast versus actual is shown. Low-trust inputs are down-weighted. |
| What do false positives cost? | Flags go to a review queue; quarantine is reversible through hysteresis. We report the clean-traffic false positive rate. |
| How does it scale? | Tile the map, plan per region, batch inference, incremental replanning. Current budget: 64 by 64 at 4 ticks per second. |
| Where does this apply in real life? | Water utilities, remote mining logistics, humanitarian supply chains. |
| What did you build and what did you use? | Libraries are listed in `docs/DEPENDENCIES.md`. The simulation, models, planners, ledger and UI are ours, built during the hackathon, with AI coding assistants disclosed in the README. |
| What next? | Real sensor feeds, D\* Lite, multi-agent planning, adversarial robustness. |

### Rehearsal plan

- Three full timed run-throughs on the presentation machine, one recorded.
- Two question drills where each member answers about a module they did not write.
- One failure drill: unplug Wi-Fi, kill the backend, switch down the ladder without stopping.

## 9. Build plan

Seven phases and seven gates take us from an empty repository today (Wednesday 23 December 2026) to a frozen build on 6 January 2027, with a submittable build at Gate 4 on 31 December. The event window closes on 11 January 2027.

The dates assume the Round 2 deadline falls after 31 December. If it is earlier, tell me the date and I will re-cut: Gate 4 moves forward and Should-haves drop first. Nothing in Must depends on Should.

*Chart: Seven phases end in gates; Candidate 1 is submittable on Dec 31 (build timeline · 7 phases, 7 gates, 1 buffer)*

Phases overlap on purpose: P1, P2 and P3 run in parallel, and P4 starts on a fixture tape before the real tapes exist.

### Phases and gates

| Phase | Dates | Output | Gate and acceptance |
| --- | --- | --- | --- |
| P0 Foundation | Dec 23 to 24 | Empty-repo start, tooling, CI, `AGENTS.md`, `config/params.yaml`, hello-world full stack | **G0, Dec 24:** `make dev` shows a blank 3D scene driven by a live WebSocket tick; CI is green |
| P1 World and engine | Dec 24 to 27 | Terrain, roster, hidden worm process, tick loop, three policies, A\*, Hungarian, water LP, trust store, ledger; a stub risk function behind the final interface | **G1, Dec 27:** `make sim` runs 7 sim days for all three policies headless; `tape_hash` identical across two runs; at least 40 ticks per second; planner tests pass |
| P2 Models and integrity | Dec 25 to 29 | Data generators, risk model, storm nowcast, water model, fraud generators and detectors, sensor check, metric files | **G2, Dec 29:** `make train` and `make eval-models` write `artifacts/eval/*.json`; every metric reported against its target; the engine uses the real models through the same interface |
| P3 API, tapes and contract | Dec 25 to 29 | Pydantic schemas and a fixture tape first (Dec 25, unblocks the client), then FastAPI, WebSocket, type generation, tape recorder for all three policies | **G3, Dec 29:** generated types committed and drift check passes; a WebSocket script receives snapshots; three tapes recorded and replay deterministically |
| P4 3D client | Dec 26 to 31 | Scene, panels, timeline, event dock, live and tape sources | **G4, Dec 31, Submission Candidate 1:** every Must-have visible; 60 fps on the weakest team laptop; tagged `v0.1-candidate`; deck draft and README exist |
| P5 Integration and evidence | Dec 30 to Jan 2 | Scripted demo scenario, live injects, policy flip, Impact panel, `make eval` run, deck v2, demo video draft | **G5, Jan 2, logic freeze:** final `make eval` complete from a clean commit; EVAL.md generated; from now on only UI, docs and fixes that leave `tape_hash` unchanged |
| P6 Polish and rehearsal | Jan 2 to 6 | Should-haves, performance, visual polish, final deck, video, three rehearsals, question drills | **G6, Jan 6, final freeze:** tagged `v1.0`; pre-flight checklist passes on the presentation machine; failover ladder tested |

Jan 6 to 11 is buffer for resubmission, a hosted build, and fixes. Stretch items are attempted only after G6, and only if the whole pre-flight checklist already passes.

### Workstreams

| Workstream | Owns | Busiest in |
| --- | --- | --- |
| A Core and sim | World, engine, planners, trust, ledger, API, tape, CI | P1, P3 |
| B ML and integrity | Data generators, risk, water and fraud models, evaluation, EVAL.md | P2, P5 |
| C 3D and UI | Scene, shaders, panels, design system, performance | P4, P6 |
| D Product and story | Scenario script, deck, README, demo script, video, rehearsals, QA | P5, P6 |

**With three people:** A also takes the API; B takes the integrity ledger and sensor check; C and D split the story work. **With two:** one person takes A and B (backend), the other takes C and D (frontend and story). **Solo:** keep M1 to M12 but cut to four fraud patterns (drop ghost vendor and structuring), two policies (baseline and full) and 10 seeds, and skip every Should and Stretch item.

### Working agreements

- **Fresh start.** The repository starts empty. No code is copied from earlier projects, templates or other hackathons, including your own, because pre-built solutions are not accepted. Libraries are fine.
- **Git.** Trunk-based with short branches named `phase/<n>-<topic>`, squash merges, Conventional Commits, protected `main` that requires green CI. Tag every gate as `g0` to `g6`. Commit often so the history shows the work happening during the event.
- **Review.** Every pull request is reviewed by CodeRabbit and by one teammate who did not write it.
- **Definition of done for a task.** Tests pass, types regenerated, lint and type checks clean, docs updated, a screenshot attached for any UI change, no TODO without a linked issue.
- **Daily rhythm.** A 15-minute sync at a fixed time, `main` green at the end of every day, and a tape-mode build deployable at any moment.
- **Logic freeze rule.** After G5 a test pins the demo tape hash. A change that alters it requires re-running `make eval` before merge.

### 9.1 Final-scope additions by phase

The dates and gates above stay. The table adds the final-scope work to each phase and the extra acceptance checks for its gate. Must items (N1 to N7) are placed so Candidate 1 on Dec 31 contains all of them.

| Phase | Added work | Added gate checks |
| --- | --- | --- |
| P0 Foundation (Dec 23 to 24) | Preset loader and the two preset files as stubs (N1), params for rho, gamma, thumper, rescue, roles | `make check` loads both presets |
| P1 World and engine (Dec 24 to 27) | Profit objective and solari KPIs (N3), role-less action log table, thumper mechanism in the hidden process (hook only), rescuer roster kind, imputed-sensor handling, `make calibrate` | Profit brute-force test passes; hidden-process AST test still passes |
| P2 Models and integrity (Dec 25 to 29) | Risk upper bound and water conformal bands (N2), mass-balance and fuel detectors (N4), ring detector (N5), three new fraud generators, sensor healing and placement (N12), per-pattern metrics | Bin coverage and water coverage tests pass; every pattern reported against its target |
| P3 API and tapes (Dec 25 to 29) | Snapshot and endpoint additions (5.1), role middleware and action log (N15), replay summary (N6), `make record-tapes` | Contract drift check includes new fields; role 403 test passes; replay test passes |
| P4 3D client (Dec 26 to 31) | Impact panel in solari (N7), replay panel (N6), role switch, risk upper-bound toggle, thumper layer and rescue panel as stubs | Candidate 1 contains N1 to N7; all Must items visible |
| P5 Integration and evidence (Dec 30 to Jan 2) | Thumper placement (N8), Pareto picker (N9), rescue dispatch (N11), tamper-it-yourself and escrow (N10, N13), water-per-kg (N14), mining preset (N16), final scenario update, robustness, thumper and rescue evaluation runs | Final `make eval` includes the additions; features that fail their evaluation are removed from the demo |
| P6 Polish and rehearsal (Jan 2 to 6) | Remaining Should items, then Could items only if G6 criteria already pass, deck and video updates | Pre-flight and failover ladder include the new panels |

**Scope checkpoints.**

- **Dec 27 (G1):** if the engine is not stable, cut N16 and N15 now and note it in `docs/BLOCKERS.md`.
- **Dec 29 (G2/G3):** if any Must model misses its target by a wide margin or is behind by more than a day, freeze the Should list, drop N8, N11, N12 and N13, and finish the Must items.
- **Dec 31 (G4):** Candidate 1 is submitted if the Round 2 deadline requires it, whatever else is unfinished.
- **Jan 2 (G5):** any feature that its own evaluation run does not support is removed from the demo and the deck, and its result stays in `EVAL_NOTES.md`.

**Capacity.** The final scope adds roughly one fifth to the original load. With fewer than three people, treat all N8 to N16 as Could, and keep N1 to N7.

## 10. Antigravity agent prompts and plugin pairing

Export this document as `docs/PLAN.md`, save the master rules below as `AGENTS.md` at the repo root, then run one prompt per phase with the plugin shown. The prompts point at plan sections instead of repeating them, so the plan stays the single source of truth.

### What each plugin is for

- **GSD:** turns a phase prompt into atomic tasks with verification steps, executes them and tracks state. Use it where a phase mixes many files and decisions.
- **Ralph Loop:** repeats one prompt until a machine-checkable completion condition holds. Use it only where “done” is a command that exits 0, always with an iteration cap, and commit at every green step.
- **CodeRabbit:** reviews the phase pull request. Fix every high and critical comment, then re-run until clean.

| Phase | Run with | Then | Loop settings and stop condition |
| --- | --- | --- | --- |
| P0 Foundation | GSD | CodeRabbit | G0 command passes |
| P1 World and engine | Ralph Loop | CodeRabbit | Cap 30 iterations. Completion promise `P1_DONE`, printed only when `make check` and the two-run `make sim` hash match both pass |
| P2 Models and integrity | GSD to plan, Ralph Loop per model | CodeRabbit | Cap 25 per model. Completion promise `P2_DONE`, printed only when tests pass, eval JSON exists, and every target is met or explained in `docs/EVAL_NOTES.md` |
| P3 API, tapes, contract | GSD | CodeRabbit | Contract tests pass |
| P4 3D client | GSD with screenshot checks | CodeRabbit | Do not use Ralph Loop: visual quality is subjective. Use it only for the frame-budget task |
| P5 Integration and evidence | GSD | CodeRabbit | Ralph Loop only for stabilising the end-to-end test, cap 15 |
| P6 Polish | GSD | CodeRabbit | Ralph Loop only for regression-suite stability, cap 15 |

P1, P2 and P3 overlap. Run them as parallel agents on separate branches. Merge P1 first, then P3, then P2. P2 tasks 1 and 4 can start before P1 finishes because they depend only on the interfaces in section 5.

### Master rules: `AGENTS.md`

```text
# AGENTS.md - Arrakis Sentinel

Mission: build the Dunesday Track 2 submission specified in docs/PLAN.md.
PLAN.md is the specification. If code and PLAN.md disagree, write the
conflict to docs/BLOCKERS.md, take the simplest option consistent with PLAN.md,
and continue.

Rules
1. Read the PLAN.md sections named in the task before writing code.
2. Python 3.11, type hints everywhere, pydantic v2 for every API and tape model,
   ruff and mypy clean. TypeScript strict, no `any`.
3. Determinism: every random draw uses a numpy Generator spawned from
   SeedSequence(seed). No global RNG, no time-based seeds, no wall clock in the engine.
4. Contract: pydantic models in backend/sentinel/api/schemas.py are the only data
   definitions. Never hand-edit frontend/src/api/types.gen.ts; run `make types`.
5. All parameters live in config/params.yaml. No magic numbers in code except
   mathematical constants.
6. ml/ and planning/ never import world/hidden_process.py (a test enforces it).
7. Never fabricate numbers. Metrics, KPIs and hashes come from running code.
   Never hand-edit anything under backend/artifacts/eval.
8. Never change the baseline policy, the KPI definitions or the evaluation gate
   to improve results. Fix the planner or the model instead.
9. Dependencies: only those in PLAN.md section 5. Anything else needs a reasoned
   line in docs/DEPENDENCIES.md.
10. Original code only. Do not copy code from other projects.
11. Run `make check` (lint, types, tests) before declaring a task done and report
    its result in your final message.
12. Small commits, Conventional Commits, one concern per commit.
13. Performance budgets in PLAN.md section 5 are requirements. Add a test or
    benchmark for each.
14. UI follows the tokens and layout in PLAN.md section 7 exactly. Semantic colours
    never change meaning. No new fonts. No CDN calls at runtime.
15. If a requirement is ambiguous, record the question in docs/BLOCKERS.md and
    proceed with the most conservative reading.
```

**Makefile targets** (created in P0): `dev`, `check`, `types`, `sim`, `train`, `eval-models`, `eval`, `tape-demo`, `clean`.

### Phase 0 prompt: Foundation

Run with GSD. Open a pull request and run CodeRabbit.

```text
PHASE 0 - Foundation
Read: AGENTS.md; docs/PLAN.md sections 5 and 9.

Create the monorepo exactly as in PLAN.md section 5 "Repository layout"
(empty modules with docstrings are fine).
1. backend/pyproject.toml: Python 3.11, runtime deps from section 5, dev deps
   pytest, ruff, mypy. frontend: Vite, React, TypeScript strict, Tailwind and the
   section 5 libraries; fonts via @fontsource (IBM Plex Sans, IBM Plex Mono,
   Instrument Serif).
2. config/params.yaml containing every default from PLAN.md section 4
   "Default parameters"; sentinel/config.py loads it into a frozen pydantic model.
3. Makefile targets: dev, check, types, sim, train, eval-models, eval, tape-demo,
   clean. Targets not yet implemented print "not implemented in phase 0", exit 0.
4. FastAPI app: GET /api/state returns a placeholder Snapshot; WS /ws pushes a
   tick counter at 4 Hz.
5. Frontend: full-screen React Three Fiber canvas with a flat plane, a top bar
   showing the tick received over the WebSocket, and styles/tokens.css containing
   every colour token from PLAN.md section 7.
6. GitHub Actions: backend (ruff, mypy, pytest), frontend (tsc, eslint, build),
   and a types-drift check.

Done when: `make dev` starts both servers and the browser shows the tick counter
increasing; `make check` passes; the workflow files are valid.
Do not: implement simulation logic, ML or UI panels.
```

### Phase 1 prompt: World and simulation engine

Run with Ralph Loop: cap 30 iterations, completion promise `P1_DONE`. Then CodeRabbit.

```text
PHASE 1 - World and simulation engine (headless)
Read: AGENTS.md; PLAN.md sections 3, 4, 5, 6.1, 6.3 (physics), 6.4, 6.5 (ledger
and sensor consistency), 6.6.

Build, each with unit tests:
1. world/terrain.py, world/entities.py: build_world(seed) per section 6.1
   (layers, roster, placement constraints).
2. world/hidden_process.py and scripts/calibrate_base_rate.py per section 6.1.
3. sim/engine.py: Engine with step(), inject(), snapshot(), following the tick
   order in section 4. Environment, sensors, seismic field, storms, worm events,
   tanks, harvesters, carriers, clean transactions (no fraud in this phase).
4. planning/astar.py, costs.py (formula in section 4), harvest.py (Hungarian),
   water_lp.py (scipy linprog, HiGHS).
5. trust/trust.py (update rule, quarantine and release hysteresis),
   trust/ledger.py (hash chain, replica, verify, tamper), trust/sensor_check.py.
6. sim/policies.py: baseline, sentinel_no_trust, sentinel_full exactly as the
   table in section 4.
7. A stub risk function with the FINAL interface predict_risk(features) -> ndarray
   (64, 64): risk = clip(smoothed seismic z / 4, 0, 1). Phase 2 replaces it.
8. `make sim SEED=<n>` runs 672 ticks for all three policies, prints the four KPIs
   and the tape_hash for each.

Required tests: A* cost equals Dijkstra on 200 random grids; Hungarian equals brute
force on 200 random 6x6 instances; the LP respects supply, capacity and quarantine
exclusion; tampering with block i makes verify return first_bad == i; two runs
with the same seed give the same tape_hash; engine speed benchmark >= 40 ticks/s;
ml/ and planning/ do not import world/hidden_process (AST test).

Done when: `make check` passes and `make sim SEED=2027` prints KPIs for three
policies with identical tape_hash on two consecutive invocations. Then print P1_DONE.
Do not: train models or build the API or UI.
```

### Phase 2 prompt: Models and integrity engine

Run GSD to plan, then Ralph Loop per model: cap 25, completion promise `P2_DONE`. Then CodeRabbit.

```text
PHASE 2 - Models and integrity engine
Read: AGENTS.md; PLAN.md sections 6.1 to 6.6.
Tasks 1 and 4 may start before phase 1 finishes (interfaces only). Tasks 2, 3, 5
and 6 need the engine from phase 1.

1. ml/features.py: the 14 risk features (section 6.2), vectorised in numpy, with
   trust-weighted sensor interpolation.
2. ml/train.py: simulate training worlds (seeds 1-60) in collection mode (baseline
   plus a random-exploration policy so traffic patterns vary), build the dataset
   per section 6.2, train HistGradientBoostingClassifier with isotonic
   calibration, save to backend/artifacts/models.
3. ml/storm.py nowcast; ml/water_model.py with the three quantile regressors.
4. ml/fraud/generators.py (six patterns), features.py, detectors.py, ensemble.py
   (noisy-or, reason codes) per section 6.5.
5. ml/evaluate.py computing every metric in sections 6.2, 6.3 and 6.5 on test
   seeds 71-80 against the stated baselines. Write artifacts/eval/risk.json,
   water.json, fraud.json including calibration curves and feature importance.
6. Replace the stub risk function with the trained model behind the same interface.

Done when: `make train && make eval-models` finish in under 30 minutes and every
target in section 6 is either met or has an entry in docs/EVAL_NOTES.md stating
the actual value, what was tried and why the gap remains. Never lower a target.
Then print P2_DONE.
Do not: use hidden-process internals as features; use seed 2027 for training or
tuning; hand-edit any file in artifacts/eval.
```

### Phase 3 prompt: API, tapes and contract

Run with GSD. Then CodeRabbit.

```text
PHASE 3 - API, tapes and contract
Read: AGENTS.md; PLAN.md sections 5 and 8.

Do task 2 first and commit it: it unblocks the frontend.
1. api/schemas.py: Snapshot and every nested model from section 5 "Snapshot
   contents", plus WorldStatic and Tape.
2. scripts/make_fixture_tape.py writes frontend/public/tapes/fixture.json.gz:
   120 frames, seed 1, 8 outposts, 10 harvesters moving along straight lines, a
   moving risk blob, a storm blob, a few flagged transactions, a ledger head, all
   fields populated with plausible values.
3. api/main.py and ws.py: every endpoint in section 5; inject parameters
   validated by pydantic; switching policy resets to tick 0 with the same seed
   and event script.
4. `make types` generates frontend/src/api/types.gen.ts with openapi-typescript;
   CI fails on drift.
5. sim/tape.py and scripts/record_tape.py: record config/scenario_demo.yaml for
   all three policies to backend/artifacts/tapes/<policy>.json.gz and copy them
   to frontend/public/tapes.
6. Contract tests: schema round trip; a WebSocket client receives 20 snapshots;
   tape replay reproduces its tape_hash.

Done when: `make check` and `make types` pass with no drift; the fixture tape
validates against the schema; three tapes are recorded and replay deterministically.
Do not: change engine behaviour.
```

### Phase 4 prompt: 3D client

Run with GSD. Do not use Ralph Loop for the visual work. Then CodeRabbit.

```text
PHASE 4 - 3D client
Read: AGENTS.md; PLAN.md sections 3 (M1, M3 to M11), 5 and 7 in full.
Develop against fixture.json.gz until the real tapes exist.

Build in this order and commit after each step:
1. app/source.ts with LiveSource and TapeSource behind one interface; zustand
   store; decode.ts for base64 grids; gzip tape loader via DecompressionStream.
2. scene/Terrain.tsx with the material specification in section 7.
3. Entities.tsx (instanced), Routes.tsx, trust rings, labels with declutter.
4. RiskOverlay.tsx, Weather.tsx, Effects.tsx (worm ripple, sabotage shockwave),
   post-processing, quality tiers with automatic selection.
5. UI panels per the layout table in section 7 using the tokens; Timeline with a
   scrubber over the tape; EventDock (live injects; disabled with a tooltip in tape
   mode); EntityCard; shortcuts; policy flip; presentation mode.
6. ImpactPanel reading /api/eval, falling back to bundled artifacts/eval JSON.

Rules: no React re-render per frame; interpolate inside useFrame; 150 draw calls
or fewer; run the app, capture screenshots at 1920x1080 and 1280x720, fix every
layout problem you see before finishing, and attach the screenshots.

Done when: every Must-have in section 3 is visible on the fixture and on a real
tape; `make check` passes; frame time under 16.7 ms median on the High tier and
under 33 ms on the Low tier on the test machine.
```

### Phase 5 prompt: Integration and evidence

Run with GSD. Use Ralph Loop (cap 15) only to stabilise the end-to-end test. Then CodeRabbit.

```text
PHASE 5 - Integration and evidence
Read: AGENTS.md; PLAN.md sections 6.6, 8 and 11.

1. config/scenario_demo.yaml: world seed 2027, 288 ticks, events exactly as the
   table in section 8. The phantom-harvest sale claims 14.0 t against 6.1 t
   recorded; set that in the scenario, not in the detector.
2. Verify the narrative: under baseline the harvester near the spoofed sensor is
   destroyed; under sentinel_full the spoof is flagged within 3 ticks. If not,
   adjust scenario script parameters only and log the change in
   docs/EVAL_NOTES.md. Never touch policy code to force this.
3. Live event dock end to end; policy flip using the three tapes at the same tick.
4. scripts/run_ablation.py: 3 policies x seeds 71-90 at the calibrated difficulty,
   plus 10 seeds at 0.5x and 2x; bootstrap 95% intervals (10,000 resamples);
   write artifacts/eval/ablation.json; generate docs/EVAL.md with tables and a
   plain-language summary; report the section 6.6 gate as pass or fail. Never
   alter the gate, the KPIs or the baseline.
5. ImpactPanel bound to ablation.json (bars with intervals) and the risk, water
   and fraud metric files.
6. Playwright end-to-end test: load tape mode, play, flip policy, open Impact,
   take a screenshot.
7. A test that pins the demo tape hash after the logic freeze.

Done when: `make eval` completes from a clean checkout; docs/EVAL.md exists; the
end-to-end test passes; the demo scenario plays as scripted.
```

### Phase 6 prompt: Polish and hardening

Run with GSD. Use Ralph Loop (cap 15) only to stabilise the regression suite. Then CodeRabbit.

```text
PHASE 6 - Polish and hardening
Read: AGENTS.md; PLAN.md sections 3, 7, 8 and 11.
Logic is frozen: no change may alter the pinned demo tape hash.

1. Implement the Should-haves S1 to S8 from section 3.
2. Performance pass on the weakest team laptop: meet the budgets in section 5 and
   7; lazy-load the Impact panel; trim the bundle.
3. Accessibility pass: automated contrast check in CI, keyboard reachability,
   aria labels, reduced-motion behaviour, shape plus colour for every state.
4. Docs: README (hero clip, pitch line, run command, architecture image, evidence
   table quoted from docs/EVAL.md), docs/ARCHITECTURE.md, docs/DEMO_SCRIPT.md
   from section 8, docs/DEPENDENCIES.md complete.
5. Static tape-only build for hosting; `make tape-demo` for local use.
6. Resolve every outstanding high or critical CodeRabbit comment.

Done when: the pre-flight checklist in section 8 passes on the presentation
machine and the repository is tagged v1.0.
```

### 10.1 Final-scope prompts and rules

Add these four rules to `AGENTS.md` and these targets to the Makefile, then give each phase prompt below as an addendum to the prompt above. The addenda reference section 4.1, 5.1 and 6.7 instead of repeating them.

```text
16. Domain names come from config/presets/*.yaml. Do not hard-code Arrakis names
    or the word harvester in engine or planner logic; use the entity kind keys.
17. Modelling assumptions (price, machine value, gamma, thumper effect, recycling
    index) live in params.yaml and are shown in the UI. Never present them as
    measured facts.
18. A feature whose evaluation run (PLAN.md 6.7) does not support it is removed
    from the demo path and recorded in docs/EVAL_NOTES.md. Never tune the
    evaluation to rescue a feature.
19. Role checks and the ledger edit endpoint are demonstration features. Keep
    them labelled as such in code comments, the README and the UI.
```

**Added Makefile targets:** `calibrate`, `eval-quick` (3 policies by 3 seeds, 10 minutes), `record-tapes`, `fetch-power`, `presets-check`. `make eval` depends on `make train` and on the committed `data/power_thar.csv`.

| Phase | Run with | Addendum |
| --- | --- | --- |
| P0 | GSD | Build the preset loader and the two preset stubs. Add all new parameters from 4.1 to `params.yaml`. `make presets-check` loads both presets. Do not implement any new feature logic. |
| P1 | Ralph Loop, cap 30 | Add the profit objective (4.1 C) and solari KPIs to the engine and `make sim`. Add the thumper hook to the hidden process (4.1 D), the rescuer roster kind, imputed-sensor handling and the action log table. Required tests: profit value against brute force, thumper relocation statistics, preset schema equality. |
| P2 | GSD to plan, Ralph Loop per model | Implement R\_hi and the water conformal bands (4.1 B), mass-balance and fuel detectors (4.1 G), the ring detector (4.1 H), the three new fraud generators (6.7), sensor healing and placement (4.1 I). Per-pattern metrics go to `artifacts/eval/fraud.json`. Report targets and misses; never edit a target. |
| P3 | GSD | Add the snapshot and endpoint additions (5.1), the role middleware and action log (4.1 L), the replay summary (4.1 Q) and `make record-tapes`. The ledger edit endpoint works on the live chain only and is enabled by a judge-mode flag. |
| P4 | GSD with screenshots | Build the Impact panel in solari, the replay panel, the role switch and the risk upper-bound toggle. Add stubs for the thumper layer, rescue panel, Pareto panel and ledger editor that render nothing until their data exists. |
| P5 | GSD, Ralph Loop for the end-to-end test only | Implement thumper placement (4.1 D), the Pareto picker (4.1 E), rescue dispatch (4.1 F), escrow and the ledger editor (4.1 J), water-per-kg (4.1 K) and the mining preset (4.1 A). Run the evaluation additions in 6.7. Remove any feature its run does not support. Re-record tapes after the scenario update. |
| P6 | GSD | Only after G6 criteria pass, start the Could items in order: what-if forks, language console with the typed fallback, kriging and bandit, sound. Each needs its own test and a demo-path switch that defaults to off. |

**P5 addendum prompt.**

```text
PHASE 5 ADDENDUM - Final-scope features
Read: AGENTS.md; PLAN.md sections 4.1 D, E, F, J, K, A and 6.7.

1. planning/thumper.py: greedy placement per 4.1 D; engine action and
   POST /api/thumper; deployment cost and 12-tick lifetime.
2. planning/pareto.py: 5x5 weight sweep, non-dominated filter, selection endpoint.
3. planning/rescue.py: Hungarian with deadlines per 4.1 F; unsaved list with
   shortfall; harvesters_saved KPI.
4. trust/escrow.py and the ledger edit endpoint (judge mode): freeze and release
   rules per 4.1 J; edit touches the live chain only.
5. water_per_kg and recycling index KPIs.
6. config/presets/mining.yaml: entity aliases, hazard label, thresholds, objective
   weights; presets-check passes for both.
7. Run the evaluation additions in PLAN.md 6.7 and write results to
   backend/artifacts/eval. For each of thumper and rescue: if the paired difference
   does not favour the feature, set its demo switch to off and add the result to
   docs/EVAL_NOTES.md.
8. Re-record the three tapes from the final scenario and print their tape_hash.

Done when: make check passes; make eval-quick runs; presets-check passes; the
new endpoints have tests; the three tapes replay deterministically.
Do not: change baseline, KPI definitions or the evaluation gate.
```

## 11. Submission pack

Submit four things a judge can open in two minutes: the repository, the six-slide deck, a live link and a 90-second video. Every number in them comes from a file the repository can regenerate.

### Deck: six slides in the prescribed order

The guidelines require 5 to 6 slides excluding the title and thank-you slides, in this order. We use all six.

| Slide | Official heading | Content | Visual |
| --- | --- | --- | --- |
| Title | (not counted) | Arrakis Sentinel, one-line pitch, Track 2 Arrakis Pulse, team | Hero screenshot of the 3D scene |
| 1 | Problem Statement | Three failures kill an Arrakis operation and are managed in separate tools: the threat you cannot see, the water you cannot ration, the partner you cannot trust. A plan that is safe can still be defrauded. | Three-part split with one icon each |
| 2 | Proposed Solution and Key Features | Four pillars joined by one trust loop. Feature highlights. An evidence strip with three or four numbers quoted from `docs/EVAL.md`, plus the line “results in simulation”. | Screenshot with callouts, evidence strip |
| 3 | Technical Architecture and Technology Stack | The architecture diagram, the one-line cost formula, the model and optimiser list, the stack. | Architecture diagram from section 5 |
| 4 | Challenges Faced During Development | Only the challenges actually faced, with how each was solved. Candidates to expect: evaluating on synthetic data without circularity, calibrating rare-event probabilities, holding 60 fps in 3D, keeping a Python and TypeScript contract in sync, detecting fraud without labels. Replace this list with the real ones after the build. | Short list, one result per item |
| 5 | Future Scope and Scalability | Real sensor and ledger adapters, D\* Lite, multi-agent planning, adversarial robustness, regional tiling, anchoring the ledger to an external timestamp. | Roadmap strip |
| 6 | Business Model and Adoption Strategy | Customers: water utilities in arid regions, remote mining logistics, humanitarian supply chains. Offer: decision-support digital twin licensed per site. Adoption: pilot with one operator on their own feeds through adapters, data stays on site. Value metrics: shortage hours avoided, losses avoided. Presented as hypotheses; no invented market sizes. | Pilot path diagram |
| Thank you | (not counted) | Repo link, live link, QR code, contacts |  |

### Repository checklist

- [ ] Public repository started fresh; history spans the event window
- [ ] README top: 10-second hero clip, one-line pitch, links to live demo, video and deck, one command to run
- [ ] `make dev`, `make tape-demo` and `make eval` work from a clean clone
- [ ] `docs/EVAL.md` generated by code and matches every deck number
- [ ] `docs/ARCHITECTURE.md`, `docs/DEPENDENCIES.md`, `docs/DEMO_SCRIPT.md` complete
- [ ] Licence file chosen; third-party notices; fonts under their open licences
- [ ] AI-assistance disclosure in the README: design and architecture by the team, code written with AI coding assistants, every member able to explain every module
- [ ] Data statement: all data is synthetic and generated in the repo
- [ ] `.env.example` only, secrets scan clean
- [ ] Tags `g0` to `g6` and `v1.0`

### Rules compliance checklist

- [ ] One track only, and the project addresses the track’s core challenges (all four examples)
- [ ] Built during the hackathon: no pre-built or copied code; history shows the work
- [ ] Original work: libraries listed, fonts open-licensed, no film stills, music or logos; theme names come from the brief and everything else is ours
- [ ] One submission for the team
- [ ] Working or partially working prototype, source repository, and a demonstration of core functionality
- [ ] Deck: 5 to 6 slides excluding title and thank-you, in the prescribed order
- [ ] Eligibility confirmed for every member, including graduating batch and the team-composition rule (section 13)

### 90-second video storyboard

Record at 1080p, 60 fps, with captions on and no dependence on audio.

| Seconds | Shot | Caption |
| --- | --- | --- |
| 0 to 10 | Demo-mode orbit, pitch line | The worm you cannot see, the water you cannot ration, the partner you cannot trust |
| 10 to 35 | Hotspot click, route bending, water bars with bands, shipments | Forecast, not reaction |
| 35 to 65 | Sensor spoof, ring turns red, map heals, flagged sale with reasons, ledger break, quarantine | A caught lie changes the plan |
| 65 to 85 | Policy flip, then Impact panel | Same moment, three policies, measured over 20 seeds |
| 85 to 90 | Title card with links | Arrakis Sentinel |

### Deck and repository updates for the final scope

The six slides stay in the prescribed order. These are the added talking points.

| Slide | Addition |
| --- | --- |
| 2 Proposed solution and key features | Five pillars and one trust loop; the platform idea (core, modules, config presets); the solari Impact table with loss avoided |
| 3 Technical architecture and stack | The architecture image plus the config layer and the new detectors; the stack table from section 5.1 |
| 4 Challenges | Calibration of binary risk (bin-based upper bound instead of plain conformal), keeping ground truth hidden from models, and removing features their own evaluation did not support |
| 5 Future scope and scalability | Offline-first field units with CRDTs, real sensor feeds, multi-site tenancy, integrations with ERP systems, adversarial robustness |
| 6 Business model | Platform with a core and modules, per-site subscription, premium audit tier, integration fees, pilot first; the worked mining example; state that prices are unresearched |

**Repository checklist additions.**

- [ ] Both presets load, with `make presets-check` in CI
- [ ] `docs/EVAL.md` lists every assumption behind the solari figures
- [ ] `data/README.md` states the NASA POWER source and licence
- [ ] README labels the role views and ledger edit as demonstration features
- [ ] Features removed after evaluation are recorded in `docs/EVAL_NOTES.md`

## 12. Risks, fallbacks and cut list

The biggest risks are scope, code the team cannot explain, and a demo that fails on the day. Each has a named trigger and a pre-agreed fallback, so decisions are made in advance, not under pressure.

| Risk | Likelihood | Impact | Mitigation | Trigger and fallback |
| --- | --- | --- | --- | --- |
| Scope exceeds the time | High | High | Must, Should and Stretch tiers; gates with commands; cut order below | A gate slips more than 1 day: cut the next item on the list |
| Round 2 deadline earlier than planned | Medium | High | Confirm the date today; Gate 4 is already submittable | Deadline before Dec 31: freeze at G3 plus a minimal client and ship |
| Eligibility or team-composition problem | Low | Critical | Check every member against the stated rules and ask the organisers in writing | Any doubt: resolve before further build work |
| Models weak, or evaluation looks circular | Medium | High | Hidden generator truth, held-out seeds, baselines, targets reported not edited | Gap remains: say so in `EVAL_NOTES.md` and on the slide |
| Sentinel does not beat the baseline | Medium | High | Iterate the planner; review scenario difficulty with the 0.5x and 2x runs | Still marginal: report honestly and lead with the KPIs where the trust layer helps |
| 3D too slow on the judges’ machine | Medium | High | Quality tiers, instancing, tape mode, test on the weakest laptop | Median frame time over 33 ms on Low: bloom and particles off by default |
| Demo failure on the day | Medium | Critical | Failover ladder, pre-flight checklist, recorded video | Any failure: drop one rung without comment and continue |
| Contract drift between Python and TypeScript | Medium | Medium | Generated types, CI drift check | Drift detected: fix the schema first, then both sides |
| Agent-written code is wrong or unexplainable | High | High | Tests as the specification, CodeRabbit, a second reviewer, the question drill | A member cannot explain a module: they review and annotate it before the next gate |
| Agent loops burn time on subjective work | Medium | Medium | Ralph Loop only on machine-checkable tasks, iteration caps | Cap reached: stop, read the log, narrow the prompt |
| Merge conflicts across parallel agents | Medium | Medium | One branch per workstream, contract first, fixed merge order, small pull requests | Conflict over 1 hour: the contract owner decides |
| Judges discount synthetic data | Medium | Medium | State it up front; show known ground truth, held-out seeds and the adapter path to real feeds | Question raised: use the drill answer |
| Theme or asset ownership concerns | Low | Medium | Procedural visuals, original copy, no film material | Asset in doubt: remove it |

### Cut order

When time runs short, cut from the top. Never cut anything in the second list.

1. Stretch items X1 to X5
2. S1 demo-mode camera paths (use manual camera)
3. S2 entity explain cards (keep the tooltip)
4. S4 forecast versus actual overlay
5. S6 hosted backend (keep the static tape-only URL)
6. S3 layer toggles beyond risk
7. S5 presentation mode (set the browser zoom instead)
8. The 0.5x and 2x sensitivity runs
9. Seeds from 20 to 10
10. Fraud patterns ghost vendor and structuring
11. The Sentinel-without-trust arm (ablation becomes two policies)

**Never cut:** the trust loop (M8), the deterministic engine and tests, the four pillars at least in basic form, the record and replay tape, the Impact panel with at least two policies, the policy flip, the deck, the README, the rehearsals and the failover ladder.

### Final-scope risks

| Risk | Likelihood | Effect | Mitigation |
| --- | --- | --- | --- |
| Too many features dilute the core | High | Models stay shallow, the demo gets crowded | Must list first, scope checkpoints in 9.1, Could items only after G6, features removed when their evaluation fails |
| Risk upper bound is too wide to change plans | Medium | Robust planner behaves like a cautious baseline | Report rho 0.5 against rho 0 in the robustness run; tune rho on validation seeds only |
| Thumpers do not reduce losses in the simulation | Medium | Headline feature falls away | The evaluation run decides; remove from the demo if it fails and keep the result in `EVAL_NOTES.md` |
| Solari figures look arbitrary | Medium | Judges distrust the profit numbers | Show every assumption on the Impact panel; quote differences between policies, not absolute profit |
| Mining preset reads as a relabelled demo | Medium | Platform claim is weakened | State that it is a configuration demo of one engine; change parameters and thresholds as well as names; do not claim validation |
| Language console fails during the demo | Low if the fallback exists | Awkward moment | Typed-template parser; the console is off the demo path unless rehearsed |
| Role views and ledger edit are mistaken for real security | Low | Credibility hit in questions | Label as demonstration features everywhere |
| NASA POWER fetch fails or its terms are misread | Low | Missing climate data | Fetch once early, commit the CSV, note the source; fall back to parameters from the plan |

## 13. Open items for the team

The plan is complete, but nine facts are not published or not yet known to me, and three of them can change the schedule or your eligibility. Settle the first three before further build work.

- [ ] **Round 2 submission deadline and final-round date.** The listing I could read gives only the event window, 3 December 2026 to 11 January 2027, and says deadlines go to registered participants.
- [ ] **Eligibility for every member.** The listing states that only students from the 2027 to 2030 graduating batches are eligible and that all team members must share the same graduation year.
- [ ] **Inter-college teams.** The same listing says both “allowed, provided all members share a graduation year” and “not permitted”. Ask the organisers in writing.
- [ ] Registration and the Unstop system check completed (the geolocation test was failing earlier; contact the organisers if it still blocks you).
- [ ] Team size (1 to 4), names, strengths and which workstream each person owns.
- [ ] Final round format: offline at IGDTUW or online, and the presentation time limit.
- [ ] Whether Unstop supplies a deck template.
- [ ] Specification of the weakest team laptop (graphics, memory) to set the performance tier.
- [ ] Antigravity access plus GSD, CodeRabbit and Ralph Loop available for every member; CodeRabbit installed on the new repository.

Once the deadline is known, send it to me and I will re-cut section 9.

### What is verified and what is not

- **From your guidelines document:** the track descriptions, rules, prototype and deck requirements and the judging weights.
- **From a third-party listing, to be confirmed on Unstop:** the event dates, team size, prize pool, round structure, eligibility and venue. The Unstop page itself did not render for me.
- **Design targets, not measurements:** every metric target and performance budget in this plan is a goal to test against. Nothing has been built or run yet, so no result is claimed.

### Final-scope open items

- [ ] Confirm the Round 2 deadline on Unstop; if it is before Dec 31, Candidate 1 moves earlier and only Must items (N1 to N7) ship in it
- [ ] Confirm that every team member’s graduation year meets the eligibility rule
- [ ] Confirm whether inter-college teams are allowed
- [ ] Decide team roles and workstreams (section 9) and whether the team has fewer than three people
- [ ] Decide whether to call a hosted LLM at all for the console, and who owns the API key
- [ ] Research real market sources before any price or market-size figure goes on slide 6
- [ ] Check the NASA POWER terms of use before committing `data/power_thar.csv`

## Sources

Checked 23 December 2026.

- [Dunesday on HackathonRadar](https://www.hackathonradar.com/database/hackathon/dunesday-2026): dates, team size, prize pool, rounds, eligibility
- [Dunesday on Unstop](https://unstop.com/hackathons/dunesday-igdtuw-delhi-1843390): official listing, read only through a search summary
- Dunesday problem statements and guidelines document, shared by the team: tracks, rules, rubric, prototype and deck format
