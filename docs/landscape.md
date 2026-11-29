# Landscape: who else is doing this?

> Survey date: **2026-11-29**. Metadata read from the GitHub REST API on that date; behaviour read from each project's README. Stars move; treat them as a snapshot, not a ranking.

## Why this survey exists

The author's private research system (LWM) was previously compared with the open-source landscape on 2026-09-17. That survey was honest about its limits: three background research agents failed, most candidates were never opened, and no star counts, licences, or last-update dates were recorded. This document redoes the survey with verifiable metadata and asks one question:

> Is there an open-source project that combines **mandatory event mounting**, **event half-life decay**, and **scored predictions with a revision loop**?

Short answer: **no single project does all three.** The pieces are mature and increasingly well maintained. The glue is missing.

## What was searched

GitHub repository search (sorted by stars) for:

`cross-impact balance scenario` · `integrated assessment model` · `structured analytic techniques` · `forecasting tournament brier` · `horizon scanning weak signals` · `prediction calibration brier` · `event ontology CAMEO` · `falsifiable forecast ledger` · `world model scenario planning`

Candidates whose README looked relevant were fetched and read. This is a **purposive sample**, not a systematic review. Absence of a project here is not evidence that it does not exist.

## The nearest projects

| Project | Stars | Licence | Last update | What it actually does | What it lacks for FWM |
|---|---:|---|---|---|---|
| [iiasa/message_ix](https://github.com/iiasa/message_ix) | 152 | Apache-2.0 | 2026-11-28 | Integrated assessment and energy-systems modelling framework | No event ledger, no decay, no forecast scoring; scenario optimization, not evidence tracking |
| [worlddynamics/WorldDynamics.jl](https://github.com/worlddynamics/WorldDynamics.jl) | 77 | MIT | 2026-11-17 | Julia framework for global integrated assessment models | Same gap: equation-based simulation, not event-sourced judgement |
| [polca/premise](https://github.com/polca/premise) | 193 | BSD-3-Clause | 2026-11-28 | Couples IAM output with life-cycle assessment | Not a world-modelling workflow at all; included for completeness |
| [ag-ross/PyCIB](https://github.com/ag-ross/PyCIB) | 6 | AGPL-3.0 | 2026-11-19 | Cross-Impact Balance analysis: checks whether a scenario is internally consistent | Scenario consistency only; no events, no decay, no scoring |
| [assafkip/investigators-copilot](https://github.com/assafkip/investigators-copilot) | 77 | MIT | 2026-11-24 | OSINT investigation toolkit: evidence capture, A–F source grading, ACH, chain of custody, report writing | Case-centric, not state-centric; no event half-life, no prediction ledger |
| [edisonymy/forecast-scaffold](https://github.com/edisonymy/forecast-scaffold) | 1 | NOASSERTION | 2026-11-24 | Forecast journal for AI agents: exact resolution criteria, Brier score, calibration direction, lessons | Predictions only; no named world state, no events, no decay |
| [Wassimyounes01/sentience-loop](https://github.com/Wassimyounes01/sentience-loop) | 2 | MIT | 2026-09-12 | Perceive → predict → score → surprise → reflect → record loop with an append-only ledger | Agent self-monitoring, not world modelling; no named variables, no half-life |
| [tcballard/brierly](https://github.com/tcballard/brierly) | 2 | MIT | 2026-06-20 | Lightweight calibration tracker for probabilistic forecasts | Scoring only |
| [Ruhallah93/superior-scoring-rules](https://github.com/Ruhallah93/superior-scoring-rules) | 13 | BSD-3-Clause | 2026-11-05 | Analysis of proper scoring rules (Brier, log loss) | Scoring theory only |
| [AnggaConni/HorizonScanning](https://github.com/AnggaConni/HorizonScanning) | 2 | NOASSERTION | 2026-11-12 | Web-based horizon-scanning workspace: signals, evidence, confidence, typed relationships, reports | Signal collection, not a state model; no decay, no scoring |

## Feature matrix

`●` = implemented and central · `◐` = partial or adjacent · `○` = absent

| Feature | FWM | message_ix / WorldDynamics | PyCIB | investigators-copilot | forecast-scaffold | sentience-loop | HorizonScanning |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Named state variables | ● | ● | ◐ | ○ | ○ | ○ | ◐ |
| Event must mount to state | ● | ○ | ○ | ○ | ○ | ○ | ◐ |
| Event half-life decay | ● | ○ | ○ | ○ | ○ | ○ | ○ |
| Falsifier required at write-in | ● | ○ | ○ | ◐ | ● | ● | ◐ |
| Prediction ledger | ● | ○ | ○ | ○ | ● | ● | ○ |
| Brier / interval scoring | ● | ○ | ○ | ○ | ● | ◐ | ○ |
| Revision log → validator rule | ● | ○ | ○ | ○ | ◐ | ◐ | ○ |
| Scenario consistency check | ◐ | ○ | ● | ○ | ○ | ○ | ○ |
| Two-axis evidence grading | ● | ○ | ○ | ● | ○ | ○ | ◐ |

`◐` for FWM's scenario consistency means the validator checks loop closure and polarity, not full Cross-Impact Balance consistency. That is a known gap, not a claim of parity with PyCIB.

## What changed since the 2026-09 survey

The biggest change is that **prediction scoring is becoming a commodity**. In September 2026, a Brier-scored forecast journal was a differentiator. By November, at least three small projects (`forecast-scaffold`, `sentience-loop`, `brierly`) implement a version of it, and `forecast-scaffold` explicitly targets AI agents. A new project whose pitch is "predictions with Brier scores" is no longer novel.

That sharpens FWM's claim. The defensible combination is not scoring alone; it is:

1. **The write-in gate** — an event that cannot be mounted to a named variable is rejected, and a falsifier is mandatory.
2. **Decay** — event influence has a half-life, so the model's memory is finite and explicit.
3. **Revision → rule** — a correction is not just recorded; its lesson is promoted into a check that runs on every future validation.

Scoring is necessary but no longer sufficient. The gap is the **bookkeeping between the event and the forecast**.

## What FWM borrows

| Source | Borrowed idea |
|---|---|
| IAMs (`message_ix`, `WorldDynamics.jl`) | Explicit, named state; scenarios as coherent configurations rather than single-point forecasts |
| Cross-Impact Balance (`PyCIB`) | Scenario consistency as a computable property, not a rhetorical one |
| Intelligence analysis (`investigators-copilot`, ACH) | Evidence grading, chain of custody, competing hypotheses, falsification |
| Forecast ledgers (`forecast-scaffold`, `sentience-loop`, `brierly`) | Resolution criteria, Brier scoring, calibration, lessons |
| Horizon scanning (`HorizonScanning`) | Weak-signal collection and typed relationships between signals |

FWM's contribution is not any one of these. It is the constraint that connects them: **no event without a mount, no mount without a falsifier, no forecast without a score, no correction without a rule.**

## Honest limits of this survey

- GitHub search is not exhaustive; private repositories and non-GitHub projects are invisible.
- Feature classifications are based on READMEs, not on running every project. A `○` means "not described as a core feature", not "definitely absent".
- Star counts are a snapshot and correlate with age and marketing, not quality.
- Licence fields come from GitHub's detector; `NOASSERTION` means the detector could not classify the file, not that the project is unlicensed.
- The author has not used these projects in production. The comparison is architectural, not a benchmark.

## If you know a project that belongs here

Open an issue with the repository URL, the feature it implements, and a retrieval date. Corrections are welcome; the point of a landscape document is to be corrected.
