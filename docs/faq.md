# FAQ

## What is FWM, in one sentence?

A small, plain-JSON world model whose claims are mounted to named variables, decay over time, and are scored when they resolve — so the model can be shown wrong instead of merely revised.

## Is this just a knowledge graph?

No. A knowledge graph stores facts and relations. FWM stores **time and error**: every event decays, every prediction is scored, every correction is recorded. A knowledge graph can tell you that a PPA exists; FWM asks how much it still matters and whether your claim about it was right.

## Is this a digital twin?

No. A digital twin simulates a physical asset continuously. FWM is a sparse, human-audited model of a domain. It is closer to an intelligence estimate with a ledger than to a simulator.

## Why five files instead of a database?

The format is deliberately boring: JSON and JSON Lines, readable in a diff, reviewable in a pull request, and portable across tools. A database adds a runtime dependency and an ingestion API before the method has earned either. If a deployment needs a database, it can load the same five objects; the data contract stays the same.

## How do I choose a half-life?

Start from the persistence claim, not from a formula. Ask: "If nothing else happened, after how long would this event's effect be half as important?" Typical starting ranges are in [methodology.md](methodology.md) §5. Then check the claim: if the variable kept moving long after the half-life implied it should stop, revise the half-life and record why.

The half-life is itself a forecast. Treat it accordingly.

## What if the event's magnitude is qualitative?

Use `magnitude.value: null` and keep the sign and pathway. The pressure score uses a neutral unit weight for unknown elasticity; it does not pretend to know the size. If you later get a number, append a revision rather than editing the event.

## What is a rejected event?

An event that cannot be mounted to a named variable. It stays in `events.jsonl` with `status: "rejected"`, an empty `pathways` array, and a `rejectionReason` of at least 20 characters. It contributes no pressure.

Rejection is not deletion. It preserves the fact that a candidate was considered, and why it was excluded — which is often the most useful part of the record. The validator fails a rejected event that still has pathways, or one with no reason.

## What is the difference between "pending" and "undetermined"?

- **Pending** means the pathway's lag has not elapsed yet. The event is mounted and its direction is known; the effect is scheduled. `daysUntilActive` says how long remains.
- **Undetermined** means the sign is `±`: the direction is genuinely unknown. The pathway is counted and reported, but contributes zero pressure.

Both show pressure 0, but for different reasons. A model that treats either as "no effect" has thrown away information.

## Can two events hit the same variable?

Yes. Pressure is additive in the unitless score. That is a feature: it lets you see whether a variable is being pushed by many weak signals or one strong one. But additive pressure is not a physical model; do not interpret the sum as a quantity.

## What is the difference between Brier score and log loss?

Brier is `(p − o)²`: bounded, easy to average, and relatively forgiving. Log loss is `−(o ln p + (1−o) ln(1−p))`: unbounded, and it punishes confident errors much harder. The scorer reports both. They usually agree on ranking and disagree on which forecast was worst; reporting both makes it harder to pick the metric that flatters the model.

## Why report confidence intervals on a mean score?

Because a mean over five predictions is not a track record. The scorer adds deterministic bootstrap intervals and Wilson intervals, and flags samples below 5 (mean scores) and 20 (calibration). These intervals describe uncertainty in the sample; they do not make the sample representative.

## Can an LLM maintain the model?

Yes, with supervision. An LLM is good at extracting candidate events, drafting pathways, and flagging inconsistencies. It is bad at deciding what is true, choosing evidence grades, and writing falsifiers that it cannot later reinterpret. Keep a human on the write-in gate and on the quarterly audit.

A useful division of labour:

- **LLM:** collect, summarize, propose mounts, draft falsifiers, run validators, prepare the quarterly report.
- **Human:** approve sources, set evidence grades, decide gates, sign revisions.

## Does this work for personal decisions?

The method is domain-agnostic, but this repository deliberately excludes the author's personal layer. If you apply it to your own life, keep that data out of the public repo. The same rule applies: name the variables, mount the events, score the predictions, record the revisions.

## Why not just use a prediction market?

A market aggregates many people and gives a price. FWM keeps one model's reasoning and its record. The two are complementary: a market price can be a baseline for a binary prediction. A market cannot tell you which variable moved or why your model was wrong.

## Why not just use an IAM?

Integrated assessment models simulate coupled systems with equations. FWM does not try to out-simulate them. It borrows the discipline of explicit state and adds event-level provenance, decay, falsifiers, and a scored forecast ledger. If you need physical consistency at scale, use an IAM; if you need an auditable judgement process, use FWM.

## Is the sample data real?

No. Every value, event, and prediction in `examples/` is synthetic, created to exercise the validator and scorer. Do not cite it as evidence about the world.

## How do I cite this?

See `CITATION.cff`. If you use the method, cite the repository and the version. If you modify the method, say so.

## How stable is the format?

Pre-1.0, the format can change in a minor release, but not silently: every breaking or semantic change gets a changelog entry and, where the method moved, a `kind: "method"` revision. The JSON Schemas are the machine-readable contract; `validateData` is the stricter reference. See [spec.md](spec.md) §10.
