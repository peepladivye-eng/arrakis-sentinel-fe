# Design Sync Pipeline (Figma → Tokens & Icons)

This pipeline lets approved Figma design decisions land as pure data edits without touching React components, layout code, or generated theme files.

- **Token mapping config:** [`scripts/design-sync/figma-map.config.ts`](../scripts/design-sync/figma-map.config.ts)
- **Token importer:** [`scripts/design-sync/import-tokens.ts`](../scripts/design-sync/import-tokens.ts)
- **Icon importer:** [`scripts/design-sync/import-icons.ts`](../scripts/design-sync/import-icons.ts)
- **Source of truth for tokens:** [`src/theme/tokens.json`](../src/theme/tokens.json) (compiled into `src/styles/tokens.css` and `src/theme/theme.ts` by `scripts/build-tokens.ts`)
- **Icon target folder:** `src/icons/svg/` (validated against `IconName` in [`src/icons/registry.ts`](../src/icons/registry.ts))

---

## 1. The 3 Commands to Run

```bash
# 1. Preview token changes (prints old -> new diff and unmapped variables; writes nothing)
npm run design:tokens -- path/to/figma-variables.json --dry-run

# 2. Apply approved token changes (updates ONLY src/theme/tokens.json, then runs build-tokens)
npm run design:tokens -- path/to/figma-variables.json

# 3. Validate, normalize, and copy SVG icons into src/icons/svg/
npm run design:icons -- path/to/exported-svgs/
```

Optional flags:
- `--mode <name>` on `design:tokens` selects a specific Figma variable collection mode (defaults to the collection's `defaultModeId`).
- `--dry-run` on `design:icons` prints matched, missing, and extra icon names without copying files.

After running commands 2 and 3, verify with:

```bash
npm run check
```

---

## 2. Figma Variables Export Format

Export the **Arrakis Sentinel** variable collection as JSON (either Figma REST API local variables format `{ "meta": { "variableCollections": ..., "variables": ... } }` or flat `{ "variableCollections": ..., "variables": ... }`). Both object maps and arrays are accepted for `variableCollections` and `variables`.

Supported value formats per variable mode:
- **COLOR:** RGBA float object `{ "r": 0..1, "g": 0..1, "b": 0..1, "a": 0..1 }` or a 3-/6-digit hex string (e.g. `#E8923A`). Converted to uppercase 6-digit hex in `src/theme/tokens.json`.
  - If `a < 1`, the importer emits the opaque RGB hex and logs a warning because `tokens.json` color tokens are 6-digit hex.
- **FLOAT:** Finite number (pixels, milliseconds, or unitless opacity as documented below).
- **STRING:** Raw string (used for font stacks).
- **VARIABLE_ALIAS:** `{ "type": "VARIABLE_ALIAS", "id": "<target-var-id>" }`. Resolved recursively; circular aliases throw an error.

Every variable in the export that does **not** appear in `figmaTokenMap` is listed under **Unmapped variables** in the report. Nothing is silently dropped.

---

## 3. Variable Naming Rules

Use slash-delimited names in Figma matching [`scripts/design-sync/figma-map.config.ts`](../scripts/design-sync/figma-map.config.ts):

| Figma Variable Name | `src/theme/tokens.json` Path | Type / Unit |
| --- | --- | --- |
| `color/bg` | `colors.bg` | Color (hex) |
| `color/surface-1` | `colors.surface-1` | Color (hex) |
| `color/surface-2` | `colors.surface-2` | Color (hex) |
| `color/line` | `colors.line` | Color (hex) |
| `color/text` | `colors.text` | Color (hex) |
| `color/text-dim` | `colors.text-dim` | Color (hex) |
| `color/spice` | `colors.spice` | Color (hex) |
| `color/water` | `colors.water` | Color (hex) |
| `color/trust` | `colors.trust` | Color (hex) |
| `color/warn` | `colors.warn` | Color (hex) |
| `color/threat` | `colors.threat` | Color (hex) |
| `radius/panel` | `radius.panel` | Float (`px`) |
| `panel/opacity` | `panel.opacity` | Float (`0`–`1`) |
| `panel/blur` | `panel.blur` | Float (`px`) |
| `panel/border-opacity` | `panel.borderOpacity` | Float (`0`–`1`) |
| `panel/border-width` | `panel.borderWidth` | Float (`px`) |
| `panel/margin` | `panel.margin` | Float (`px`) |
| `spacing/margin` | `spacing.margin` | Float (`px`) |
| `motion/fast` | `motion.fast` | Float (`ms`) |
| `motion/base` | `motion.base` | Float (`ms`) |
| `motion/slow` | `motion.slow` | Float (`ms`) |
| `font/display` | `fonts.display` | String (CSS font stack) |
| `font/sans` | `fonts.sans` | String (CSS font stack) |
| `font/mono` | `fonts.mono` | String (CSS font stack) |
| `typography/min-text-px` | `typography.minTextPx` | Float (`px`) |

Rules:
- Keep semantic colors bound to their meaning (`docs/PLAN.md` section 7). Do not repurpose `spice`, `water`, `trust`, `warn`, or `threat`.
- Primitive palette tokens (e.g. `primitive/amber-400`) are fine to keep in Figma for aliasing; they will appear in the unmapped report as informational entries.
- To introduce a new token, add it to `src/theme/tokens.json` and `scripts/design-sync/figma-map.config.ts` in the same PR.

---

## 4. Icon Export & Naming Rules

Export icons as individual `.svg` files into one folder, named `<icon-key>.svg` (lowercase kebab-case). File stems must match the `IconName` union in [`src/icons/registry.ts`](../src/icons/registry.ts):

- `activity.svg`
- `alert-triangle.svg`
- `close.svg`
- `layers.svg`
- `pause.svg`
- `play.svg`
- `shield-check.svg`
- `shield-x.svg`
- `spice.svg`
- `water.svg`

Export tips:
- Design on a **24 × 24** frame with stroke icons (the renderer draws `<path>` geometry using `currentColor`).
- `design:icons` automatically:
  1. Removes XML declarations, DOCTYPEs, comments, and all `id="..."` attributes.
  2. Rewrites non-`none` `fill` and `stroke` attributes (and inline `style` declarations) to `currentColor` so zero color literals enter `src/`.
  3. Enforces `viewBox="0 0 24 24"` on the root `<svg>`.
  4. Copies only files matching registered `IconName` keys to `src/icons/svg/`.
  5. Reports **missing** registry keys and **extra** unrecognized filenames without copying extras.

---

## 5. Frame Naming by Panel ID

Name top-level Figma frames after the exact `PanelId` values defined in [`src/layout/layout.config.ts`](../src/layout/layout.config.ts) (reference artboard: **1920 × 1080**):

| Figma Frame Name (`PanelId`) | Region | Reference Size (1920 × 1080) |
| --- | --- | --- |
| `top-bar` | `top` | Full width × `56 px` |
| `threat-oracle` | `left` | `340 px` wide, `45%` height |
| `water-ledger` | `left` | `340 px` wide, `55%` height |
| `integrity` | `right` | `360 px` wide, `100%` height |
| `timeline` | `bottom` | Center × `120 px` high |
| `event-dock` | `floating` | `360 × 88 px` |
| `entity-card` | `overlay` | `320 px` wide |
| `impact` | `overlay` | `640 px` wide |
| `field-unit` | `left` (`field` role) | `340 px` wide, `100%` height |
| `action-log` | `left` (`auditor` role) | `340 px` wide, `100%` height |

Frame conventions:
- Suffix state variants with `/` (for example `integrity/tampered` or `water-ledger/shortage`).
- Keep text size at or above `typography/min-text-px` (`12 px`) and contrast ≥ `4.5:1` for text and `3:1` for UI components.
- Avoid box shadows on panels; use `panel/opacity`, `panel/blur`, `panel/border-opacity`, and `radius/panel`.
