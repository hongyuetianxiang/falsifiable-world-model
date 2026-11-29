# Changelog

All notable changes to FWM are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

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
