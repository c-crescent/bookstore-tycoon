# Handoff — Corners, Margins & Pages

*Written 2026-12-11, updated 2026-12-12 after M0 week 4 (staff). Read this first, then [`README.md`](../README.md), [`GDD.md`](../GDD.md) and [`M0-tech-spec.md`](M0-tech-spec.md).*

## Where things stand

- **Design:** settled across 12 Q&A rounds plus build decisions 45–48 (queue patience, hits in week 3, tester hosting, last orders at closing). [`GDD.md`](../GDD.md) is at version 0.12, and its §20 is the decision log. The decision process is: ask questions with a recommendation and alternatives, then record the outcome as a decision-log row.
- **Balance:** [`balance/scenario1-balance.xlsx`](../balance/scenario1-balance.xlsx) models scenario 1. Average play earns $3,646, which is 1★; tuned play (+10% markup, hire on day 3) earns $4,658, which is 2★. The workbook's star goals are out of date: London is now judged on sales (see Open items). Its JSON sheet produces the numbers in `content/`. **Change numbers in the workbook first, then copy them into the content files.**
- **Code:** the M0 work plan (spec §11) is done through week 3, plus a first version of the week 5 customer tokens and markers.
  - **Working:** content loading and validation, the seeded RNG, the 09:00–21:00 day cycle, arrivals, flow-field navigation, customers walking to a shelf for their want, the buy decision, the till queue with patience and payment, lost-sale reasons, basic hit titles (feature table, ordering, markup), orders and deliveries, staff restocking and a hire command, running costs, the day report, the worker loop, the Canvas floor and tokens, the debug panels and the headless runner.
  - **Not built yet:** tester polish (week 8) and everything in the GDD beyond M0.
- **Checks:** type-check, lint and build are clean, and all 42 tests pass. The app has been built but **never opened in a browser**. The first job is `npm run dev` and a look at the floor, the markers and the Hits panel.
- **Git:** on `main` at [github.com/c-crescent/bookstore-tycoon](https://github.com/c-crescent/bookstore-tycoon). "Draft #1" (weeks 1–2) was committed and pushed by the owner; week 3 is committed locally and not pushed; week 4 is uncommitted in the working tree. Commit only when the owner asks, and never push without being asked. Commit messages need the attribution lines from the session instructions.
- **How week 3 behaves in detail:** the "As built (week 3)" notes in spec §5.2 and §5.4 cover the buy-decision rule (failing the base chance at a fair price is "just looking", not a lost sale), hit pricing, basket returns, the overnight restock stand-in, last orders at closing and the measured numbers.

## Running it

Node 22+, with npm (pnpm isn't installed on this machine).

```sh
npm install
npm run dev                                       # localhost:5173, add ?seed=2 for another seed
npm test && npm run lint && npm run typecheck && npm run build
npm run sim -- --seed 1 --days 28 --csv out.csv   # one row per day plus a column per hour
npm run sim -- --seeds 20                         # 28-day summary averaged over seeds 1–20
npm run sim -- --policy none --markup 0.1         # never reorder; +10% on every genre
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
| `src/ui/` | `App.tsx` (top bar with the time controls centred and one icon per window, the panels), `Window.tsx` + `windows.ts` (floating windows, hotkeys, dev-only Dev window), `OptionsMenu.tsx` (cog: save, new game, how to play, themes), `Floor.tsx` (canvas that scales to fill the screen), the Zustand store; `simClient.ts` talks to the worker |
| `content/` | JSON data checked against the zod schemas in `src/content/schemas.ts` |
| `tools/run-sim.ts`, `tools/bot.ts` | Headless runner and its scripted players |

## Rules to keep

- `src/sim` and `src/content` are deterministic and have no DOM. ESLint forbids `Math.random`, `Date`, `performance.now`, timers and imports from the UI, render or worker code. Their tsconfig has no DOM types.
- All randomness goes through `s.rng`, in the fixed system order. Never call the RNG from snapshots or the UI. Adding RNG calls changes every seed's results, which is expected. No golden hash is stored yet; the determinism test compares two runs against each other.
- Money is integer cents. Time is ticks: 10 ticks per game minute, 600 per game hour.
- Player actions are `Command`s (`src/sim/commands.ts`). They are logged with their tick, so seed + content hash + command log reproduce a session.

## Week 4 as built

- **Start solo:** the owner is the only staff member (role `till`). The `hire` command adds one assistant (role `stock`, $84/day); a second hire is refused. Solo, the buy chance gets `staffingFactorSolo` (0.85), as in the workbook.
- **`staffAI`** (`src/sim/systems/staffAI.ts`) replaces the overnight restock. A free staff member picks the emptiest shelf or feature table below `restock.belowShare` (now 1, so any shelf that is not full gets topped up), walks there and moves `restock.unitsPerMinute` (4) copies from storage. The owner on the till role helps only while the till queue is empty and pauses when it fills; with the owner on the stock role the till is unstaffed. Both restock numbers are new and not in the workbook. A feature table that is empty takes the best hit (active first, most copies); one that holds a hit keeps refilling it. Nothing restocks overnight any more.
- **UI:** staff tokens are drawn (owner white with teal outline, assistant dark with yellow). A Staff panel has the hire button, a till/restock role switch and what each person is doing; the runner's bot hires on day 5 (`--hire <day>`).
- **Workbook comparison** (20 seeds, average play): hire day 5 gives $2,116 profit and 0.404 books per visitor; hire day 1 gives $1,945. The earlier $1,892 had the assistant from day 1, so the gap is still explained by impulse buys and the other items below.

## Next

1. A first look at the app in a browser (the Staff panel, tokens and interpolation are untested on screen).
2. **Week 5 is done** except that look: the worker, snapshots, cached static layer and tokens were already in, and this week added interpolation. The main thread keeps the last two frames and their arrival times (`prevFrame`, `frameAt` in `src/ui/store.ts`), and `blend` (`src/render/blend.ts`) draws tokens between them, one frame late. New arrivals and jumps over 3 tiles are not smoothed.
3. **Week 6 is built** (also unseen on screen): floating "+$" at the till (the worker sums revenue per loop, so at 4× several sales share one text; off with `prefers-reduced-motion`), hover tooltips (customers: segment, want, phase, mood; fixtures: units, capacity, price) from `tip` strings in the render frame, and a Dev panel (Step 1 min while paused, +$1,000, Export repro as JSON of seed, content hash and command log, Reseed through `?seed=`, token labels). "Step 1 min" is logged as `debug stepTicks` (a repro file records it, but nothing replays a log yet).
4. **Week 7 is built:** hit hype curves, impulse buys, impulse and hit lines in the day report and Today panel, and a "Hype now" column in the Hits panel. Details below.
5. **Week 8 is prepared, not run.** Done: `base: './'` in `vite.config.ts` so the build works under a Pages subpath, a deploy workflow (`.github/workflows/pages.yml`, runs lint, tests and build, then deploys `dist`), a how-to-play sheet (`public/how-to-play.html`, linked as "How to play" in the top bar) and [`tester-sessions.md`](tester-sessions.md) with the session script, observation sheet and results template. **Still to do, by the owner:** the browser pass, pushing `main`, enabling Pages (Settings → Pages → Source: GitHub Actions), deciding whether a public URL is acceptable, running 3–5 sessions and writing `docs/m0-results.md`. Nothing in the workflow has been run; the first run happens on push.

## Week 7 as built

- **Hype** (`hypeOn` in `src/sim/formulas.ts`): 0 before `startDay`, a linear rise to `peak` on `peakDay`, then `decayPerDay` down to a floor of `tail`. The hit share of wants (25%) is scaled by total hype capped at 1.0, and the rest goes to categories. A hit want picks a title weighted by hype.
- **Impulse buys** (`impulseBuys` in `customerAI.ts`): rolled once when browsing ends, for fixtures within `impulse.reach` (2) tiles of the walk to the till. Each feature table with copies gets one roll of `impulse.feature` × visibility × price factor; browsers (want = browse) also roll `impulse.shelf` per passed shelf. `DayStats.impulseUnits` counts them.
- **Tuning:** the spec's 0.08 and 0.15 gave only 0.016 impulse books per visitor (the workbook's `impulsePerVisitor` is 0.06), mostly because the table is empty before the first hit. The values in `content/balance.json` are now feature 0.30, shelf 0.50 and reach 2, which gives 0.055. These are **not in the workbook**; copy them there if the workbook is to stay the source of truth.
- **Workbook comparison** (20 seeds, hire day 5, average play): $3,160 against $3,646 (−13%) and 0.460 books per visitor. Tuned play (`--markup 0.1 --hire 3`): $4,011 against $4,658 (−14%). Both are inside the ±15% in spec §12.1, but both are short, which leaves the closing cut-off and the shared feature table as the likely causes.

## Open items and caveats

- **Buy rate retune (2026-12-12, owner's target).** About 70% of visitors should buy when licenses are kept up to date. `baseBuyChance` 0.55 → 0.85, `staffingFactorSolo` 0.85 → 1 (workbook too), and hit wants mostly pick hits on a feature table (`hitsAsked`, using `otherGenreShare`). Measured with every open license shelved and stocked: 69–73% from level 5, 61–66% on levels 1–4 (queues, with bays open); a stocked level 1 shop on day 1 sells to about 70% at RRP and 62% at +11%. `foundChance` later went 0.9 → 0.95, and shelves of one genre and grade now count as one display. The star goals were **not** changed and are now much easier: the workbook's average play goes from 1★ to 3★.
- **Profit is cash flow (2026-12-12, owner's decision).** A day's profit is revenue less everything spent that day (`dayProfit`, `daySpent` in `src/sim/goals.ts`): books ordered, furniture, licenses, bays, wages, rent, utilities. `cogs` is still recorded but is not part of profit. The day report shows it; the stars do not use it, because growing the shop lowers it for longer than the scenario lasts.
- **Starting cash and stars (2026-12-12, owner's decision).** $5,000 start; London stars for 4-week **sales** of $15,000 / $18,000 / $21,000. The owner wants the tutorial to give a competent player 3★ easily, playing this loop: shelve each genre as it opens (one shelf each) and hire when allowed. Simulated from an empty shop, 50 seeds, median sales: never expanding $17,700; 12 shelves on day 1 $20,800 (40% reach 3★); the loop $22,400–26,900 depending on how much cash it keeps back (96–100% reach 3★). At $5,000 the loop reaches 11–16 shelves by day 28, so it does not keep pace with all 30 genres. The scripts were throwaway, not in `tools/`; check against tester sessions.
- **Reputation (2026-12-12).** A 0–100 score (`balance.reputation`, `moveReputation` and `reputationFootfall` in `src/sim/formulas.ts`): +0.2 per book sold in `pay`, −0.15 per missed sale in `recordLost`, footfall ×0.4 at 0 to ×1.2 at 100. It replaces the daily +0.015 timer. These numbers are **not in the balance workbook**. Over 20 bot seeds, average play reaches about 63 on day 7, 86 on day 14 and 100 by day 28, earning $2,681 (was $2,352); at +10% markup $3,147 (was $3,129). A shop that never reorders falls to 0 by day 28. A well-run shop sitting at 100 has no more room to grow, so revisit the step sizes when tuning.
- **Levels and genres (0.3.0-alpha, 2026-12-12).** XP is the shop's sales in dollars (`store.salesCents`, `src/sim/level.ts`); thresholds and license prices are in `content/levels.json`. Thirty genres (`content/genres.json`) replace the four categories. `s.licenses[genre]` is 0 none, 1 genre (new and used), 2 Hits, 3 Premium. Every genre has a hit in `hits.m0.json`; four also have a collector edition. Still open: the balance workbook still models four categories, and thresholds, prices and starting cash are untested. Level 5 opens hiring (`assistantLevel`), level 10 the 3-tile shelf and 2-tile table. The starter shop shelves the three level 1 genres, and the bot switches itself between till and restock until it can hire (`botTick`). The bot (10 seeds, no expansion, no new genres) reaches a new level every 3–4 days: 5 on day 12, 10 on day 32, 12 on day 42. It averaged $2,352 profit in 28 days, before reputation. Notes below that mention categories or the Used and Basic tiers describe 0.2.
- **UI rework started (2026-12-12).** The floor fills the screen (tile size is fitted to the window; `FloorRenderer.resize(w, h)`), and every control panel lives in a **Manage** drawer with tabs (Build, Licenses, Stock, Hit titles, Staff, Store, Today, Dev; `M` toggles, Esc closes). The shop is a 36×14 **warehouse** (`content/stores/m0-shop.json`): the start shop is bottom-middle (x 12–23), two rows of `street` (pavement and road) run along the bottom, customers appear on the road tiles within a tile of the door (`store.streetTiles`) and walk in, and leave back to them; the rest is `locked` tiles (`#`, not walkable). Five **expansions** (West, East and North bays, then North-west and North-east, which need their two neighbours; `expansions[]`) each give a `rows` patch that overwrites a rectangle (opening the old wall), a cost, a footfall bonus and extra weekly rent, with `requires` for order. They no longer include furniture, and cost about half what they did. **Costs, footfall bonuses and rents are placeholders, not tuned or in the workbook.**
- **Free placement, furniture and licenses (2026-12-12).**
  - **Start:** the shop is empty and closed (`awaitingContinue` is true at tick 0), and the player has `startingCashCents` = the old $8,000 plus what the pre-built shop was worth (furniture $1,315 + used and basic licenses $2,200). Replaying the old shop leaves $3,817, as before. The workbook's start cash is out of date; `balance.json` carries a note.
  - **Furniture** (`content/furniture.json`): 1×1 to 3×1 shelves, 1×1 and 2×1 feature tables, a 2×1 till (max 1), a plant. Capacity is per tile (20 for shelves, 15 for tables), prices are placeholders, and selling refunds 60%. Commands `place`, `move` (free, also turns), `sell`, `setShelf` live in `src/sim/build.ts`. A placement is refused if it overlaps, sits on the door, locked floor or someone, or leaves any piece or person unreachable from the door. After a layout command `flushCommands` rebuilds the nav and calls `rehome` (customers and staff heading for a removed or moved piece pick a new goal; selling the till sends the queue away with books put back). `Sim.layoutVersion` makes the worker resend the layout. Plants are `plant` tiles listed in `store.decor`.
  - **Opening rules** (`openBlockers`): a till, a clear way to it, and a shelf with a licensed line. `continueDay` is refused with the reasons otherwise. Every `continueDay` takes in waiting deliveries and tops up every licensed shelf from storage, emptiest first (feature tables are left to the staff); a shelf placed with no genre (no license yet) stays empty until one is picked; orders placed while closed arrive that morning.
  - **Licenses** (`content/licenses.json`): per category four tiers bought in order, `used` → `basic` → `hits` → `premium` ($150, $400, $600, $900 placeholders). `s.licenses[category]` is how many are owned. New stock needs `basic`, used stock `used`, ordinary hits `hits`, collector editions `premium`. Unlicensed shelves are not walked to (lost as `not_stocked`) and are not restocked; an unlicensed hit is not active.
  - **Used books:** a shelf has a `grade`. Pools, markups and baskets are keyed by stock line (`fiction`, `fiction:used`; `src/sim/lines.ts`). Used copies cost 35% and sell at 50% of new, and each segment has a `usedShare` (chance of choosing a used shelf when the category has both). The bot does not buy used.
  - **Premium:** four collector editions in `hits.m0.json` (`tier: premium`, flat hype 0.3 from day 1, `segmentAffinity` favouring collectors). They share the hits machinery and feature tables. The bot ignores them.
  - **Ready-made shop:** `createStarterSim` (layout in `src/sim/starter.ts`) is only for tests, the bot and `tools/run-sim.ts`. Players always start from an empty shop.
  - **UI:** `BuildPanel`, `LicensesPanel`, a closed-shop strip with the opening checklist, and a day report that can be tucked away to build. The game pauses while the Build tab is open. Ghost, selection and a "U" on used shelves are drawn by the renderer.
  - **Not done:** buying a second till, shelves that hold more than one category, ghost validity beyond floor tiles (the sim has the final say), art beyond style B, and a workbook update for the new start.
- **Earlier heads-up:** significant UI changes were planned once the M0 build is all in (owner's note, 2026-12-12). Today's React panels and Canvas floor are debug-grade by design. Until then, keep UI work thin: logic belongs in `src/sim` and in the snapshot and frame builders (`src/sim/snapshot.ts`), not in `src/ui/App.tsx`, so a UI rewrite doesn't touch the sim. Before starting it, get the owner's direction first, and expect the tester-session results (week 8) to shape it.

- **Profit gap to the workbook** is now −13% (average) and −14% (tuned), inside the ±15% target. What remains: the closing cut-off (≈ $330) and two hits sharing one feature table (≈ $300), plus the impulse numbers above being tuned by hand.
- **Open design question: two hits, one feature table.** From day 22 both hits are active, but the table shows one title, so about half of hit wants are lost as out of stock. The workbook models one average hit. Options: start the second hit in a later scenario, give scenario 1 a second feature table, or let a table hold two titles. Not decided.
- **Hit sales count in `unitsByCategory`** of their category, so the bot also reorders category stock for them. That only ties up cash; it doesn't change profit.
- **Tester hosting:** GitHub Pages (decision 47). A Pages site that only invited people can open needs GitHub Enterprise Cloud; otherwise anyone with the URL can open it. Check before week 8 (spec §12.4).
- **Workbook:** the sim-only settings (restock, impulse chances, walking speed, browse time, hype curves) are now listed on the Inputs sheet from row 72, labelled as reference only; no formula reads them. Recalculated in LibreOffice, the Summary is unchanged ($3,646, 1★, 1,315 units), so the sim comparison stands.
- **Not in the workbook:** walking speed (`walkTilesPerMinute` 0.4) and browse time (`browseMinutes` 6–18) are new numbers in `content/balance.json`.
- **Hashes:** the content hash is SHA-256 (`src/content/sha256.ts`, pure TypeScript, checked against Node's `crypto`). The state hash used in tests stays FNV-1a (cheap, spec §12.3).
- **Layout:** compared with the canvas mock-up, the locked shelf became a feature table and the café was left out. The till is next to the door, so its distance from the entrance is 0.
- **Workbook tooling:** LibreOffice is installed (`soffice --headless --convert-to xlsx` recalculates a copy). The file is saved by openpyxl (venv in a scratchpad, may be gone), so it has no cached values until Excel or LibreOffice opens it; the charts survive.
- **Art style reference:** the claude.ai canvas artifact `55a2117f-dd42-4dca-acce-7aa1c7485bbe` (style B is the one in use).
- **Still-open questions:** see spec §12 (customer collisions, hashing cost, hosting for testers).
