# Scoring

> The point of a track record is not to look good. It is to make the next error cheaper to find.

## Binary predictions

For a probability `p` and outcome `o ∈ {0, 1}`:

```text
Brier = (p − o)²
```

Range: 0 (perfect) to 1 (maximally wrong). A coin flip at `p = 0.5` scores 0.25 on average.

### Skill score

Against a baseline `p_ref` (base rate, market price, or the previous model):

```text
Brier skill score = 1 − mean((p − o)²) / mean((p_ref − o)²)
```

- `> 0`: better than the baseline.
- `= 0`: no better.
- `< 0`: worse than the baseline.

A Brier score without a baseline is hard to interpret. Always record one when a defensible baseline exists.

## Interval predictions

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

The score is not a probability; do not average it with Brier scores. Report it separately.

### Coverage

Also report the fraction of intervals that contained the outcome. An 80% interval should cover about 80% of outcomes over many predictions. With small samples, coverage is noisy; report `n`.

## Direction predictions

A direction prediction says `up`, `down`, or `flat`, with probability `p` that the stated direction occurs. Score it as binary:

```text
Brier = (p − 1{direction occurred})²
```

This makes direction forecasts comparable to binary ones, at the cost of ignoring the size of the move.

## Calibration

Group predictions by forecast probability and compare the mean forecast with the observed frequency:

| Bin | n | Mean forecast | Observed frequency |
|---|---|---|---|
| 0.0–0.2 | … | … | … |
| 0.2–0.4 | … | … | … |
| … | | | |

Perfect calibration means mean forecast ≈ observed frequency in every bin. The reference implementation reports bins only when `n ≥ 5`; below that, it says "insufficient data" rather than inventing a calibration curve.

### Expected calibration error (optional)

```text
ECE = Σ (n_b / n) × |mean_forecast_b − observed_frequency_b|
```

ECE is a summary, not a substitute for the table. It hides which bins are bad.

## What not to do

- **Do not score only resolved predictions you like.** Resolve everything, including voids (with a reason).
- **Do not change a prediction after it resolves.** Append a revision; keep the original.
- **Do not tune to a handful of outcomes.** With `n < 20`, differences in Brier scores are mostly noise.
- **Do not compare interval scores across different confidence levels** without noting the level.
- **Do not treat a good Brier score as proof of a good model.** It may be a good run, a lucky sample, or an easy question set.

## Ledger discipline

The ledger is append-only:

1. Record the prediction before the outcome is known.
2. Record the resolution source and date when it resolves.
3. Let the tool compute the score; do not hand-enter it.
4. If the resolution criterion was ambiguous, record that as a revision and score the prediction as void — do not reinterpret it after seeing the outcome.

The last rule is the hardest and the most important. Post-hoc criterion repair is how forecasters lie to themselves.
