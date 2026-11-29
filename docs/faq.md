# FAQ

## Is this just a knowledge graph?

No. A knowledge graph stores facts and relations. FWM stores **time and error**: every event decays, every prediction is scored, every correction is recorded. A knowledge graph can tell you that a PPA exists; FWM asks how much it still matters and whether your claim about it was right.

## Is this a digital twin?

No. A digital twin simulates a physical asset continuously. FWM is a sparse, human-audited model of a domain. It is closer to an intelligence estimate with a ledger than to a simulator.

## How do I choose a half-life?

Start from the persistence claim, not from a formula. Ask: "If nothing else happened, after how long would this event's effect be half as important?" Typical starting ranges are in `docs/methodology.md` §5. Then check the claim: if the variable kept moving long after the half-life implied it should stop, revise the half-life and record why.

The half-life is itself a forecast. Treat it accordingly.

## What if the event's magnitude is qualitative?

Use `magnitude.value: null` and keep the sign and pathway. The pressure score uses a neutral unit weight for unknown elasticity; it does not pretend to know the size. If you later get a number, append a revision rather than editing the event.

## Can two events hit the same variable?

Yes. Pressure is additive in the unitless score. That is a feature: it lets you see whether a variable is being pushed by many weak signals or one strong one. But additive pressure is not a physical model; do not interpret the sum as a quantity.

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

Integrated assessment models simulate coupled systems with equations. FWM does not try to out-simulate them. It borrows the discipline of explicit state and adds what most IAM workflows lack: event-level provenance, decay, falsifiers, and a scored forecast ledger. If you need physical consistency at scale, use an IAM; if you need an auditable judgement process, use FWM.

## Is the sample data real?

No. Every value, event, and prediction in `examples/` is synthetic, created to exercise the validator and scorer. Do not cite it as evidence about the world.

## How do I cite this?

See `CITATION.cff`. If you use the method, cite the repository and the version. If you modify the method, say so.
