# Quickstart

Build a small model in about 30 minutes. You need Node.js 18+ and a text editor.

## 1. Create a dataset

```bash
node tools/fwm.mjs init my-model
```

`init` copies the five starter files from `examples/` into `my-model/`. The example is a synthetic "grid capacity × compute supply" model; replace it with your domain.

If `my-model` already exists and is not empty, `init` refuses to overwrite it. Pass `--force` only when you mean to replace the contents.

```bash
node tools/fwm.mjs validate --data my-model
```

The copied dataset should pass. From here, edit the files and re-run `validate` after each change.

## 2. Name six variables

Edit `my-model/state.json`. Keep the shape:

```json
{
  "id": "T3",
  "domain": "tech",
  "label": "Compute supply index",
  "unit": "index (0–100)",
  "gate": false,
  "value": 62,
  "range": [50, 75],
  "asOf": "2026-11",
  "evidence": { "sourceReliability": "B", "contentCredibility": 3 },
  "frequency": "quarterly",
  "sources": ["https://example.org/source"],
  "status": "verified"
}
```

Rules of thumb:

- Six variables is enough to start. Twenty-four is a later problem.
- One unit per variable. If you need two units, you need two variables.
- If you cannot state a range, use `range: null` and say why in a revision. It is a debt, not a neutral choice.
- Mark anything you have not verified as `pending_verification`. If more than 30% of variables are pending, the validator warns that conclusions must be conditional.
- A gate variable (`gate: true`) is a veto condition, not a weighted input.

## 3. Write three events

Edit `my-model/events.jsonl`, one JSON object per line. Each event needs:

- a source with a URL and retrieval date;
- at least one pathway whose `to` is an existing variable id, or `status: "rejected"` with a reason and no pathways;
- a half-life;
- a falsifier with a date or window.

```json
{
  "id": "EV-20260402-002",
  "tEvent": "2026-04-02",
  "tObs": "2026-04-03",
  "datePrecision": "day",
  "domain": "energy",
  "type": "regulate",
  "priority": "P0",
  "statement": "The regional grid operator delayed 14 transmission projects by 18 months.",
  "actors": [{ "id": "ACT-GRID-OP", "role": "operator" }],
  "magnitude": { "value": 14, "unit": "projects", "range": null, "asOf": "2026-04-02" },
  "surprise": 0.6,
  "pathways": [
    {
      "via": "E2",
      "to": "E1",
      "sign": "-",
      "lagDays": 540,
      "elasticity": 0.1,
      "evidence": { "sourceReliability": "B", "contentCredibility": 2 }
    }
  ],
  "halfLifeDays": 540,
  "reversibility": 0.4,
  "evidence": { "sourceReliability": "B", "contentCredibility": 2, "probability": 0.9 },
  "falsifier": "The operator confirms all 14 projects meet their original in-service dates by 2027-12-31.",
  "source": [
    {
      "url": "https://example.org/grid-delay",
      "title": "Operator announcement",
      "retrievedAt": "2026-04-03",
      "archive": "https://web.archive.org/example"
    }
  ],
  "status": "active",
  "tags": ["transmission"]
}
```

### If the event cannot be mounted

Do not leave it in the file with an empty pathway. Either add the missing variable, or record the rejection:

```json
{
  "id": "EV-20261112-006",
  "tEvent": "2026-11-12",
  "tObs": "2026-11-13",
  "datePrecision": "day",
  "domain": "tech",
  "type": "statement",
  "priority": "P2",
  "statement": "A vendor claimed its roadmap will triple accelerator supply in one year.",
  "actors": [{ "id": "ACT-VENDOR", "role": "vendor" }],
  "magnitude": { "value": 3, "unit": "x announced capacity", "range": null, "asOf": "2026-11-12" },
  "surprise": 0.8,
  "pathways": [],
  "halfLifeDays": 90,
  "reversibility": 1,
  "evidence": { "sourceReliability": "D", "contentCredibility": 4 },
  "falsifier": "The vendor's own delivery schedule shows the capacity online by 2027-11-12.",
  "source": [{ "url": "https://example.org/vendor-roadmap", "retrievedAt": "2026-11-13" }],
  "status": "rejected",
  "rejectionReason": "The claim is about a vendor roadmap, not a variable this model tracks.",
  "tags": ["vendor"]
}
```

The rejection record keeps the candidate visible and makes the judgement reviewable. It does not contribute pressure.

## 4. Write one prediction

Edit `my-model/predictions.jsonl`:

```json
{
  "id": "P-2026-0001",
  "createdAt": "2026-11-01",
  "resolvesBy": "2026-12-31",
  "question": "Will the 2 GW PPA reach financial close by 2026-12-31?",
  "resolutionCriteria": "Financial close announced by the buyer or lender, or reported by two independent wires.",
  "type": "binary",
  "probability": 0.6,
  "baseline": { "kind": "base_rate", "value": 0.5 },
  "status": "open",
  "relatedEvents": ["EV-20260115-001"],
  "tags": ["energy"]
}
```

The resolution criterion must name the source and the date. If you cannot write it, the prediction is not ready.

## 5. Validate, decay, score

```bash
node tools/fwm.mjs validate --data my-model
node tools/fwm.mjs decay    --data my-model --as-of 2026-11-29
node tools/fwm.mjs score    --data my-model
```

All three accept `--json` for machine-readable output. `demo` runs all three in one pass:

```bash
node tools/fwm.mjs demo --data my-model --as-of 2026-11-29
```

Exit codes:

- `0` — success, and `validate` found no errors;
- `1` — data error, parse failure, validation failure, or `decay`/`score` refusing invalid data;
- `2` — usage error, such as an unknown option or an invalid `--as-of` date.

Fix every `FAIL`. Read the warnings; they are the model's open debts. A `PENDING` contribution means the lag has not elapsed; an `undetermined` contribution means the sign is `±`. Neither is the same as "no effect".

## 6. Run the loops

- **Weekly:** add 3–10 events, mount or reject them, recompute pressure.
- **Quarterly:** resolve predictions, score, audit the misses, write revisions.

Put the quarterly run on a calendar. A model that is not run is a document.

## Common mistakes

| Mistake | Fix |
|---|---|
| A variable with two units | Split it into two variables |
| An event mounted to "the economy" | Mount to a named variable or reject it with a reason |
| A rejected event with a pathway | Set `pathways: []`; rejection means no mount |
| A half-life chosen because it sounds reasonable | Write down the persistence claim, then check it next quarter |
| A prediction with a vague resolution | Rewrite the criterion before recording it |
| A revision that only says "updated data" | Add the trigger id and the lesson |
| A loop declared in prose only | Put edges in `structure.json`; run the closure check |
| A `PENDING` or `±` contribution read as zero | Check the status; zero pressure has three different meanings |
| A mean Brier reported without `n` | Report `n` and the bootstrap interval |

## Where to go next

- [methodology.md](methodology.md) — why the five commitments exist.
- [spec.md](spec.md) — the field-level data contract.
- [scoring.md](scoring.md) — Brier, log loss, interval score, calibration, uncertainty.
- [api.md](api.md) — CLI options, exit codes, and JavaScript functions.