# Corners, Margins & Pages — M0 Technical Spec

*Version 0.5, 2026-12-11. Weeks 1–3 of the work plan (§11) are done in the repository, plus a first version of the Canvas tokens from week 5. Companion to [GDD.md](../GDD.md) §17 and §19. This spec covers the **M0 feel prototype** only. Later milestones extend it rather than replace it.*

---

## 1. Goal and scope

M0 answers one question: **is watching the shop fun for 10 minutes, and does the economy respond to price and stock changes?** (GDD §19.)

| In M0 | Not in M0 (later milestone) |
|---|---|
| One store on a fixed 12×8 grid (the canvas mock-up's layout) | Layout editor (M2) |
| 4 starting categories, pooled stock | Licenses and locked categories (M3) |
| 2–3 hit titles with simple hype curves | Preorders, flops, publisher deals (M2) |
| Customers with segments, one want, impulse buys, lost-sale reasons | Regulars, the café, events (M3) |
| Owner plus 1 staff member on fixed roles (till or stocking) | Hiring, traits, shifts, morale (M1) |
| Ordering genre stock with lead times and discount tiers | Returns, express delivery, markdowns (M1–M2) |
| Category markup sliders | Per-title prices, promotions (M1–M2) |
| Day cycle 09–21, speeds pause/1×/2×/4×, a day-end report | Weather, seasons, trends (M3) |
| Canvas floor in rough style B, debug panels in React | The real UI, saves, string tables (M1–M2) |
| A headless runner and a determinism test | Bot strategies for the balance pass (M4) |

**Exit test** (GDD decision 40): 3–5 testers play for 20 minutes with no help. It passes if most keep playing past 10 minutes by choice and can explain why a sale was lost.

---

## 2. Repository layout

A single package to start with. Folder boundaries and lint rules do the work a monorepo would, and the code can be split into packages later without moving it.

```
corners-margins-pages/
├─ package.json            # npm; scripts below
├─ vite.config.ts
├─ tsconfig.base.json
├─ content/                # data-driven game content (JSON)
│  ├─ categories.json
│  ├─ segments.json
│  ├─ distributors.json
│  ├─ hits.m0.json
│  └─ stores/m0-shop.json  # grid, fixtures, district footfall
├─ src/
│  ├─ sim/                 # PURE TypeScript: no DOM, no Date, no Math.random
│  │  │                    # (tsconfig.sim.json: "lib": ["ES2022"], no DOM types)
│  │  ├─ state.ts          # SimState and entity types
│  │  ├─ rng.ts            # seeded sfc32
│  │  ├─ time.ts
│  │  ├─ commands.ts       # Command union + apply()
│  │  ├─ systems/          # one file per system (see §4)
│  │  ├─ nav.ts            # flow fields on the grid
│  │  ├─ formulas.ts       # price factor, found chance, arrivals
│  │  ├─ snapshot.ts       # state → render/UI snapshots
│  │  └─ index.ts          # createSim(content, seed), step(sim, n)
│  ├─ content/             # zod schemas + loader + validation
│  ├─ worker/sim.worker.ts # owns the sim, runs the clock
│  ├─ render/              # Canvas 2D floor renderer
│  ├─ ui/                  # React debug panels (Zustand store)
│  └─ main.tsx
├─ tools/
│  └─ run-sim.ts           # headless runner (Node, tsx)
└─ tests/
   ├─ sim/*.test.ts        # Vitest
   └─ determinism.test.ts
```

**Rules:**
- `src/sim` must not import from `render`, `ui`, `worker` or any DOM API. ESLint enforces this with `no-restricted-imports`, and its own `tsconfig` leaves out the DOM types, so a `window` slips in as a compile error.
- No `Math.random`, `Date.now` or `performance.now` inside `src/sim`; ESLint `no-restricted-properties` bans them there.
- **Scripts:** `npm run dev`, `npm test`, `npm run sim -- --seed 1 --days 28 --csv out.csv`, `npm run lint`, `npm run typecheck`, `npm run build`. The type-check runs `src/sim` and `src/content` under their own tsconfig with no DOM types.

**Dependencies:** TypeScript, Vite, React, Zustand, zod, Vitest, tsx. No game engine and no UI kit. Debug panels are plain React with a few styles.

---

## 3. Simulation data model

### 3.1 Conventions

- **Money is integer cents** (`type Cents = number`). There are no floats in the ledger, so totals never drift and saves stay exact.
- **Time** is an integer tick counter. 10 ticks = 1 game minute; one day (09:00–21:00) = 7,200 ticks.
- **IDs** are small integers from a counter in the state, never random strings.
- **Entities live in arrays of plain objects** in M0 (150 customers is small). If profiling shows a problem, the hot fields (position, state) move to typed arrays.
- The state is **plain serializable data**: no classes, Maps or functions. Saving a game later is just `JSON.stringify` plus a version.

### 3.2 Core types (abridged)

```ts
type Cents = number;
type Tick = number;
type CategoryId = 'fiction' | 'nonfiction' | 'kids' | 'comics';   // from content in practice
type SegmentId = 'students' | 'families' | 'commuters' | 'bookworms' | 'collectors' | 'tourists';

interface SimState {
  version: 1;
  seed: number;
  rng: RngState;              // 4 × uint32 (sfc32)
  tick: Tick;
  day: number;
  speed: 0 | 1 | 2 | 4;
  nextId: number;
  store: StoreState;
  customers: Customer[];
  staff: Staff[];
  orders: PendingOrder[];
  ledger: Ledger;
  dayStats: DayStats;         // reset at day end, archived in history
  history: DayStats[];
}

interface StoreState {
  grid: Tile[];               // w × h, row-major
  w: number; h: number;
  fixtures: Fixture[];
  pools: Record<CategoryId, StockPool>;   // storage genre stock
  hits: HitTitleState[];
  markup: Record<CategoryId, number>;     // −0.30 … +0.50
  tillQueue: number[];        // customer ids, FIFO
}

interface StockPool { units: number; avgCost: Cents; }   // moving average cost

type Fixture =
  | { id: number; kind: 'shelf'; tiles: number[]; category: CategoryId; units: number; capacity: number }
  | { id: number; kind: 'feature'; tiles: number[]; hitId: number | null; units: number; capacity: number; visibility: number }
  | { id: number; kind: 'till'; tile: number; staffId: number | null }
  | { id: number; kind: 'entrance'; tiles: number[] };

interface HitTitleState {
  id: number; title: string; author: string; category: CategoryId;
  rrp: Cents; cost: Cents;
  storage: number;           // shelf copies live on the feature fixture
  hype: HypeCurve;            // simple piecewise curve in M0
  sold: number;
}

type Want =
  | { kind: 'category'; category: CategoryId }
  | { kind: 'hit'; hitId: number }
  | { kind: 'browse' };

type LostReason = 'out_of_stock' | 'not_found' | 'too_pricey' | 'not_stocked' | 'queue';

interface Customer {
  id: number; segment: SegmentId;
  tile: number; path: number[] | null;   // next tiles to walk
  x: number; y: number;                   // sub-tile position for smooth render
  phase: 'enter' | 'seek' | 'browse' | 'decide' | 'impulse' | 'queue' | 'pay' | 'leave';
  want: Want; wantMet: boolean;
  basket: BasketLine[];
  patience: number;           // ticks before giving up queuing
  mood: number;               // 0..1, starts from segment base
  marker: 'none' | 'browse' | 'happy' | 'unmet' | 'waiting';
  lost?: LostReason;
  phaseUntil: Tick;           // when the current timed action ends
}

interface Staff { id: number; isOwner: boolean; role: 'till' | 'stock'; tile: number; path: number[] | null; task: StaffTask | null; }
```

`Ledger` keeps running totals (revenue, cost of goods, wages, rent) and `DayStats` keeps the day report: visitors, buyers, revenue, profit, units sold by category, **lost sales by reason and by category**, average queue time, and an end-of-day snapshot of stock.

---

## 4. The tick loop

### 4.1 Clock

- The sim advances in **fixed ticks** only. At 1×, 1 game hour = 10 s, so 600 ticks per 10 s = **60 ticks per real second**. At 2× it's 120 a second and at 4× it's 240.
- The worker runs a loop at about 60 Hz with `setTimeout`. It keeps a time accumulator and runs `ticksPerSecond × elapsed` ticks, capped at 1,000 ticks per loop to avoid a "spiral of death" after the tab sleeps. The sim never reads real time itself; the worker tells it how many ticks to run.

### 4.2 System order (per tick)

Each system is a function `(state, ctx) => void` that mutates the state in place. The order is fixed and covered by the determinism test.

1. **commands**: apply queued player commands stamped for this tick.
2. **time**: advance the tick; fire hour and day boundaries.
3. **arrivals**: spawn customers (§5.1).
4. **customerAI**: phase transitions, path requests.
5. **movement**: move customers and staff along paths (fixed speed in tiles per tick).
6. **decisions**: resolve finished browse actions and impulse checks (§5.2, §5.3).
7. **tills**: serve the queue head when a till is staffed; take payment, write to the ledger.
8. **staffAI**: stockers move units from the storage pools to the emptiest shelf of each category.
9. **deliveries**: orders arrive at their due tick, one game hour after ordering; anything ordered while closed or still pending at closing arrives at opening.
10. **dayEnd** (at 21:00): remaining customers leave, wages and rent are charged, `DayStats` is archived, and the sim pauses on the day report.

### 4.3 Navigation

The grid is tiny (96 tiles), so M0 uses **flow fields** rather than A* for each customer: a BFS distance map for each target (each fixture's access tiles, the till queue tail, the entrance), cached and rebuilt only when the layout changes (never in M0). A customer moves to the neighbour tile with the lowest distance. That's O(1) per step and scales to the 150-customer target. Customers don't block each other in M0, but tokens are spread out a little when drawn so they don't overlap.

As built (week 2): the fields live in `src/sim/nav.ts`, on the `Sim` object next to the state rather than in it, because they are derived from the layout and never saved. Customers walk 4-way at `walkTilesPerMinute` (0.4 in `balance.json`, about 2.4 tiles per real second at 1×). Ties between equally good neighbours are broken by customer id, so walkers fan out. A customer goes to the nearest fixture matching their want (browsers pick one at random), stands on an access tile for `browseMinutes` (6–18), then walks out. At footfall 9/h an average visit is about 46 game minutes and 10–18 customers are in the shop at the peak.

**Queue patience was scaled to match (decided 2026-12-11):** at this walking speed a visit takes about 46 game minutes, so the original 3–6 minutes of queue patience was multiplied by 5 (§5.4).

---

## 5. Gameplay formulas (M0 starting values)

All numbers live in `content/*.json`, not in code. The values here come from the scenario 1 balance model, [`balance/scenario1-balance.xlsx`](../balance/scenario1-balance.xlsx). Its **JSON** sheet builds content entries you can copy into the files.

### 5.1 Arrivals

```
customersPerHour = footfall × reputation × hourCurve[h]
footfall (m0-shop)       = 9/h  (≈ 92 visitors on an average day; ~150 on a busy Saturday)
reputation               = 0.4 + 0.8 × score / 100; the score starts at 50 (×0.80), +0.2 per book sold,
                           −0.15 per missed sale, held to 0–100 (the workbook still has +0.015/day up to 1.2)
weekday factor           = Mon 0.8, Tue 0.8, Wed 0.9, Thu 0.95, Fri 1.1, Sat 1.4, Sun 1.15
hourCurve                = 0.5 at 09–10, rising to 1.3 at 12–14 and 17–19, 0.6 at 20–21 (mean ≈ 0.85)
segment on arrival       = weighted pick from the district mix (Students 0.25, Families 0.2, Commuters 0.25, Bookworms 0.25, Collectors 0.05)
```

Arrivals use a Poisson process. Each tick the spawn chance is `rate / ticksPerHour`, rolled with the seeded RNG.

### 5.2 Want, finding, price

- **Want:** category 60%, hit 25% (only while a hit is active, weighted by hype), browse 15%. A category want is picked from the segment's favourite-category weights.
- **Found chance** for a category: `0.95 × min(1, units / (0.3 × capacity))`, where `units` counts every shelf of that genre and grade and `capacity` is one shelf's. A well-stocked genre almost always satisfies; under 30% of a shelf it starts failing. If the customer's shelf has sold out, they take a copy from another. For a hit: 0.95 if it has copies, otherwise 0.
- **Price factor** (GDD §4.4): with `m = price / RRP − 1` and `tol` = the segment's tolerance:

```ts
function priceFactor(m: number, tol: number): number {
  if (m <= 0) return Math.min(1.15, 1 + 0.5 * -m);
  if (m <= tol) return 1;
  const over = (m - tol) / 0.25;
  return over >= 1 ? 0 : (1 - over) ** 2;
}
```

- **Buy chance** = found × **baseBuyChance (0.85)** × priceFactor × staffHelp (1.0 in M0) × moodFactor (≈ 0.95). Rolled once per want. Browsers buy one book with a chance of 0.30. Together with impulse buys, that comes to about **0.5 books per visitor**.
- **Lost-sale reason**, in order: no shelf for that category → `not_stocked`; found roll failed → `not_found` ("couldn't find it") if the shelf is at least 30% full or the hit is on the table, else `out_of_stock`; price roll failed → `too_pricey` (only if priceFactor < 1, otherwise it counts as out of stock); left the queue → `queue`. Each lost sale goes into `DayStats.lost[reason][category]`, and the token shows a red "!" marker as it leaves.

As built (week 3), in `src/sim/systems/customerAI.ts`:

- The decision happens when browsing ends. One uniform roll `u` after the found roll: buy if `u < min(1, fair × pf)` with `fair = baseBuyChance × moodFactor`; `too_pricey` if `pf < 1` and `u < fair` (the customer would have bought at a fair price); otherwise **no lost sale**. Failing the base chance at a fair price is "just looking", not a lost sale, so the "otherwise it counts as out of stock" wording above no longer applies.
- **Hits:** a hit want goes to the nearest feature table with copies of it, else the nearest feature table. If its copies aren't there, the sale is `out_of_stock` when the hit was ever stocked (sold, in storage or on a table), and `not_stocked` otherwise. Hits sell at `RRP × (1 + hit markup)`; the markup is set per hit with `setHitMarkup` (−30% to +50%). Hit orders (`orderHit`) arrive like other orders (one game hour, or at opening). Demand is flat across active hits until week 7.
- **Basket lines** carry the price and unit cost at the moment of taking, so a later price change doesn't touch them. A basket that is put back (queue abandoned, or nobody on the till at closing) returns each copy to its fixture, or to storage when the table now shows another hit.
- **Stand-in restock** (until staff restock in week 4): before opening, shelves are topped up from the storage pools, and each feature table puts its copies back and then shows the hit with the most storage copies, active hits first.
- **Closing time** (GDD decision 48): customers holding books pay on the way out, at no queue cost; anyone still searching leaves empty-handed. Customers arriving in the last ~25 minutes rarely reach a shelf, which costs about 2–3% of sales against the workbook.
- **Measured** (20 seeds, scripted average play, `npm run sim -- --seeds 20`): 0.424 books per visitor before hits (workbook 0.445 without impulse buys), out-of-stock losses 0.084 per visitor (the designed 10% miss on 85% category wants). 28-day profit $1,892 against the workbook's $3,646; the gap is impulse buys (week 7, ≈ $1,000), wages from day 1 (≈ $200 net), two hits sharing one feature table from day 22 (≈ $300) and the closing cut-off (≈ $330).

### 5.3 Impulse buys

As built (week 7): constants are in `balance.json` (`impulse.feature` 0.30, `impulse.shelf` 0.50, `impulse.reach` 2), tuned to the workbook's 0.06 impulse books per visitor; the numbers below were the first guess (0.08 and 0.15). Hype follows `hypeOn` (ramp to the peak day, decay to the tail) and scales the hit share of wants.

On the way to the till, each feature table within 2 tiles of the path gets one roll: `0.08 × visibility × priceFactor`. Browse-only customers also roll against the shelves they pass, with a chance of 0.15. Impulse items are added to the basket.

### 5.4 Tills and the queue

- Service time = 20 s game time + 4 s per item (owner speed 1.0).
- Patience per segment (Commuters 15 game minutes, Families 30, others 25; 5× the first values, to match walking speed, §4.3). When patience runs out, the customer drops the basket, adds lost sales with reason `queue`, and leaves.
- As built (week 3, `src/sim/systems/tills.ts`): queue slots are the walkable tiles nearest the till (up to 16, never the entrance), and each queuer walks straight to their slot. Service starts when the head stands on slot 0 and someone with role `till` is on duty (the owner, in M0). Patience only counts down while queueing. Queue time is measured from joining the line to the start of service. With one till and footfall 9/h the average wait is 3–4 game minutes and nobody gives up.

### 5.5 Ordering and stock

- `placeOrder(category, units, distributorId)`: the unit cost after discount tiers comes from `distributors.json`, the cash is charged at order time, and the stock arrives after the lead time.
- On arrival the pool's average cost updates as `avgCost = (units·avgCost + newUnits·unitCost) / (units + newUnits)`, rounded to whole cents.
- Cost of goods sold uses the pool's average cost at the moment of the sale.

---

## 6. Worker interface

### 6.1 Commands (UI → worker)

```ts
type Command =
  | { t: 'setSpeed'; speed: 0 | 1 | 2 | 4 }
  | { t: 'setMarkup'; category: CategoryId; markup: number }
  | { t: 'placeOrder'; category: CategoryId; units: number; distributorId: string }
  | { t: 'orderHit'; hitId: number; units: number }
  | { t: 'assignStaff'; staffId: number; role: 'till' | 'stock' }
  | { t: 'continueDay' }                     // dismiss the day report
  | { t: 'debug'; op: 'addCash' | 'reseed' | 'stepTicks'; value: number };
```

The worker stamps each command with the tick it is applied on and appends it to a **command log**. Seed + content hash + command log can reproduce any session; "Export repro" in the debug panel downloads it.

### 6.2 Snapshots (worker → UI)

Two channels at different rates:

| Channel | Rate | Format | Contents |
|---|---|---|---|
| **Render frame** | every loop (~60 Hz) | `Float32Array`, **transferred** (no copy) | Per token: id, x, y, kind/segment, marker. Plus per fixture: units / capacity |
| **UI state** | 4 Hz, plus on events | Plain object (structured clone) | Clock, cash, today's stats, stock pools, pending orders, hits, alerts |

The renderer keeps the previous and current render frames and **interpolates** positions by the elapsed time, so movement stays smooth at any speed and through dropped frames.

The worker also sends **one-off events** (`sale`, `lostSale`, `delivery`, `dayEnd`) for floating "+$" text and the day report.

---

## 7. Canvas renderer

- **Tile size:** 48 CSS px (a 12×8 grid = 576×384), scaled to fit the canvas and multiplied by `devicePixelRatio` for crisp lines.
- **Layers:**
  1. **Static layer** on an offscreen canvas: floor, grid inset, walls, entrance. Redrawn only on layout change or resize.
  2. **Fixtures:** shelves as category colours with a fill bar showing units / capacity, feature tables, tills. Redrawn when the snapshot's fill values change.
  3. **Tokens:** circles 60% of a tile in the segment colour with a white outline; staff are dark with a yellow outline; the owner is white with a teal outline and a star (GDD §6.0).
  4. **Markers and floating text:** drawn shapes above tokens (dotted ring, "$", red "!", clock).
- Colours come from one `palette.ts`, using the style B values from the canvas artifact.
- **Hover** over a token or shelf shows a debug tooltip (want, phase, mood, reason; or units, capacity, price).

---

## 8. Debug panels (React)

- **Top bar:** day and time, cash, speed buttons, "Step 1 min".
- **Stock:** each category's storage units, shelf units, average cost, markup slider (with the live price), "Order 50 / 200" buttons.
- **Hits:** title, hype now, copies, sold, "Order 20".
- **Today:** visitors, conversion, revenue, profit, and a **lost-sales table by reason × category**. This is the panel testers should learn from.
- **Day report** modal at 21:00 with the same numbers plus yesterday's for comparison.
- **Dev:** seed, reseed, export repro, add cash, a toggle for token debug labels.

---

## 9. Content and validation

- Every JSON file in `content/` has a **zod schema** in `src/content/`. The loader validates on startup and shows a readable error panel on failure. The same schemas become the mod schemas later (GDD §17.4).
- A content hash (SHA-256 of the JSON files sorted by name) goes into the command log and later into saves.

Example `categories.json` entry:

```json
{ "id": "fiction", "name": "Fiction", "color": "#c8453c", "rrp": 1499, "cost": 899,
  "shelfCapacity": 60, "segmentWeights": { "bookworms": 0.4, "commuters": 0.3, "families": 0.1, "students": 0.2 } }
```

---

## 10. Determinism and testing

- **RNG:** `sfc32` with its 128-bit state stored in `SimState.rng`. One stream for the whole sim, used in the fixed system order. The RNG is never called while building snapshots or in the UI.
- **Iteration order** is always array order by id; no iterating over object keys whose order could change.
- **Determinism test:** run 7 days with seed 1 and a scripted command log, hash the final state (JSON-sorted SHA-256), and compare to a stored golden hash. Run it twice in one process as well, and in both Node and the browser (Playwright), to catch differences between environments.
- **Unit tests:** `priceFactor`, found chance, average cost, discount tiers, queue patience, day-end charges.
- **Headless runner:** `npm run sim -- --seed 1 --days 28 --csv out.csv` writes one row per day (visitors, revenue, profit, lost sales by reason) so the balance spreadsheet can be checked against the sim.
- **Performance check:** a test that runs one week at full speed headless and fails if it takes more than 2 s on CI.

---

## 11. Work plan (about 8 part-time weeks)

| Week | Deliverable |
|---|---|
| 1 | Repo, lint rules, content schemas and loader, RNG, clock, the headless runner printing an empty day |
| 2 | Arrivals, wants, flow fields, movement; the CSV shows visitors per hour |
| 3 | Decisions, price factor, tills and the queue, ledger, lost-sale reasons; **basic hit titles** (stock on the feature table, ordering, flat demand; GDD decision 46); the determinism test goes green |
| 4 | Stock pools, ordering, deliveries, staff stocking, day end. **The headless economy works** |
| 5 | Worker, snapshots, Canvas static layer and tokens with interpolation |
| 6 | Fixture fill bars, markers, floating "+$", hover tooltips; the debug panels |
| 7 | Hit hype curves, impulse buys, the day report, tuning with the runner |
| 8 | Polish for the testers (a one-page "how to play" sheet), run the 3–5 tester sessions, write up the results |

---

## 12. Open technical questions

1. **Checking the sim against the model:** the balance model (§5) gives expected values. In week 4 the headless runner's 28-day CSV should land within about ±15% of the model's daily revenue and profit (seed-averaged over 20 seeds). If it doesn't, find the formula that differs before tuning numbers.
2. **Customer collisions:** none in M0. Do testers find tokens passing through each other distracting? If so, add simple tile reservation in M1.
3. **State hashing cost:** if hashing the full state each day slows the runner down, hash only the ledger and stock.
4. **Hosting the prototype for testers:** decided: **GitHub Pages**, deployed from the repo by a GitHub Actions workflow on each push to `main` (GDD decision 47). Vite needs `base: '/bookstore-tycoon/'`. A site that only invited people can open needs GitHub Enterprise Cloud; on other plans a Pages site is public to anyone with its URL, even when the repo is private. Check the plan before week 8 and decide whether a public but unadvertised URL is acceptable.
