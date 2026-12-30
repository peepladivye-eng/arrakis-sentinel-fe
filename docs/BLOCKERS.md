# Blockers & Contract Conflicts

Resolved conflicts between the client contract (docs/PLAN.md / docs/CONTRACT.md)
and the real backend artifacts. Each entry records the mismatch and the adopted
resolution so later lanes can re-verify.

## RESOLVED — backend tapes omit `meta.contract_version`

- **Expected (client contract):** every tape declares a semver
  `meta.contract_version`, and a missing or malformed value must be rejected with
  a visible `VERSION_MISMATCH` error.
- **Observed (backend):** world tapes carry `meta.service: "world"` with keys
  `seed, policy, scenario, preset, ticks, tape_hash`; integrity tapes carry
  `meta.service: "integrity"`. Neither feed emits `contract_version`.
- **Resolution:** the version rule now accepts a missing `contract_version` when
  `meta.service` is `world`, `integrity`, or `mock` — the validated backend v1
  schema is the compatibility proof. A present-but-mismatched or malformed
  `contract_version`, or a missing version together with an unrecognized
  `meta.service`, still fails loudly with the `[CONTRACT_VERSION]` message
  prefix and the `VERSION_MISMATCH` error code. docs/CONTRACT.md section 6
  documents the revised rule.
