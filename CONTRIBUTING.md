# Contributing

FWM is a methodology first. The most useful contributions are not more code — they are **cases where the method failed**.

## Good first contributions

- A new example domain (public health, supply chains, elections) under `examples/`.
- A validator rule that catches a mistake the current rules miss.
- A scoring edge case with a reproducible test.
- A correction to `docs/landscape.md` with a verifiable source.

## Changing the schema

1. Open an issue describing the failure the current schema cannot represent.
2. Update the JSON Schema **and** the checks in `tools/lib.mjs`.
3. Add a test to `tests/run.mjs` that fails before the change and passes after.
4. Update `docs/spec.md`, `docs/methodology.md`, and the changelog entry.

## Pull requests

- Run `node tests/run.mjs` and `node tools/fwm.mjs validate --data examples`.
- Keep the diff focused; one concern per PR.
- Do not add dependencies unless the standard library genuinely cannot do the job.

## Evidence standard

Claims about the method's novelty or about other projects must cite a URL and a retrieval date. `docs/landscape.md` is the place for that, not the README. The current landscape review is dated 2026-11-29; update it only with sources you actually opened.