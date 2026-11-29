# Changelog

All notable changes to FWM are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] — 2026-11-29

### Added

- **Rejected events.** An event that cannot be mounted to a named variable can be recorded with `status: "rejected"`, a required `rejectionReason` of at least 20 characters, and no pathways. Rejected events stay auditable in the ledger and never contribute pressure.
- **Lag-aware decay.** A pathway whose `lagDays` exceeds the event's age is reported as `pending` with `daysUntilActive`; its pressure is zero until it becomes active. This fixes the previous behaviour where a lagged pathway was silently treated as an immediate effect.
- **Undetermined pathways.** A `±` pathway is reported separately as `undetermined` with zero pressure, rather than being collapsed into a hidden zero.
- **Log loss.** Binary and direction forecasts now report log loss alongside Brier scores.
- **Uncertainty reporting.** Mean Brier, log loss, Brier skill, log-loss skill, interval score, and interval coverage now carry deterministic bootstrap 95% confidence intervals (2,000 resamples, fixed seeds). Calibration bins carry Wilson intervals. ECE and binned calibration are marked indicative when fewer than 20 probability forecasts have resolved.
- **`init` command.** `node tools/fwm.mjs init [DIR]` copies a starter dataset (default `./fwm-data`), refuses a non-empty directory, and supports `--force`.
- **`--json` output** for `validate`, `decay`, `score`, and `demo`.
- **`--version` / `version`** and a documented `help` command.
- `types/index.d.ts` with TypeScript declarations for the library API.
- `docs/spec.md` (data contract) and `docs/api.md` (CLI and JavaScript API).
- `SECURITY.md`, `CODE_OF_CONDUCT.md`, GitHub issue/PR templates, and a CI matrix for Node 20, 22, and 24.
- 41 self-tests, up from 17.

### Changed

- Calendar dates are now validated strictly: `2026-02-31`, `2026-13-01`, and `2026-00-10` are rejected. Month (`YYYY-MM`) and quarter (`YYYY-Qn`) timestamps are accepted where the data model allows them (`state.asOf`, variable `asOf`, magnitude `asOf`).
- Elasticity must be `null` or a number in `[0, 2]`; negative values and values above 2 are rejected.
- Evidence-grade and domain lookups are prototype-safe (`Object.hasOwn`), so keys such as `toString` cannot bypass validation.
- `decayData` now returns `{ asOf, events, variables, pending, undetermined, warnings }`; variable contributions are sorted active-first, then by absolute pressure.
- `scoreData` now reports mean log loss, bootstrap intervals, Wilson intervals, and the `insufficientCalibration` flag.
- CLI option parsing is strict: missing option values, unknown options, unknown commands, extra positional arguments, and invalid `--as-of` dates are usage errors with exit code 2. Data validation failures exit 1.
- `--data` and `--as-of` accept both `--opt value` and `--opt=value`.
- README, quickstart, methodology, scoring, FAQ, and landscape documents updated for v0.2.0.

### Fixed

- A pending pathway's `daysUntilActive` is always present, so the CLI no longer prints `effective in undefinedd`.
- The default `--data` path still resolves to the repository's `examples/` directory regardless of the caller's working directory.
- `validate` now reports rejected-event counts separately from active events.

### Known limits

- Scenario consistency is checked at the level of loop closure and polarity, not full Cross-Impact Balance.
- Scores are indicative below 20 resolved probability forecasts; the tool says so rather than hiding it.
- No built-in data ingestion; events are written by hand or by an external agent.
- Revision rules are recorded but not executed automatically; promoting a lesson to code remains a human step.
- Brier decomposition (reliability / resolution / uncertainty) is deliberately not implemented because competing formulations are easy to conflate.

## [0.1.1] — 2026-11-29

### Fixed

- The CLI's default `--data` now resolves to the repository's `examples/` directory regardless of the caller's working directory.
- `tests/run.mjs` now runs from the repository root and includes a regression test for invoking the CLI from another directory. The suite has 17 tests.

## [0.1.0] — 2026-11-29

First public release.

### Added

- Five commitments: named state, mount-or-reject, decay, falsifier-or-nothing, score-and-revise.
- JSON Schema for state, events, predictions, revisions, and structure.
- Zero-dependency Node.js reference implementation (`tools/lib.mjs`) and CLI (`tools/fwm.mjs`): `validate`, `decay`, `score`, `demo`.
- Synthetic example model (grid capacity × compute supply) with 9 variables, 5 events, 9 predictions, and 3 revisions.
- Methodology, scoring, quickstart, FAQ, and landscape documents.
- 16 self-tests and a GitHub Actions CI workflow.

### Known limits

- Scenario consistency is checked at the level of loop closure and polarity, not full Cross-Impact Balance.
- Scores are indicative below five resolved predictions.
- No built-in data ingestion; events are written by hand or by an external agent.

[Unreleased]: https://github.com/hongyuetianxiang/falsifiable-world-model/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/hongyuetianxiang/falsifiable-world-model/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/hongyuetianxiang/falsifiable-world-model/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/hongyuetianxiang/falsifiable-world-model/releases/tag/v0.1.0
