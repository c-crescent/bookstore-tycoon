# Handoff — Corners, Margins & Pages

*Written 2026-12-11, at the end of M0 week 2. Read this first, then [`README.md`](../README.md), [`GDD.md`](../GDD.md) and [`M0-tech-spec.md`](M0-tech-spec.md).*

## Where things stand

- **Design:** settled across 12 Q&A rounds plus decision 45 (queue patience). [`GDD.md`](../GDD.md) is at version 0.11, and its §20 is the decision log. The decision process is: ask questions with a recommendation and alternatives, then record the outcome as a decision-log row.
- **Balance:** [`balance/scenario1-balance.xlsx`](../balance/scenario1-balance.xlsx) models scenario 1. Average play earns $3,646, which is 1★; tuned play (+10% markup, hire on day 3) earns $4,658, which is 2★. The star goals are $3,000, $4,500 and $6,500. Its JSON sheet produces the numbers in `content/`. **Change numbers in the workbook first, then copy them into the content files.**
- **Code:** the M0 work plan (spec §11) is done through week 2, plus a first version of the week 5 customer tokens.
  - **Working:** content loading and validation, the seeded RNG, the 09:00–21:00 day cycle, arrivals, flow-field navigation, customers walking to a shelf for their want, browsing and leaving, orders and deliveries, running costs, the day report, the worker loop, the Canvas floor and tokens, the debug panels and the headless runner.
  - **Not built yet:** buying, tills and the queue, lost-sale reasons, staff restocking, hit titles on the feature table, impulse buys and hover tooltips.
- **Checks:** type-check, lint and build are clean, and all 23 tests pass. The app has been built but **never opened in a browser**. The first job is `npm run dev` and a look at the floor.
- **Git:** the repo is on branch `main`, with all files staged and **no commit yet**. Git has no user.name or user.email set. Ask the owner which name and email to use before committing. Commit messages need the attribution lines from the session instructions.

## Running it

Node 22+, with npm (pnpm isn't installed on this machine).

```sh
npm install
npm run dev                                       # localhost:5173, add ?seed=2 for another seed
npm test && npm run lint && npm run typecheck && npm run build
npm run sim -- --seed 1 --days 28 --csv out.csv   # one row per day plus a column per hour
```

Seed 1 over 7 days gives 55–104 visitors a day, 10–18 customers in the shop at the peak, and visits of about 46 game minutes. Revenue is 0, because nobody buys yet.

## Map of the code

| Path | Role |
|---|---|
| `src/sim/index.ts` | `createSim`, `step`, `tickOnce` (the system order), commands and `hashState` |
| `src/sim/state.ts` | All state types: plain data, integer cents, ids from a counter |
| `src/sim/nav.ts` | Flow fields: a BFS distance map per fixture (`f:<id>`) plus `exit`, kept on `Sim.nav`, not in the state |
| `src/sim/context.ts` | `SimContext { content, nav }`, passed to systems |
| `src/sim/systems/` | `arrivals` (spawn and want), `customerAI` (phases), `movement`, `deliveries`, `dayEnd` |
| `src/sim/formulas.ts` | `priceFactor`, `foundChance`, arrival rate, prices and discount tiers. Tested, but nothing calls them yet |
| `src/sim/snapshot.ts` | `uiSnapshot` (panels, about 4 Hz) and `renderFrame` (fixture fill and customer tokens) |
| `src/worker/` | The fixed-tick loop (60 ticks per real second at 1×, capped at 1,000 per loop) and the message types |
| `src/render/` | Canvas floor, with colours from `palette.ts` (style B) |
| `src/ui/` | React panels and the Zustand store; `simClient.ts` talks to the worker |
| `content/` | JSON data checked against the zod schemas in `src/content/schemas.ts` |
| `tools/run-sim.ts` | Headless runner |

## Rules to keep

- `src/sim` and `src/content` are deterministic and have no DOM. ESLint forbids `Math.random`, `Date`, `performance.now`, timers and imports from the UI, render or worker code. Their tsconfig has no DOM types.
- All randomness goes through `s.rng`, in the fixed system order. Never call the RNG from snapshots or the UI. Adding RNG calls changes every seed's results, which is expected. No golden hash is stored yet; the determinism test compares two runs against each other.
- Money is integer cents. Time is ticks: 10 ticks per game minute, 600 per game hour.
- Player actions are `Command`s (`src/sim/commands.ts`). They are logged with their tick, so seed + content hash + command log reproduce a session.

## Next: week 3 (spec §5.2–5.4)

1. **Decide, in `customerAI`, phase `decide`:** roll found chance × `baseBuyChance` × `priceFactor` × mood. On success, take a unit from the shelf and add it to the basket at its shelf price and the pool's average cost. On failure, record one lost-sale reason, in this order: `not_stocked` (no matching fixture, which `startSeeking` currently just sends out the door), `out_of_stock`, then `too_pricey` (only when priceFactor < 1).
2. **Tills:** a customer with a basket walks to the till (`f:<till id>` field) and joins `store.tillQueue`. The owner serves them: 20 s + 4 s per item. Patience is in ticks on the customer (`patienceMin` × 10); when it runs out, the customer leaves and the sale is lost with reason `queue`.
3. **Ledger and DayStats:** record revenue, cost of goods, buyers and units, plus the lost-sales table by reason × category. Add it to the Today panel and the runner CSV.
4. Then the check in spec §12.1: compare the runner with the workbook, within about ±15% over 20 seeds (that comparison is week 4, once staff restock).

## Open items and caveats

- **Hits:** they have no hype or stock yet, but 25% of customers want one. They walk to the feature table, which is empty. Week 3 will count them as `out_of_stock`, which drags conversion down compared with the workbook. Either stock hits early (move week 7 work forward) or set the hit share to 0 until hits exist.
- **Not in the workbook:** walking speed (`walkTilesPerMinute` 0.4) and browse time (`browseMinutes` 6–18) are new numbers in `content/balance.json`.
- **Content hash:** this uses FNV-1a, not the SHA-256 the spec describes. That's fine until saves exist.
- **Layout:** compared with the canvas mock-up, the locked shelf became a feature table and the café was left out. The till is next to the door, so its distance from the entrance is 0.
- **Workbook tooling:** the scripts that built the workbook lived in a temporary scratchpad (openpyxl plus the `formulas` library in a venv) and may be gone. LibreOffice isn't installed, so the workbook has no cached values until Excel opens it.
- **Art style reference:** the claude.ai canvas artifact `55a2117f-dd42-4dca-acce-7aa1c7485bbe` (style B is the one in use).
- **Still-open questions:** see spec §12 (customer collisions, hashing cost, hosting for testers).
