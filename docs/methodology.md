# Methodology

> Version 0.2.0 · 2026-11-29
>
> FWM is a discipline, not a dataset. The repository ships a reference implementation; the method is what you keep when the code is gone. The field-level rules are in [spec.md](spec.md); the command and function reference is in [api.md](api.md).

## 1. The problem

Long-running analysis fails in four predictable ways:

1. **The model lives in prose.** A report says "the bottleneck is easing", but no variable, unit, or threshold can be checked later.
2. **Every event is forever.** A headline from three years ago still colours today's judgement because nothing tracks how influence fades.
3. **Claims cannot be wrong.** A prediction without a resolution criterion is an opinion with a date attached.
4. **Mistakes are silently overwritten.** The model looks consistent because its history was edited, not because it was right.

FWM answers each failure with one structural commitment, and one rule for what happens when a candidate cannot be mounted.

## 2. The data model

Five plain JSON objects:

| Object | File | Question it answers |
|---|---|---|
| **State** | `state.json` | What are the named variables, their values, ranges, units, and evidence? |
| **Event** | `events.jsonl` | What happened, which variable did it move, in which direction, after what lag, for how long, and what would disprove it? |
| **Structure** | `structure.json` | How do variables affect each other, which loops exist, where are the thresholds and scenarios? |
| **Prediction** | `predictions.jsonl` | What do we expect, by when, with what probability or interval, and how is it resolved? |
| **Revision** | `revisions.jsonl` | What changed, what triggered it, what did we learn, and what rule now prevents the mistake? |

The files are append-only in spirit. An event is not edited to say something else; it is superseded. A variable's history lives in revisions, not in a rewritten value. The validator is the contract of record, and it is stricter than the JSON Schemas in cross-reference and calendar checks.

## 3. Commitment 1 — named state

A state variable has:

- `id` — stable, short, uppercase (`T3`, `E1`), unique.
- `label` — what a human reads.
- `unit` — the unit of the value. "Index" is allowed only if the index's construction is documented.
- `value` — a number or `null` when only the direction is known.
- `range` — the plausible interval, not a confidence interval unless stated.
- `asOf` — the observation time (`YYYY-MM-DD`, `YYYY-MM`, or `YYYY-Qn`).
- `evidence` — two axes (see §4.1).
- `frequency` — `weekly`, `monthly`, `quarterly`, or `annual`.
- `sources` — URLs or citations; empty only for a synthetic placeholder.
- `status` — `verified`, `pending_verification`, or `retired`.
- `gate` — a boolean. Gate variables are veto conditions, not weighted inputs.

**Rule:** a variable with `value: null` may still participate in direction-only reasoning, but no arithmetic may treat it as zero. The validator reports it; the analyst decides.

### Gates are not weights

If a condition can veto an outcome (a licence, a court ruling, a physical connection), model it as a gate. Do not average it into a score: a weighted average can dilute a zero into a non-zero, which is exactly how veto conditions get lost. Gates are checked before any weighted ranking. The validator warns when a coupling touches a gate variable, because a gate that propagates like an ordinary variable has stopped being a gate.

### One unit per variable

If you need two units, you need two variables. A variable whose unit changes over time is two variables with a revision between them.

## 4. Commitment 2 — mount or reject

An event must contain at least one `pathway` whose `to` is an existing state variable:

```json
{
  "via": "E1",
  "to": "T3",
  "sign": "+",
  "lagDays": 180,
  "elasticity": 0.2,
  "evidence": { "sourceReliability": "B", "contentCredibility": 3 }
}
```

- `via` is the mechanism node (usually another variable).
- `to` is the affected variable.
- `sign` is `+`, `-`, or `±` (undetermined; contributes zero to pressure).
- `lagDays` is the delay before the effect appears.
- `elasticity` is `null` or a number in `[0, 2]`. Use it only when A/B evidence supports a magnitude; otherwise leave it null and keep the sign.

If an event cannot be mounted, there are two honest options: add the missing variable, or **reject** the event and say why. There is no third option where it stays in the ledger as decoration.

### 4.1 Two-axis evidence

Each event and each pathway carries:

- **Source reliability**: A completely reliable · B usually reliable · C fairly reliable · D not usually reliable · E unreliable · F cannot be judged.
- **Content credibility**: 1 confirmed · 2 probably true · 3 possibly true · 4 doubtful · 5 improbable · 6 cannot be judged.

This is deliberately two axes because "direction is A-grade, magnitude is C-grade" is a real and common state. A single A–D grade forces that state into a misleading compromise.

The reference implementation converts the pair into a weight in `[0, 1]` for the unitless pressure score: source weights `A=1.0, B=0.8, C=0.6, D=0.4, E=0.2, F=0`; credibility weights `1=1.0, 2=0.9, 3=0.75, 4=0.55, 5=0.3, 6=0.1`. The mapping is a modelling choice, not a law.

### 4.2 Rejected events

A rejected event keeps its place in the file but carries no pathways:

```json
{
  "status": "rejected",
  "rejectionReason": "The claim is about a vendor roadmap, not a variable this model tracks.",
  "pathways": []
}
```

Requirements:

- `pathways` must be empty;
- `rejectionReason` is required and at least 20 characters;
- a rejected event is skipped by decay and never contributes pressure;
- a non-rejected event must have at least one pathway.

The rejection record is often more useful than silently dropping the item: it shows that a candidate was considered, and why it was excluded. It also prevents the same unmountable claim from being re-litigated every quarter.

## 5. Commitment 3 — decay

Each event has `halfLifeDays`. Its influence at age `Δt` is:

```text
decay(Δt) = 0.5 ^ (Δt / halfLifeDays)
```

A pathway has its own lag. With `effectiveAge = ageDays − lagDays`:

```text
pathwayDecay = 0.5 ^ (effectiveAge / halfLifeDays)
pressure     = sign × (elasticity ?? 0.5) × evidenceWeight
             × (0.5 + 0.5 × surprise) × pathwayDecay
```

`sign` is +1 or −1. The `elasticity ?? 0.5` default is a neutral prior: an unknown magnitude contributes half a unit, not zero, and never pretends to be measured.

### Two states that are not zero

- **Pending** — `effectiveAge < 0`: the lag has not elapsed. The contribution is reported with `status: "pending"`, `pressure: 0`, and `daysUntilActive`. It is not evidence against the event; it is a scheduled effect.
- **Undetermined** — `sign: "±"`: the direction is genuinely unknown. The contribution is reported with `status: "undetermined"` and `pressure: 0`. It is not a weak effect; it is an unresolved one.

Both are listed separately by `decay` and by the JavaScript API. Do not read a zero pressure as "no effect" without checking which state produced it.

**Why a unitless score?** Events in different units (GW, USD, months) cannot be summed. The score is for ranking and for watching a variable's direction over time. It is not a physical quantity and must not be reported as one. Pressure is not comparable across models.

### Choosing a half-life

Treat it as a claim about persistence, not a fact:

| Signal type | Starting range | Rationale |
|---|---|---|
| News / statements | 14–90 days | Attention fades fast; the underlying fact may not |
| Appointment / election | 180–730 days | The person stays; the news cycle does not |
| Regulation / court ruling | 365–1,825 days | Binding until reversed |
| Infrastructure / supply chain | 2–10 years | Physical assets and queues move slowly |
| Institutional / cultural | 5–20 years | Changes, but slowly |

These are starting points. The quarterly loop should ask: did the variable actually move the way the decay model implied? If not, revise the half-life and record why.

## 6. Commitment 4 — falsifier or nothing

Every event carries a `falsifier`: an observation, with a date or window, that would show the claim is wrong. Every prediction carries a `resolutionCriteria` with the same property.

Bad: "This may not last."

Good: "The PPA is cancelled, or the 2 GW does not reach commercial operation by 2029-12-31."

A falsifier is not a hedge. It is the test that makes the claim empirical.

## 7. Commitment 5 — score and revise

### Prediction types

- **Binary** — `probability` plus a yes/no resolution. Scored with the Brier score `(p − o)²` and log loss.
- **Interval** — `[low, high]` plus `confidence` (e.g. 0.8). Scored with the interval score (Winkler score). Lower is better.
- **Direction** — `up`, `down`, or `flat`, plus `probability` that the stated direction occurs. Scored as a binary Brier score and log loss against whether the direction occurred.

Every prediction needs an exact `resolutionCriteria`: the source, the statistic, and the date. "Resolve by 2027-03-31 using the EIA monthly average for Q1 2027" is a criterion; "by next spring" is not.

### Uncertainty, not just a point score

With few resolved predictions, a mean score is mostly noise. The reference implementation therefore reports:

- a deterministic bootstrap 95% interval for mean Brier, mean log loss, Brier skill, log-loss skill, and interval score (2,000 resamples, fixed seeds);
- a Wilson interval for coverage and for each calibration bin;
- `insufficientBrier` when fewer than 5 probability forecasts resolved;
- `insufficientInterval` when fewer than 5 intervals resolved;
- `insufficientCalibration` when fewer than 20 probability forecasts resolved. ECE and binned calibration are still printed, but marked indicative only.

Report `n` and the interval. A Brier score of 0.10 on five predictions is not a track record; it is five data points.

### Revisions

A revision records:

```json
{
  "id": "REV-2026-0001",
  "date": "2026-08-15",
  "kind": "variable",
  "target": "E2",
  "change": { "from": 2400, "to": 2600 },
  "trigger": { "events": ["EV-20260710-003"] },
  "reason": "The grid operator's quarterly report added 200 GW of queued projects.",
  "lesson": "Queue data lags announcements by about two quarters.",
  "rule": { "added": "Warn when E2 is older than 180 days." }
}
```

The `rule` field is the important one. A lesson that stays in prose will be forgotten; a lesson promoted into a validator rule is enforced on every future run. The reference implementation records rules but does not execute arbitrary code from them — promoting a lesson to a validator is a deliberate human step. A revision without a lesson is a warning, not a hard failure.

## 8. The two loops

### Weekly loop (about 60–90 minutes)

1. **Collect** 3–10 candidate events from primary sources.
2. **Grade** each source on both axes; discard F/6 candidates or record them as rejected.
3. **Mount** each event to at least one named variable, or reject it with a reason; write sign, lag, half-life, falsifier.
4. **Append** to `events.jsonl`.
5. **Recompute** pressure: `node tools/fwm.mjs decay --data DIR --as-of YYYY-MM-DD`.
6. **Check** thresholds and log anything that changed your mind.

### Quarterly loop (about half a day)

1. **Resolve** every prediction whose `resolvesBy` has passed.
2. **Score** Brier, log loss, interval score, calibration, coverage, and skill against the baseline.
3. **Audit** the largest misses: was the error in the state, the event, the pathway, the lag, or the resolution criterion?
4. **Revise** variables, couplings, thresholds, and half-lives; write the lesson and, where possible, a rule.
5. **Promote** at least one lesson into a rule, a check, or a schema change.
6. **Re-run** `validate`; the model must pass before it can be quoted again.

## 9. Quality gates

| Gate | Behaviour |
|---|---|
| Any non-rejected event without a mounted pathway | **Fail** |
| Any event without a falsifier; any prediction without a resolution criterion | **Fail** |
| A pathway pointing to an unknown variable | **Fail** |
| A loop whose path does not close, or whose sign product contradicts its declared polarity | **Fail** |
| A coupling touching a gate variable | **Warn** (gates should veto, not propagate) |
| More than 30% of variables `pending_verification` | **Warn**: conclusions must be conditional |
| A prediction resolved without a resolution record | **Fail** |
| A void prediction without a reason | **Fail** |
| A rejected event with pathways, or without a 20+ character reason | **Fail** |
| A revision without a lesson | **Warn** |
| Scenario probabilities not summing to 1 (tolerance 0.011) | **Warn** |
| Fewer than 20 resolved probability forecasts | **Warn** in scoring: calibration is indicative |

The 30% threshold is a judgement call, not a universal law. The point is to make "how much of this model is actually verified?" a first-class question, not a footnote.

## 10. Failure modes this method is designed to catch

| Failure | What it looks like | FWM's counter |
|---|---|---|
| Free-text categories | `court_ruling`, `court decision`, `判决` are three types; nothing can be counted | Controlled `type` enum |
| Single-axis evidence | "Direction A, magnitude C" forced into one grade | Two-axis evidence |
| Prose-only structure | A loop described in a report but not computable | Structure as data; loop closure checks |
| Silent rewrite | A variable changed with no record | Append-only revisions; trigger ids |
| Permanent news | A 2024 headline still driving a 2027 forecast | Half-life decay |
| Unfalsifiable claims | "Things will be volatile" | Falsifier + resolution criteria |
| False precision | A point forecast with no interval | Range + interval scoring |
| Silent exclusion | An inconvenient event disappears from the ledger | Rejected status + written reason |
| Fake certainty | A mean score on five outcomes presented as a track record | Bootstrap/Wilson intervals; sample warnings |

## 11. Adoption path

Do not start with 24 variables. Start with **6**:

1. Pick one domain and one decision you actually face.
2. Name 6 variables you would be willing to argue about.
3. Write 3 events from the last month and mount them, or reject one and write why.
4. Write 1 prediction with a date and a resolution source.
5. Run `validate` and `score` every quarter for a year.

A model with 6 variables and a two-year scored record is worth more than a 60-variable model with no track record.

The fastest start is:

```bash
node tools/fwm.mjs init my-model
node tools/fwm.mjs validate --data my-model
```

Then replace the synthetic values. See [quickstart.md](quickstart.md).

## 12. Limitations

- **Half-lives are assumptions.** The decay curve is a useful prior, not a measurement. It must be revised against observed persistence.
- **Pressure is unitless.** Do not compare pressure scores across models or report them as effect sizes.
- **The method does not automate collection.** It gives collection a shape; it does not replace reading primary sources.
- **Small samples mislead.** A handful of resolved predictions cannot establish calibration. Report `n` and intervals, and do not tune the model to five outcomes.
- **Gates encode politics and judgement.** Choosing what counts as a veto is a normative act. Document who chose it and why.
- **Rejection is a judgement too.** A rejected event can hide a blind spot. The reason makes the judgement reviewable, not automatically correct.
- **The validator cannot enforce honesty.** It can catch an event with no pathway; it cannot catch a pathway chosen to fit a preferred conclusion.

## 13. Versioning the method

The data format and the method both change. Treat a change to the evidence-weight mapping, the pressure formula, or the scoring rule as a new model version, and do not silently rescore old predictions under the new rule. Record the change in `revisions.jsonl` with `kind: "method"` and a `lesson`. The changelog records releases; the revision ledger records why the method moved.