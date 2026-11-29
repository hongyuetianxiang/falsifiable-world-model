## What changed

<!-- One paragraph. Link the issue if there is one. -->

## Why

<!-- The failure this fixes, or the capability it adds. -->

## Checks

- [ ] `node tests/run.mjs` passes
- [ ] `node tools/fwm.mjs validate --data examples` passes
- [ ] `node tools/fwm.mjs demo --as-of 2026-11-29` runs
- [ ] Schema and validator agree (or the difference is intentional and documented)
- [ ] Docs updated: `README`, `docs/spec.md`, `docs/methodology.md`, `CHANGELOG.md` as applicable
- [ ] No new runtime dependency (or the reason is explained)

## Compatibility

<!-- Does this change the data format, the pressure formula, the scoring rule, or a public function? If yes, describe the migration. -->
