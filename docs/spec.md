# Data Contract

> Version 0.2.0 · 2026-11-29
>
> This document is the normative description of the five data files. The JSON Schemas in `schema/` are the machine-readable form. When the prose and the schemas disagree, the schemas and the validator are authoritative; please open an issue.

## 1. Files and loading

A dataset is a directory containing exactly these five files:

| File | Format | Cardinality |
|---|---|---|
| `state.json` | JSON object | one |
| `events.jsonl` | JSON Lines, one event per line | zero or more |
| `predictions.jsonl` | JSON Lines, one prediction per line | zero or more |
| `revisions.jsonl` | JSON Lines, one revision per line | zero or more |
| `structure.json` | JSON object | one |

`loadData(dir)` reads and parses all five. Blank lines in JSONL are ignored. Parse errors are reported with the file name and line number where possible. Extra files in the directory are ignored.

## 2. Common types

- **Date** — `YYYY-MM-DD`, strictly validated as a real calendar date. `2026-02-31` is invalid; `2024-02-29` is valid.
- **Point in time** — `YYYY-MM-DD`, `YYYY-MM`, or `YYYY-Qn` (n = 1–4). Used for `state.asOf`, variable `asOf`, and magnitude `asOf`.
- **Evidence** — two independent axes:
  - `sourceReliability`: `A` (completely reliable) … `F` (cannot be judged).
  - `contentCredibility`: integer `1` (confirmed) … `6` (cannot be judged).
  - The reference implementation maps the pair to a weight in `[0, 1]`: source weights `A=1.0, B=0.8, C=0.6, D=0.4, E=0.2, F=0`; credibility weights `1=1.0, 2=0.9, 3=0.75, 4=0.55, 5=0.3, 6=0.1`. This mapping is a modelling choice, not a law.

## 3. State (`state.json`)

Required top-level fields: `model`, `version`, `asOf`, `domains`, `variables`. Unknown top-level fields are rejected by the schema.

`domains` is an object mapping domain ids to human-readable descriptions; it must have at least one entry.

Each variable requires:

| Field | Type | Rule |
|---|---|---|
| `id` | string | `^[A-Z][A-Z0-9]*$`, unique |
| `domain` | string | must exist in `domains` |
| `label` | string | non-empty |
| `unit` | string | non-empty; one unit per variable |
| `gate` | boolean | gates are veto conditions, not weighted inputs |
| `value` | number or null | null means direction-only, not zero |
| `range` | `[number, number]` or null | plausible range, not a confidence interval unless stated |
| `asOf` | point in time | when the value was observed |
| `evidence` | evidence | two-axis grade |
| `frequency` | enum | `weekly`, `monthly`, `quarterly`, `annual` |
| `sources` | string[] | may be empty, but every non-synthetic value should have a source |
| `status` | enum | `verified`, `pending_verification`, `retired` |

**Invariants checked by the validator:**

- ids are unique and match the pattern;
- `domain` is declared;
- gate variables are counted separately from weighted variables;
- a variable with `value: null` is reported as pending evidence, not silently treated as zero;
- no duplicate variable ids.

## 4. Events (`events.jsonl`)

Each line is one event. Required fields:

| Field | Type | Rule |
|---|---|---|
| `id` | string | `^EV-\d{8}-\d{3}$` |
| `tEvent` | date | when it happened |
| `tObs` | date | when it was observed |
| `datePrecision` | enum | `day`, `month`, `approx` |
| `domain` | string | must exist in `state.domains` |
| `type` | enum | `statement`, `consult`, `negotiate`, `agree`, `coerce`, `regulate`, `adjudicate`, `invest`, `appoint`, `elect`, `protest`, `disaster`, `discover`, `other` |
| `priority` | enum | `P0`–`P3` |
| `statement` | string | at least 12 characters |
| `actors` | array | at least one `{id, role}` |
| `magnitude` | object | `value` (number/null), `unit`, optional `range`, `asOf` (point in time) |
| `surprise` | number | 0–1 |
| `pathways` | array | see below |
| `halfLifeDays` | integer | at least 1 |
| `reversibility` | number | 0–1 |
| `evidence` | evidence | may include `probability` 0–1 |
| `falsifier` | string | at least 12 characters |
| `source` | array | at least one `{url, title?, retrievedAt?, archive?}` |
| `status` | enum | `active`, `decaying`, `retracted`, `superseded`, `rejected` |

### 4.1 Pathways

Each pathway requires `via`, `to`, `sign`, `lagDays`, `evidence`; `elasticity` and `note` are optional.

- `to` must reference an existing state variable. `via` is the mechanism node.
- `sign` is `+`, `-`, or `±`.
- `lagDays` is a non-negative integer.
- `elasticity` is `null` or a number in `[0, 2]`. It is a modelling claim about magnitude, not a unit conversion.
- A pathway with `sign: "±"` is **undetermined**: it is counted, reported separately, and contributes zero pressure.
- A pathway whose `lagDays` exceeds the event's age at `asOf` is **pending**: it contributes zero and carries `daysUntilActive`.

### 4.2 Rejected events

An event that cannot be mounted uses:

```json
{
  "status": "rejected",
  "rejectionReason": "The claim is about a vendor roadmap, not a variable this model tracks.",
  "pathways": []
}
```

Rules:

- `pathways` must be empty;
- `rejectionReason` is required and at least 20 characters;
- a rejected event is skipped by `decay` and never contributes pressure;
- a non-rejected event must have at least one pathway.

A rejected event is not deleted. It remains evidence that a candidate was considered and why it was excluded. That record is often more useful than silently dropping the item.

### 4.3 Status semantics

- `active` and `decaying` participate in decay.
- `retracted` and `superseded` are skipped by decay.
- `rejected` is skipped by decay and must have no pathways.

## 5. Predictions (`predictions.jsonl`)

Required fields: `id` (`^P-\d{4}-\d{4}$`), `createdAt` (date), `resolvesBy` (date), `question` (≥8 chars), `resolutionCriteria` (≥12 chars), `type` (`binary`, `interval`, `direction`), `status` (`open`, `resolved`, `void`).

Type-specific requirements:

- **binary** — `probability` in `[0, 1]`.
- **interval** — `interval` as `[low, high]` with `low <= high`, and `confidence` in `(0, 1)`.
- **direction** — `direction` in `up`, `down`, `flat`, and `probability` in `[0, 1]`.

Resolution:

```json
{
  "status": "resolved",
  "resolution": {
    "outcome": true,
    "resolvedAt": "2026-09-30",
    "source": "https://example.org/source"
  }
}
```

- Binary outcomes are booleans.
- Interval outcomes are numbers.
- Direction outcomes are `up`, `down`, or `flat`.
- A `void` prediction requires `voidReason`.
- A resolved prediction must not have a missing resolution record.
- `baseline` is optional; when present, `kind` is `base_rate`, `market`, `model`, or `none`, and `value` is a number or null.

## 6. Revisions (`revisions.jsonl`)

Required: `id` (`^REV-\d{4}-\d{4}$`), `date` (date), `kind` (`variable`, `event`, `structure`, `prediction`, `method`), `target`, `change` (object), `reason` (≥12 chars), `lesson` (≥8 chars).

Optional `trigger` can name `events`, `predictions`, and `sources`. Optional `rule` can name an `added` rule and a `validator` id. Optional `approvedBy` names the person who signed the revision.

A revision without a lesson is a warning, not a hard failure: the record is still useful, but it has not yet produced a reusable rule.

## 7. Structure (`structure.json`)

Required: `version`, `asOf` (date), `couplings`, `loops`, `thresholds`, `scenarios`.

- **coupling** — `id`, `from`, `to`, `sign`, `lagDays` as `[min, max]`, `weight` 0–1, evidence.
- **loop** — `id`, `path` (variable ids, at least 2), `polarity` (`reinforcing`, `balancing`, `undetermined`). The validator walks the path, multiplies the signs of the closing edges, and compares the product with the declared polarity. A `±` edge makes the loop `undetermined`.
- **threshold** — `id`, `variable`, `op` (`>`, `>=`, `<`, `<=`, `==`), `value`, `action`, `status` (`armed`, `triggered`, `retired`).
- **scenario** — `id`, `name`, `assumptions` (object of strings), `probability` 0–1, optional `consistency` 0–1 or null.

## 8. Decay and pressure

For an event at age `ageDays` and half-life `halfLifeDays`:

```text
pathwayDecay = 0.5 ^ ((ageDays - lagDays) / halfLifeDays)
pressure      = sign × elasticity × evidenceWeight × (0.5 + 0.5 × surprise) × pathwayDecay
```

where `sign` is `+1` or `-1`; `±` is reported as undetermined with pressure 0. `elasticity` defaults to `0.5` when absent. Pressure is **unitless** and is not comparable across models.

The decay result has the shape:

```ts
{
  asOf: string,
  events: Array<{ id, ageDays, halfLifeDays, decay, pressure, pending, undetermined }>,
  variables: Array<{ id, pressure, contributions: Array<Contribution> }>,
  pending: Contribution[],
  undetermined: Contribution[],
  warnings: string[]
}
```

A contribution has `eventId`, `variable`, `via`, `sign`, `lagDays`, `ageDays`, `effectiveAgeDays`, `daysUntilActive`, `decay`, `pressure`, and `status` (`active`, `pending`, `undetermined`).

## 9. Scoring

- Binary: `Brier = (p - o)^2`; `logLoss = -(o ln p + (1-o) ln(1-p))`, with probabilities clipped to `[1e-15, 1-1e-15]`.
- Interval: `IS = (u - l) + (2/α) max(0, l - y) + (2/α) max(0, y - u)`, where `α = 1 - confidence`.
- Direction: scored as binary against whether the stated direction occurred.
- Skill: `1 - modelScore / baselineScore` for Brier and log loss.
- Uncertainty: mean Brier, mean log loss, Brier skill, log-loss skill, interval score, and coverage carry deterministic bootstrap 95% intervals (2,000 resamples, fixed seeds). Calibration bins carry Wilson intervals.

ECE and binned calibration are marked `insufficientCalibration: true` when fewer than 20 probability forecasts have resolved. This is a warning about interpretation, not a validation failure.

## 10. Compatibility rules (pre-1.0)

- Adding an optional field is a minor change.
- Adding a required field, changing an enum, or changing the meaning of an existing field is a breaking change and requires a major version after 1.0; before 1.0 it requires a minor version and a changelog entry.
- The validator is stricter than the JSON Schema in a few places (calendar validity, cross-references, loop polarity). A file can pass the schema and still fail `validate`; the validator is the contract of record.
- Consumers should ignore unknown optional fields when reading, but must not silently accept unknown required semantics.

## 11. What is intentionally not in the contract

- No ingestion format: events are written by hand or by an external agent.
- No automatic rule execution: `rule` records a lesson, but promoting it to code is a human act.
- No Cross-Impact Balance solver: loop closure and polarity are checked, not full scenario consistency.
- No access control, signatures, or append-only storage: those belong to the deployment, not the data format.
