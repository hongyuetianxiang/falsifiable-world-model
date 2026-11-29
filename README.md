# Falsifiable World Model (FWM)

**A world model that can be proven wrong.**

Most world models are either opaque learned simulators or static reports. FWM is a small, event-sourced methodology for keeping a **named** model of the world that updates on evidence, forgets stale signals, and scores its own forecasts.

It is not a model of everything. It is a discipline for making a model auditable.

---

## Five commitments

1. **Named state.** The model's state is a short list of explicit variables with units, ranges, and evidence grades — not a latent vector.
2. **Mount or reject.** Every event must change at least one named variable through a stated pathway. If it cannot be mounted, it is not part of the model.
3. **Decay.** Every event carries a half-life. Its influence is `0.5^(age / half_life)`, so stale news cannot colour the model forever.
4. **Falsifier or nothing.** Every event and every prediction states what observation would prove it wrong.
5. **Score and revise.** Predictions are scored when they resolve (Brier, interval score). Revisions record what changed, why, and what rule prevents the same mistake again.

## Three layers, two loops

```mermaid
flowchart LR
  E["Events<br/>mounted · falsifier · half-life"] -->|weekly| S["State<br/>named variables · evidence"]
  S --> I["Inference<br/>couplings · loops · thresholds"]
  I --> P["Predictions<br/>binary · interval · direction"]
  P -->|quarterly| C["Score<br/>Brier · interval score"]
  C --> R["Revisions<br/>lessons → rules"]
  R --> S
  R --> E
  R --> I
```

- **Weekly loop:** collect → mount → recompute pressure → check thresholds.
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

`demo` runs all three checks against the synthetic example model.

Sample output (paths shortened):

```text
FWM validate — .../examples
  variables 9 (gates 1, pending 1)  events 5 (active 5)
  predictions 9 (resolved 6, open 2, void 1)  revisions 3
  couplings 7  loops 2  thresholds 2  scenarios 3

PASS — data satisfies the five commitments.

FWM decay — as of 2026-11-29
  EV-20260710-003  decay 0.69  age 142d / half-life 270d  pressure -0.172
  EV-20260402-002  decay 0.73  age 241d / half-life 540d  pressure -0.023

FWM score
  P-2026-0003  binary p=0.70  outcome=true  Brier=0.090
  P-2026-0004  interval [30, 60]@80%  outcome=50  IS=30.00  covered
  ...
  Brier n=5  mean=0.108
  interval n=1  mean IS=30.00  coverage=100%
```

## What is in the box

| Path | What it is |
|---|---|
| `docs/methodology.md` | The full method: data model, write-in gate, decay, scoring, quality gates, failure modes |
| `docs/quickstart.md` | Build your own model in 30 minutes |
| `docs/scoring.md` | Brier score, interval score, calibration, skill scores |
| `docs/landscape.md` | Survey of the nearest open-source projects (2026-11-29) and the gap FWM fills |
| `docs/faq.md` | Half-life choices, qualitative events, LLM use, privacy |
| `schema/` | JSON Schema for state, event, prediction, revision, structure |
| `examples/` | A small synthetic model: grid capacity × compute supply |
| `tools/fwm.mjs` | CLI: `validate`, `decay`, `score`, `demo` |
| `tools/lib.mjs` | Zero-dependency implementation of the checks and scores |
| `tests/run.mjs` | Self-test: `node tests/run.mjs` |

## What FWM is not

- **Not a learned environment model.** It is not JEPA, a video world model, or a latent simulator. Its state is written down by humans (or agents) and every number has a source.
- **Not an integrated assessment model.** IAMs simulate energy–economy–climate systems at great scale. FWM borrows their discipline of explicit state, not their equations.
- **Not a prediction market.** It does not aggregate a crowd. It keeps one model accountable to its own record.
- **Not a truth machine.** A scored model can still be wrong. The point is that it can be *caught* being wrong.

## Who it is for

Analysts and researchers who maintain a long-running view of a domain; forecasters who want a public, tamper-evident track record; AI-agent builders who need structured, decaying memory instead of an ever-growing transcript.

## Status

v0.1.1. The method is extracted from the author's private **Liquid World Model (LWM)** research system, generalized and stripped of personal data. All example data is synthetic. The schema may change before v1.0.

## License

MIT. See [LICENSE](LICENSE).
