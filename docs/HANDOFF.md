# Handoff — Corners, Margins & Pages

*Written 2026-12-11, updated at the end of M0 week 3. Read this first, then [`README.md`](../README.md), [`GDD.md`](../GDD.md) and [`M0-tech-spec.md`](M0-tech-spec.md).*

## Where things stand

- **Design:** settled across 12 Q&A rounds plus build decisions 45–48 (queue patience, hits in week 3, tester hosting, last orders at closing). [`GDD.md`](../GDD.md) is at version 0.12, and its §20 is the decision log. The decision process is: ask questions with a recommendation and alternatives, then record the outcome as a decision-log row.
- **Balance:** [`balance/scenario1-balance.xlsx`](../balance/scenario1-balance.xlsx) models scenario 1. Average play earns $3,646, which is 1★; tuned play (+10% markup, hire on day 3) earns $4,658, which is 2★. The star goals are $3,000, $4,500 and $6,500. Its JSON sheet produces the numbers in `content/`. **Change numbers in the workbook first, then copy them into the content files.**
- **Code:** the M0 work plan (spec §11) is done through week 3, plus a first version of the week 5 customer tokens and markers.
  - **Working:** content loading and validation, the seeded RNG, the 09:00–21:00 day cycle, arrivals, flow-field navigation, customers walking to a shelf for their want, the buy decision, the till queue with patience and payment, lost-sale reasons, basic hit titles (feature table, ordering, markup), orders and deliveries, a stand-in overnight shelf restock, running costs, the day report, the worker loop, the Canvas floor and tokens, the debug panels and the headless runner.
  - **Not built yet:** staff restocking and hiring, hit hype curves, impulse buys and hover tooltips.
- **Checks:** type-check, lint and build are clean, and all 31 tests pass. The app has been built but **never opened in a browser**. The first job is `npm run dev` and a look at the floor, the markers and the Hits panel.
- **Git:** on `main` at [github.com/c-crescent/bookstore-tycoon](https://github.com/c-crescent/bookstore-tycoon). "Draft #1" (weeks 1–2) was committed and pushed by the owner; week 3 is committed locally and not pushed. Commit only when the owner asks, and never push without being asked. Commit messages need the attribution lines from the session instructions.
- **How week 3 behaves in detail:** the "As built (week 3)" notes in spec §5.2 and §5.4 cover the buy-decision rule (failing the base chance at a fair price is "just looking", not a lost sale), hit pricing, basket returns, the overnight restock stand-in, last orders at closing and the measured numbers.

## Running it

Node 22+, with npm (pnpm isn't installed on this machine).

```sh
npm install
npm run dev                                       # localhost:5173, add ?seed=2 for another seed
npm test && npm run lint && npm run typecheck && npm run build
npm run sim -- --seed 1 --days 28 --csv out.csv   # one row per day plus a column per hour
npm run sim -- --seeds 20                         # 28-day summary averaged over seeds 1–20
npm run sim -- --policy none --markup 0.1         # never reorder; +10% on every category
```

The runner plays with a scripted bot (`tools/bot.ts`): "average" replaces what sold each day and keeps two days of each hit from two days before it is asked for. Over 20 seeds: 2,644 visitors, 0.41 books per visitor, average wait 3–4 game minutes, nobody gives up queueing, and 28-day profit $1,892 (workbook: $3,646, see the caveats).

## Map of the code

| Path | Role |
|---|---|
| `src/sim/index.ts` | `createSim`, `step`, `tickOnce` (the system order), commands and `hashState` |
| `src/sim/state.ts` | All state types: plain data, integer cents, ids from a counter |
| `src/sim/nav.ts` | Flow fields: a BFS distance map per fixture (`f:<id>`) plus `exit`, kept on `Sim.nav`, not in the state |
| `src/sim/context.ts` | `SimContext { content, nav }`, passed to systems |
| `src/sim/systems/` | `arrivals` (spawn and want), `customerAI` (want, seek, the buy decision, lost sales), `movement`, `tills` (queue, patience, payment), `deliveries` (plus the overnight restock stand-in), `dayEnd` (last orders, costs) |
| `src/sim/formulas.ts` | `priceFactor`, `foundChance`, arrival rate, prices and discount tiers |
| `src/sim/snapshot.ts` | `uiSnapshot` (panels, about 4 Hz) and `renderFrame` (fixture fill and customer tokens) |
| `src/worker/` | The fixed-tick loop (60 ticks per real second at 1×, capped at 1,000 per loop) and the message types |
| `src/render/` | Canvas floor, with colours from `palette.ts` (style B) |
| `src/ui/` | React panels and the Zustand store; `simClient.ts` talks to the worker |
| `content/` | JSON data checked against the zod schemas in `src/content/schemas.ts` |
| `tools/run-sim.ts`, `tools/bot.ts` | Headless runner and its scripted players |

## Rules to keep

- `src/sim` and `src/content` are deterministic and have no DOM. ESLint forbids `Math.random`, `Date`, `performance.now`, timers and imports from the UI, render or worker code. Their tsconfig has no DOM types.
- All randomness goes through `s.rng`, in the fixed system order. Never call the RNG from snapshots or the UI. Adding RNG calls changes every seed's results, which is expected. No golden hash is stored yet; the determinism test compares two runs against each other.
- Money is integer cents. Time is ticks: 10 ticks per game minute, 600 per game hour.
- Player actions are `Command`s (`src/sim/commands.ts`). They are logged with their tick, so seed + content hash + command log reproduce a session.

## Next: week 4 (spec §5.5, §11)

1. **Staff restocking** replaces `overnightRestock` in `src/sim/systems/deliveries.ts`. Add a `staffAI` system where the comment sits in `tickOnce`: a stock-role staff member walks from the backroom to the emptiest shelf (below a threshold) and refills it over time. While the owner restocks, nobody is on the till, so restocking and serving should compete. That is the point of the first hire.
2. **Staff hiring:** the M0 start has one paid assistant from day 1 ($84/day). The workbook hires on day 5 and applies a 0.85 "owner alone" factor before that. Either add a hire command and start solo, or change the workbook to match.
3. **Workbook comparison** (spec §12.1): `npm run sim -- --seeds 20` against the workbook's Summary, within ±15% once impulse buys are in. Today the gap is fully explained (see below), so check that it doesn't grow.

## Open items and caveats

- **Profit gap to the workbook** ($1,892 vs $3,646 over 20 seeds). Before hits the sim sells 0.424 books per visitor against the workbook's 0.445 without impulse buys, and out-of-stock losses match the designed 10% miss. The gap is: impulse buys not built (≈ $1,000, week 7), the assistant paid from day 1 (≈ $200 net), the closing cut-off (≈ $330) and two hits sharing one feature table (≈ $300).
- **Open design question: two hits, one feature table.** From day 22 both hits are active, but the table shows one title, so about half of hit wants are lost as out of stock. The workbook models one average hit. Options: start the second hit in a later scenario, give scenario 1 a second feature table, or let a table hold two titles. Not decided.
- **Hit sales count in `unitsByCategory`** of their category, so the bot also reorders category stock for them. That only ties up cash; it doesn't change profit.
- **Tester hosting:** GitHub Pages (decision 47). A Pages site that only invited people can open needs GitHub Enterprise Cloud; otherwise anyone with the URL can open it. Check before week 8 (spec §12.4).
- **Not in the workbook:** walking speed (`walkTilesPerMinute` 0.4) and browse time (`browseMinutes` 6–18) are new numbers in `content/balance.json`.
- **Content hash:** this uses FNV-1a, not the SHA-256 the spec describes. That's fine until saves exist.
- **Layout:** compared with the canvas mock-up, the locked shelf became a feature table and the café was left out. The till is next to the door, so its distance from the entrance is 0.
- **Workbook tooling:** the scripts that built the workbook lived in a temporary scratchpad (openpyxl plus the `formulas` library in a venv) and may be gone. LibreOffice isn't installed, so the workbook has no cached values until Excel opens it.
- **Art style reference:** the claude.ai canvas artifact `55a2117f-dd42-4dca-acce-7aa1c7485bbe` (style B is the one in use).
- **Still-open questions:** see spec §12 (customer collisions, hashing cost, hosting for testers).
