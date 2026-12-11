# Corners, Margins & Pages

A cozy bookshop management game for the browser (and later Steam): buy stock in bulk, set prices, hire staff, buy licenses, and grow one corner shop into a chain.

This repository is at **M0, the feel prototype**. It's a pure TypeScript simulation in a Web Worker, plus a Canvas floor and React debug panels.

## Documents

| File | What it is |
|---|---|
| [`GDD.md`](GDD.md) | Game design document: every design decision, with a decision log (§20) |
| [`docs/HANDOFF.md`](docs/HANDOFF.md) | Where the work stands, how to pick it up, and what is next |
| [`docs/M0-tech-spec.md`](docs/M0-tech-spec.md) | Technical spec for M0: architecture, data model, tick loop, formulas, work plan |
| [`docs/tester-sessions.md`](docs/tester-sessions.md) | The M0 exit test: how to run the tester sessions, the observation sheet and the results template |
| [`balance/scenario1-balance.xlsx`](balance/scenario1-balance.xlsx) | Scenario 1 economy model. Its JSON sheet produces the numbers in `content/` |

## Getting started

Requires Node 22+.

```sh
npm install
npm run dev          # http://localhost:5173 (add ?seed=2 for another seed)
npm test             # Vitest: formulas, RNG, content, determinism
npm run sim -- --seed 1 --days 28 --csv out.csv   # headless run, one row per day
npm run lint
npm run typecheck
npm run build
```

## Layout

```
content/        game data as JSON (validated with zod at startup)
src/sim/        the simulation: pure, deterministic, no DOM (lint and tsconfig enforce it)
src/content/    content schemas and loader
src/worker/     runs the sim on a fixed clock and posts snapshots
src/render/     Canvas 2D floor renderer (style B palette)
src/ui/         React debug panels and the Zustand store
tools/          headless runner
tests/          Vitest
```

## Rules for `src/sim`

- **Deterministic:** use the seeded RNG in `src/sim/rng.ts`. `Math.random`, `Date` and `performance.now` are lint errors in `src/sim`.
- **Money is integer cents.** State is plain serializable data: no classes or Maps.
- **Numbers come from `content/`**, not code. Change them in the balance workbook first, then copy them in.
- **Player actions are commands** (`src/sim/commands.ts`). Seed + content hash + the command log reproduce a session.

## Status

Weeks 1–3 of the work plan in [the spec](docs/M0-tech-spec.md#11-work-plan-about-8-part-time-weeks) are done:

- Done: content and schemas, RNG, clock and day cycle, deliveries and orders, running costs, the day report, worker loop, floor with shelf fill, debug panels, determinism tests.
- Week 2: customers arrive with a want (category, hit or browse), walk by flow field to a matching shelf, browse and leave, drawn as segment-coloured tokens. The headless runner prints visitors per hour, peak occupancy and average visit length (the CSV has a column per hour).
- Week 3: customers decide to buy (found chance × price factor × mood), queue at the till, pay, or give up. Hit titles have stock on the feature table, ordering and a price slider. The Today panel and day report show buyers, books, gross profit, average wait and lost sales by reason × category. The runner has a scripted "average play" bot (`--policy`, `--markup`) and a 20-seed summary (`--seeds 20`).
- Next (week 4): staff restocking replaces the overnight stand-in, then the workbook comparison over 20 seeds.
