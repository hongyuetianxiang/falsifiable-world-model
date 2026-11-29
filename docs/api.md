# API Reference

> Version 0.2.0 · 2026-11-29
>
> This page documents the two supported interfaces: the command line (`tools/fwm.mjs`) and the JavaScript module (`tools/lib.mjs`). Both are reference implementations, not a hosted service.

## 1. Command line

```bash
node tools/fwm.mjs <command> [options]
```

If no command is given, `help` is used. Options may appear before or after the command.

### 1.1 Commands

| Command | Purpose | Writes |
|---|---|---|
| `validate` | Check the five data files against the contract | nothing |
| `decay` | Compute event pressure at a point in time | nothing |
| `score` | Score resolved predictions | nothing |
| `demo` | `validate` + `decay` + `score` in one run | nothing |
| `init [DIR]` | Copy a starter dataset into `DIR` | the five data files |
| `version` | Print the package version | nothing |
| `help` | Print usage | nothing |

`validate`, `decay`, `score`, and `demo` refuse to run when the data is invalid. `decay` and `score` print the validation errors and exit 1 instead of producing a result from bad input.

### 1.2 Options

| Option | Applies to | Meaning |
|---|---|---|
| `--data DIR` | validate, decay, score, demo | Dataset directory. Default: this repository's `examples/`. |
| `--data=DIR` | same | Equivalent form. |
| `--as-of DATE` | decay, demo | Full `YYYY-MM-DD` date. Default: today in the local time zone. Invalid dates are usage errors. |
| `--as-of=DATE` | same | Equivalent form. |
| `--json` | validate, decay, score, demo | Print machine-readable JSON instead of text. |
| `--force` | init | Allow writing into a non-empty directory. |
| `--version`, `-v` | any | Print the version and exit. |
| `--help`, `-h` | any | Print usage and exit. |

A missing value (`--data` with nothing after it) or an unknown option is a usage error, not a silent default.

### 1.3 Exit codes

| Code | Meaning |
|---|---|
| `0` | Success. `validate` found no errors. |
| `1` | Data error: missing files, parse failure, validation failure, or `decay`/`score` refusing invalid data. |
| `2` | Usage error: unknown command or option, missing option value, extra positional argument, invalid `--as-of`. |

Warnings (for example a scenario probability sum other than 1, or ECE with fewer than 20 forecasts) do not change the exit code.

### 1.4 JSON output

`validate --json` prints the validation object:

```json
{
  "ok": true,
  "errors": [],
  "warnings": [],
  "stats": {
    "variables": 9,
    "gates": 1,
    "pending": 1,
    "pendingRatio": 0.111,
    "events": 6,
    "activeEvents": 5,
    "rejectedEvents": 1,
    "predictions": 9,
    "resolved": 6,
    "open": 2,
    "void": 1,
    "revisions": 3,
    "couplings": 7,
    "loops": 2,
    "thresholds": 2,
    "scenarios": 3
  }
}
```

`decay --json` prints the decay object:

```json
{
  "asOf": "2026-11-29",
  "events": [
    {
      "id": "EV-20260710-003",
      "ageDays": 142,
      "halfLifeDays": 270,
      "decay": 0.69,
      "pressure": -0.174,
      "pending": 0,
      "undetermined": 0
    }
  ],
  "variables": [
    {
      "id": "T1",
      "pressure": -0.253,
      "contributions": [
        {
          "eventId": "EV-20260710-003",
          "variable": "T1",
          "via": "T1",
          "sign": "-",
          "lagDays": 30,
          "ageDays": 142,
          "effectiveAgeDays": 112,
          "daysUntilActive": 0,
          "decay": 0.75,
          "pressure": -0.253,
          "status": "active"
        }
      ]
    }
  ],
  "pending": [],
  "undetermined": [],
  "warnings": []
}
```

`score --json` prints the score object:

```json
{
  "results": [
    {
      "id": "P-2026-0003",
      "type": "binary",
      "probability": 0.7,
      "outcome": true,
      "brier": 0.09,
      "logLoss": 0.357
    }
  ],
  "summary": {
    "resolved": 6,
    "nBrier": 5,
    "meanBrier": 0.108,
    "meanBrierCI": { "low": 0.07, "high": 0.146 },
    "meanLogLoss": 0.392,
    "meanLogLossCI": { "low": 0.303, "high": 0.48 },
    "nInterval": 1,
    "meanInterval": 30,
    "meanIntervalCI": null,
    "coverage": 1,
    "coverageCI": [0.207, 1],
    "ece": 0.32,
    "insufficientBrier": false,
    "insufficientInterval": true,
    "insufficientCalibration": true
  },
  "calibration": [
    {
      "lo": 0.6,
      "hi": 0.8,
      "n": 2,
      "meanForecast": 0.65,
      "observed": 1,
      "observedCI": [0.342, 1]
    }
  ],
  "skill": {
    "n": 5,
    "modelBrier": 0.108,
    "baselineBrier": 0.25,
    "brierSkillScore": 0.568,
    "modelLogLoss": 0.392,
    "baselineLogLoss": 0.694,
    "logLossSkillScore": 0.435,
    "bssCI": { "low": 0.416, "high": 0.72 },
    "logLossSkillCI": { "low": 0.308, "high": 0.562 }
  },
  "warnings": []
}
```

Numbers above are illustrative and rounded; run the tool for exact values. `calibration` has one entry per non-empty bin; five bins are used: `[0, 0.2)`, `[0.2, 0.4)`, `[0.4, 0.6)`, `[0.6, 0.8)`, `[0.8, 1]`.

`demo --json` prints one object combining all three:

```json
{ "validation": { ... }, "decay": { ... }, "score": { ... } }
```

### 1.5 `init`

```bash
node tools/fwm.mjs init            # ./fwm-data
node tools/fwm.mjs init my-data    # ./my-data
node tools/fwm.mjs init my-data --force
```

`init` copies `state.json`, `events.jsonl`, `predictions.jsonl`, `revisions.jsonl`, and `structure.json` from `examples/` into the target directory. It refuses a non-empty target unless `--force` is passed. It prints the next command to run.

## 2. JavaScript module

```js
import {
  loadData,
  validateData,
  decayData,
  scoreData,
  logLoss,
  wilsonInterval,
  isValidDate,
  isValidPointInTime,
  EVENT_TYPES,
  RELIABILITY_WEIGHT,
  CREDIBILITY_WEIGHT
} from './tools/lib.mjs';
```

The module has no runtime dependencies beyond Node's `fs` and `path`. Node 18 or newer is required.

### 2.1 `loadData(dir)`

Reads the five files and returns:

```ts
{
  dir: string;            // absolute path
  state: object;          // state.json
  events: Array<{ value: Event; line: number }>;
  predictions: Array<{ value: Prediction; line: number }>;
  revisions: Array<{ value: Revision; line: number }>;
  structure: object;      // structure.json
}
```

Each JSONL row is wrapped so error messages can name the source line. Parse errors throw with `file:line: invalid JSON: ...`. Missing files throw `missing <name> in <dir>`.

### 2.2 `validateData(data)`

Takes the object returned by `loadData` (or the same shape built in memory) and returns:

```ts
{
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    variables: number;
    gates: number;
    pending: number;
    pendingRatio: number;
    events: number;
    activeEvents: number;
    rejectedEvents: number;
    predictions: number;
    resolved: number;
    open: number;
    void: number;
    revisions: number;
    couplings: number;
    loops: number;
    thresholds: number;
    scenarios: number;
  }
}
```

It checks schema-level fields, cross-references, duplicate ids, date validity, gate/coupling warnings, loop polarity, threshold references, scenario probabilities, and revision lessons. It does not mutate `data`.

Example:

```js
import { loadData, validateData } from './tools/lib.mjs';

const data = loadData('./fwm-data');
const result = validateData(data);
if (!result.ok) {
  console.error(result.errors.join('\n'));
  process.exit(1);
}
console.log(result.stats);
```

### 2.3 `decayData(data, asOf)`

`asOf` is a full `YYYY-MM-DD` date. It returns:

```ts
{
  asOf: string;
  events: Array<{
    id: string;
    ageDays: number;
    halfLifeDays: number;
    decay: number;
    pressure: number;
    pending: number;
    undetermined: number;
  }>;
  variables: Array<{
    id: string;
    pressure: number;
    contributions: Contribution[];
  }>;
  pending: Contribution[];
  undetermined: Contribution[];
  warnings: string[];
}
```

`Contribution`:

```ts
{
  eventId: string;
  variable: string;
  via: string;
  sign: '+' | '-' | '±';
  lagDays: number;
  ageDays: number;
  effectiveAgeDays: number;
  daysUntilActive: number;
  decay: number;
  pressure: number;
  status: 'active' | 'pending' | 'undetermined';
}
```

Behavior:

- `retracted`, `superseded`, and `rejected` events are skipped.
- An event dated after `asOf` produces a warning and is skipped.
- A pathway with `lagDays > ageDays` is `pending` with `pressure: 0`.
- A pathway with `sign: '±'` is `undetermined` with `pressure: 0`.
- `pressure` is unitless; do not compare it across models or units.
- Contributions are sorted active first, then by absolute pressure.

### 2.4 `scoreData(data)`

Scores resolved predictions. It returns `results`, `summary`, `calibration`, `skill`, and `warnings`. Each result has `id` and `type` plus type-specific fields:

- binary: `probability`, `outcome`, `brier`, `logLoss`;
- direction: `direction`, `probability`, `outcome`, `hit`, `brier`, `logLoss`;
- interval: `interval`, `confidence`, `outcome`, `intervalScore`, `covered`, `width`, `penaltyBelow`, `penaltyAbove`.

`summary` contains `resolved`, `nBrier`, `meanBrier`, `meanBrierCI`, `meanLogLoss`, `meanLogLossCI`, `nInterval`, `meanInterval`, `meanIntervalCI`, `coverage`, `coverageCI`, `ece`, `insufficientBrier` (<5), `insufficientInterval` (<5), and `insufficientCalibration` (<20).

`skill` is `null` when no resolved binary/direction prediction carries a numeric `baseline.value`. Otherwise it contains `n`, `modelBrier`, `baselineBrier`, `brierSkillScore`, `modelLogLoss`, `baselineLogLoss`, `logLossSkillScore`, `bssCI`, and `logLossSkillCI`.

### 2.5 `logLoss(probability, outcome)`

`outcome` is `0` or `1`. The probability is clipped to `[1e-15, 1 - 1e-15]` before taking the logarithm. Returns a non-negative number.

### 2.6 `wilsonInterval(successes, n, z = 1.96)`

Returns `[low, high]`, a Wilson score interval for a binomial proportion, or `null` when `n` is not a positive integer. `successes` must be between `0` and `n`; callers clamp it before calling. Used for coverage and calibration-bin intervals.

### 2.7 Date helpers

- `isValidDate(s)` — true only for a real `YYYY-MM-DD` calendar date. Rejects `2026-02-31` and `2026-13-01`.
- `isValidPointInTime(s)` — true for a real date, `YYYY-MM`, or `YYYY-Qn`.

### 2.8 Constants

- `EVENT_TYPES` — the 14 allowed event types.
- `RELIABILITY_WEIGHT` — `{ A: 1.0, B: 0.8, C: 0.6, D: 0.4, E: 0.2, F: 0.0 }`.
- `CREDIBILITY_WEIGHT` — `{ 1: 1.0, 2: 0.9, 3: 0.75, 4: 0.55, 5: 0.3, 6: 0.1 }`.

These mappings are modelling choices. If you change them, publish a new model version; do not silently rescore old predictions with new weights.

## 3. Programmatic demo

```js
import { loadData, validateData, decayData, scoreData } from './tools/lib.mjs';

const data = loadData('./examples');
const validation = validateData(data);
if (!validation.ok) throw new Error(validation.errors.join('; '));
const decay = decayData(data, '2026-11-29');
const score = scoreData(data);

console.log(decay.variables.map((v) => [v.id, v.pressure]));
console.log(score.summary.meanBrier, score.summary.meanBrierCI);
```

## 4. Stability

The CLI surface (command names, option names, exit codes) and the exported function names are stable within 0.x; a rename is a minor release with a changelog entry. The shape of returned objects may gain optional fields in a minor release. Consumers should ignore unknown optional fields.

The JSON Schemas are the machine-readable contract; `validateData` is the stricter reference. See [spec.md](spec.md) for the field-level rules.