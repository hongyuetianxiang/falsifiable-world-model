# Scoring

> Version 0.2.0 · 2026-11-29
>
> The point of a track record is not to look good. It is to make the next error cheaper to find. This page describes the reference scorer in `tools/lib.mjs`; the data rules are in [spec.md](spec.md).

## 1. What gets scored

Only predictions with `status: "resolved"` and a `resolution` record are scored. Open predictions are counted but not scored. A void prediction is counted as void and excluded from scores; its `voidReason` is required.

Three prediction types share one ledger:

| Type | Forecast | Outcome | Primary score |
|---|---|---|---|
| Binary | `probability` in [0, 1] | boolean | Brier, log loss |
| Direction | `direction` + `probability` that it occurs | `up`, `down`, `flat` | Brier, log loss |
| Interval | `[low, high]` + `confidence` | number | Interval score, coverage |

## 2. Binary and direction predictions

For a probability `p` and outcome `o ∈ {0, 1}`:

```text
Brier   = (p − o)²
logLoss = −(o ln p + (1 − o) ln(1 − p))
```

Brier range: 0 (perfect) to 1 (maximally wrong). A coin flip at `p = 0.5` scores 0.25 on average.

Log loss is unbounded above and punishes confident errors much harder than Brier. Probabilities are clipped to `[1e-15, 1 − 1e-15]` before the logarithm, so a forecast of exactly 0 or 1 is representable without producing infinity. The clip is a numerical guard, not a licence to make absolute claims.

For direction predictions, `o = 1` when the resolved direction equals the stated direction. The size of the move is ignored; this makes direction forecasts comparable to binary ones, at the cost of losing magnitude.

### Why both scores

Brier is bounded and easy to average; log loss is local and reacts strongly to overconfidence. They usually agree on ranking and disagree on which forecast was worst. Reporting both makes it harder to pick the metric that flatters the model.

## 3. Interval predictions

For a central interval `[l, u]` at confidence `1 − α` (e.g. 80% → α = 0.2) and outcome `y`:

```text
IS = (u − l)
   + (2 / α) × max(0, l − y)
   + (2 / α) × max(0, y − u)
```

Lower is better. The first term rewards narrow intervals; the penalty terms punish misses. The `2/α` multiplier makes the score comparable across confidence levels.

Example: interval `[30, 60]` at 80%, outcome `50`:

```text
IS = (60 − 30) + 0 + 0 = 30
```

Outcome `20`:

```text
IS = 30 + (2 / 0.2) × (30 − 20) = 30 + 100 = 130
```

The score is not a probability; do not average it with Brier scores. Report it separately, and report the confidence level.

### Coverage

Also report the fraction of intervals that contained the outcome. An 80% interval should cover about 80% of outcomes over many predictions. With small samples, coverage is noisy; report `n` and the Wilson interval. One covered interval is not evidence of 100% coverage.

## 4. Skill against a baseline

A raw Brier score is hard to interpret without a reference. For a baseline `p_ref` (base rate, market price, or a previous model):

```text
Brier skill score = 1 − mean((p − o)²) / mean((p_ref − o)²)
```

The same construction applies to log loss:

```text
log-loss skill = 1 − mean(logLoss(p, o)) / mean(logLoss(p_ref, o))
```

- `> 0`: better than the baseline.
- `= 0`: no better.
- `< 0`: worse than the baseline.

Skill is only computed for resolved binary/direction predictions that carry a numeric `baseline.value`. If no prediction has one, `skill` is `null`; the tool does not invent a baseline. A baseline of 0.5 is a weak reference for a question with a known base rate; use the base rate when you have it.

## 5. Calibration

Group probability forecasts into five bins and compare the mean forecast with the observed frequency:

| Bin | Content |
|---|---|
| 0.0–0.2 | `[0, 0.2)` |
| 0.2–0.4 | `[0.2, 0.4)` |
| 0.4–0.6 | `[0.4, 0.6)` |
| 0.6–0.8 | `[0.6, 0.8)` |
| 0.8–1.0 | `[0.8, 1]` |

Perfect calibration means mean forecast ≈ observed frequency in every bin. Each non-empty bin carries `n`, `meanForecast`, `observed`, and a Wilson interval for the observed frequency.

### Expected calibration error

```text
ECE = Σ (n_b / n) × |mean_forecast_b − observed_frequency_b|
```

ECE is a summary, not a substitute for the table. It hides which bins are bad.

The reference implementation reports ECE whenever at least one probability forecast resolved, **but** adds a warning and sets `insufficientCalibration: true` when fewer than 20 resolved probability forecasts exist. ECE on five forecasts is descriptive, not a calibration claim. Report `n` with it.

## 6. Uncertainty

Point estimates on small samples invite false confidence. The scorer adds deterministic uncertainty estimates:

| Quantity | Interval |
|---|---|
| Mean Brier | bootstrap 95%, 2,000 resamples, seed 42 |
| Mean log loss | bootstrap 95%, 2,000 resamples, seed 44 |
| Mean interval score | bootstrap 95%, 2,000 resamples, seed 45 |
| Brier skill | bootstrap 95%, 2,000 resamples, seed 43 |
| Log-loss skill | bootstrap 95%, 2,000 resamples, seed 43 |
| Coverage | Wilson score interval, z = 1.96 |
| Calibration bin observed frequency | Wilson score interval, z = 1.96 |

The bootstrap is deterministic: the same data and seed always produce the same interval. That makes runs reproducible and diffs meaningful. It does not make a small sample representative.

A mean interval is `null` when fewer than two values exist; a skill interval is `null` when fewer than two baseline pairs exist; a Wilson interval is `null` when `n = 0`. These are intentional refusals to fabricate precision.

## 7. Sample-size flags

| Flag | Threshold | Meaning |
|---|---|---|
| `insufficientBrier` | `nBrier < 5` | Too few probability forecasts for a stable mean |
| `insufficientInterval` | `nInterval < 5` | Too few intervals for stable coverage or interval score |
| `insufficientCalibration` | `nBrier < 20` | ECE and binned calibration are indicative only |

These flags are warnings, not validation failures. A model can be valid and still have too little evidence to support a confident claim. Say "five resolved forecasts" rather than "a track record".

## 8. What not to do

- **Do not score only resolved predictions you like.** Resolve everything, including voids (with a reason).
- **Do not change a prediction after it resolves.** Append a revision; keep the original.
- **Do not tune to a handful of outcomes.** With `n < 20`, differences in Brier scores are mostly noise.
- **Do not compare interval scores across different confidence levels** without noting the level.
- **Do not treat a good Brier score as proof of a good model.** It may be a good run, a lucky sample, or an easy question set.
- **Do not report ECE without `n`.** A single number hides the sample size that makes it meaningful.
- **Do not compare mean scores across models with different question sets.** Skill against a common baseline is the safer comparison.

## 9. Ledger discipline

The ledger is append-only:

1. Record the prediction before the outcome is known.
2. Record the resolution source and date when it resolves.
3. Let the tool compute the score; do not hand-enter it.
4. If the resolution criterion was ambiguous, record that as a revision and score the prediction as void — do not reinterpret it after seeing the outcome.
5. If the model changes, record the method change in `revisions.jsonl`; do not rescore old predictions under the new rule.

The last two rules are the hardest and the most important. Post-hoc criterion repair is how forecasters lie to themselves.

## 10. Worked sample

The shipped synthetic dataset resolves six predictions: five probability forecasts (four binary plus one direction) and one interval. At `--as-of 2026-11-29` the reference scorer reports:

```text
Brier n=5 mean .108   bootstrap CI [.070, .146]
log loss n=5 mean .392 bootstrap CI [.303, .480]
interval n=1 mean IS 30 coverage 100% Wilson CI [21%, 100%]
ECE .320 (insufficientCalibration: n<20)
BSS .568  bootstrap CI [.416, .720]
log-loss skill .435 bootstrap CI [.308, .562]
```

These numbers describe the sample, not the world. The interval sample is one, and `meanIntervalCI` is `null` because a bootstrap interval needs at least two values. That is exactly the kind of limitation the scorer is designed to make visible.
