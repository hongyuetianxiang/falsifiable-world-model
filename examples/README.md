# Example model (synthetic)

All values, events, and predictions in this directory are **synthetic**. They exist to exercise the validator, the decay command, and the scorer. Do not cite them as evidence about the real world.

The model is a small "grid capacity × compute supply" system:

- **Tech:** inference price, task horizon, compute supply.
- **Energy:** firm capacity, interconnection queue, industrial power price.
- **Money:** AI data-center capex.
- **Institutions:** permit time, plus a gate for firm power availability.

It contains:

- 9 state variables (1 gate, 1 pending verification);
- 5 events with 11 pathways;
- 9 predictions (2 open, 6 resolved, 1 void);
- 3 revisions;
- 7 couplings, 2 loops, 2 thresholds, 3 scenarios.

Run the demo from the repository root:

```bash
node tools/fwm.mjs demo
```
