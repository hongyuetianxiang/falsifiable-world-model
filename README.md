# Falsifiable World Model (FWM)

**A world model that can be proven wrong.**

Most world models are either opaque learned simulators or static reports. FWM is a small, event-sourced method for keeping a **named** model of the world that updates on evidence, forgets stale signals, and scores its own forecasts.

It is not a model of everything. It is a discipline for making a model auditable.

---

## Five commitments

1. **Named state.** The state is a short list of explicit variables with units, ranges, and evidence grades — not a latent vector.
2. **Mount or reject.** Every event must change at least one named variable through a stated pathway. If it cannot be mounted, it is rejected with a reason, not kept as decoration.
3. **Decay.** Every event carries a half-life. Influence is `0.5^(effective_age / half_life)`, so stale news cannot colour the model forever. A pathway with a lag is held as **pending**, not applied early.
4. **Falsifier or nothing.** Every event and every prediction states what observation would prove it wrong.
5. **Score and revise.** Predictions are scored when they resolve. Revisions record what changed, why, and what rule prevents the same mistake again.

The design is deliberately boring: plain JSON, plain JSONL, no services, no database, no model weights. You can read a whole model in a text editor and diff it in git.

## Three layers, two loops

```mermaid
flowchart LR
  E["Events<br/>mounted · falsifier · half-life"] -->|weekly| S["State<br/>named variables · evidence"]
  S --> I["Inference<br/>couplings · loops · thresholds"]
  I --> P["Predictions<br/>binary · interval · direction"]
  P -->|quarterly| C["Score<br/>Brier · log loss · interval score"]
  C --> R["Revisions<br/>lessons → rules"]
  R --> S
  R --> E
  R --> I
```

- **Weekly loop:** collect → mount or reject → recompute pressure → check thresholds.
- **Quarterly loop:** resolve predictions → score → audit → write revisions → promote lessons into validator rules.

## Quickstart

Requires Node.js 18+ and nothing else.

```bash
git clone https://github.com/hongyuetianxiang/falsifiable-world-model.git
cd falsifiable-world-model

node tools/fwm.mjs demo
node tools/fwm.mjs validate --data examples
node tools/fwm.mjs decay    --data examples --as-of 2026-11-29
node tools/fwm.mjs score    --data examples
```

To start your own model:

```bash
node tools/fwm.mjs init my-model
node tools/fwm.mjs validate --data my-model
```

`init` copies the five data files to a new directory and refuses to overwrite a non-empty directory unless `--force` is given.

Sample output from `demo` (paths shortened; per-prediction rows, calibration bins, and warnings omitted):

```text
FWM validate — .../examples
  variables 9 (gates 1, pending 1)  events 6 (active 5, rejected 1)
  predictions 9 (resolved 6, open 2, void 1)  revisions 3
  couplings 7  loops 2  thresholds 2  scenarios 3

PASS — data satisfies the five commitments.

FWM decay — as of 2026-11-29
  T1  pressure -0.253  (EV-20260710-003: p=-0.253, decay 0.75, effAge 112d, lag 30d)
  T3  pressure  0.079  (EV-20260710-003: p=0.079, decay 0.88; pending 3)
  E2  pressure  0.021
  E3  pressure -0.018
  E1  pressure  0.000  (pending 3)
  M1  pressure  0.000  (pending 1)

FWM score
  Brier n=5  mean=0.108  bootstrap 95% CI=[0.070, 0.146]
  log loss n=5  mean=0.392  bootstrap 95% CI=[0.303, 0.480]
  interval n=1  mean IS=30.00  coverage=100%  coverage 95% CI=[21%, 100%]  (n<5: indicative only)
  calibration ECE=0.320  (n<20: indicative only)
  Brier skill vs baseline n=5  model=0.108  baseline=0.250  BSS=0.568  bootstrap 95% CI=[0.416, 0.720]
  log-loss skill vs baseline  model=0.392  baseline=0.693  skill=0.435  bootstrap 95% CI=[0.308, 0.562]
```

Six predictions have resolved in total: five probability forecasts (four binary and one direction) and one interval; one prediction is void. The scores are deliberately small-sample and are reported with `n` and uncertainty.

## What is in the box

| Path | What it is |
|---|---|
| `docs/methodology.md` | The full method: data model, write-in gate, lag and decay, scoring, quality gates, failure modes |
| `docs/spec.md` | The data contract: required fields, enums, invariants, and compatibility rules |
| `docs/api.md` | CLI reference and the zero-dependency JavaScript API |
| `docs/quickstart.md` | Build your own model in about 30 minutes |
| `docs/scoring.md` | Brier score, log loss, interval score, calibration, bootstrap intervals, skill scores |
| `docs/landscape.md` | Survey of the nearest open-source projects (2026-11-29) and the gap FWM fills |
| `docs/faq.md` | Half-life choices, qualitative events, rejected events, LLM use, privacy |
| `schema/` | JSON Schema for state, event, prediction, revision, and structure |
| `examples/` | A synthetic model: grid capacity × compute supply |
| `tools/fwm.mjs` | CLI: `init`, `validate`, `decay`, `score`, `demo` |
| `tools/lib.mjs` | Zero-dependency implementation of the checks and scores |
| `types/index.d.ts` | TypeScript declarations for the library API |
| `tests/run.mjs` | Self-test: `node tests/run.mjs` (41 tests) |

## What changed in v0.2.0

- **Rejected events.** An event that cannot be mounted is now representable as `status: "rejected"` with a required `rejectionReason` and no pathways. It stays in the ledger as an auditable rejection, and never contributes pressure.
- **Lag is not early influence.** A pathway whose `lagDays` exceeds the event's age is reported as `pending` with `daysUntilActive`; it contributes zero until it becomes active.
- **`±` is not zero silently.** A sign of `±` is reported as `undetermined` with zero pressure, separately from active contributions.
- **Calibration uncertainty.** Binary forecasts now also report log loss; means, skill scores, and interval coverage get deterministic bootstrap confidence intervals; calibration bins get Wilson intervals. ECE and calibration are marked indicative below 20 resolved forecasts.
- **Stricter input.** Calendar dates are validated (2026-02-31 is rejected), month and quarter timestamps are accepted where the data model allows them, prototype-pollution keys are refused, and elasticity is constrained to `[0, 2]`.
- **A real CLI.** `init` creates a starter dataset; `--json` is available for automation; usage errors exit 2 while data errors exit 1.

## What FWM is not

- **Not a learned environment model.** It is not JEPA, a video world model, or a latent simulator. Its state is written down by humans (or agents) and every number has a source.
- **Not an integrated assessment model.** IAMs simulate energy–economy–climate systems at great scale. FWM borrows their discipline of explicit state, not their equations.
- **Not a prediction market.** It does not aggregate a crowd. It keeps one model accountable to its own record.
- **Not a truth machine.** A scored model can still be wrong. The point is that it can be *caught* being wrong.

## Who it is for

Analysts and researchers who maintain a long-running view of a domain; forecasters who want a public, tamper-evident track record; AI-agent builders who need structured, decaying memory instead of an ever-growing transcript.

## Status

v0.2.0. The method is extracted from the author's private **Liquid World Model (LWM)** research system, generalized and stripped of personal data. All example data is synthetic. The schema may change before v1.0; `docs/spec.md` states the compatibility rules.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and the [Code of Conduct](CODE_OF_CONDUCT.md). Run `node tests/run.mjs` before opening a PR.

## License

MIT. See [LICENSE](LICENSE).
