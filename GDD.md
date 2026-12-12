# Corners, Margins & Pages — Game Design Document

*Version 0.13, 2026-12-12. Status: core design decided across twelve Q&A rounds, plus decisions made during the M0 build and the world map and ten-scenario campaign (see §20); numbers are starting values for tuning, not final balance.*

---

## 1. One-page summary

**Pitch.** A cozy, real-time bookstore management game for desktop browsers and Steam. You start with one corner shop. You buy stock in bulk, price it, and sell it to the customers you watch moving around a code-drawn floor plan. Profit goes into licenses, shop upgrades, staff and automation, and then into more locations. The game is a scenario campaign: each scenario is a fresh start with its own goal, and finishing scenarios unlocks content for the ones after.

**Decisions so far**

| Area | Decision |
|---|---|
| Time | Real-time day cycle with pause, 1×, 2× and 4× |
| Visuals | Schematic shapes (style B): flat code-drawn tiles and tokens, no bespoke art, no emoji |
| Structure | Scenario campaign of **ten scenarios, one per city on a world map**, unlocked in order. Completing them unlocks licenses, fixtures and store types |
| Scenario length | 1–2 hours |
| Stock | Bulk stock by genre, plus individual fictional hit titles |
| Pricing | Per-item prices for hit titles, per-genre markup for genre stock, several customer segments |
| Staff | Individual staff with stats and traits. At chain scale, a store manager runs each store under a policy you set |
| Licenses | Four kinds: genre licenses, publisher deals, service permits, location permits |
| Competition | No rival AI. The challenge comes from market forces: demand, trends, seasons, rent and events |
| Failure | Bank loans. Bankruptcy ends the scenario |
| Extra systems | Store layout editor, random events, marketing |
| Setting and tone | Cozy modern: present-day fictional towns, warm, gently funny |
| Platforms | Desktop browser first, then a packaged desktop build for Steam, aiming for Steam Deck Verified |
| Business model | Free web version with scenarios 1–3; the full campaign is a paid Steam release |
| Owner | Visible token that works a till or restocks for free early on, then steps back as you hire |
| Shifts | Presets per employee per weekday: Morning, Evening, Full day, Off |
| Theft | None: no shoplifting, no damaged stock |
| Difficulty | One fixed difficulty; the stars are the challenge |
| Languages | English at launch, every string in string tables from day one |
| Scenario editor | Not at launch: an internal JSON workflow first, a player editor and Steam Workshop after launch |
| Tech | TypeScript, React UI, Canvas 2D floor renderer, Electron for Steam (see §17) |

**Design pillars**

1. **Buy smart, sell smarter.** Most decisions come down to what to stock, how much of it, and at what price. Bulk discounts, release-day hype and the risk of overstock keep those decisions interesting.
2. **The shop breathes.** You can see the simulation: customers browse, queue and leave unhappy when a shelf is empty. Every number in the panels has a visible cause on the floor.
3. **From counter to chain.** At the start you do everything yourself. Progress means handing each job to staff, then to systems, then to managers.
4. **Readable at a glance.** Flat shapes, strong colour coding and clear icons. The game is a pleasure to look at because it is clear, not because of illustrations.

---

## 2. Core loops

| Loop | Length | What the player does |
|---|---|---|
| **Moment** | seconds | Watch the floor, react to alerts (empty shelf, long queue, upset customer), drag a staff member to a task, adjust a price |
| **Day** | ~2 min at 1× | Open the shop, sell, close. Overnight: wages and costs are paid, the day report appears |
| **Week** | ~15 min | Place bulk orders, hire and fire, buy upgrades, run marketing, react to the weekly trend report, pay rent |
| **Scenario** | 1–2 h | Grow from one shop to the goal: profit, reputation, number of stores, or a scenario-specific target |
| **Campaign** | 10–20 h | Clear scenarios, earn stars, unlock content that changes how later scenarios play |

**Moment-to-moment example.** A new title, *The Lighthouse Keeper's Cat*, launches on Friday. You preordered 60 copies at a bulk discount and put them on the front table. By 11:00 the queue reaches the door, so you move your stocker onto the second till. At 15:00 the pile is down to 8, and you choose between an express reorder at a worse price and letting it sell out to protect your margin.

---

## 3. Time and the day cycle

- **Opening hours:** 09:00–21:00 by default, adjustable per store (licenses and staff costs make longer hours a trade-off).
- **Speed:** 1 in-game hour = 10 real seconds at 1×, so the open day lasts about 2 minutes. Speeds are pause, 1×, 2× and 4×. Pause is always allowed and every action works while paused.
- **Overnight phase:** instant. Deliveries are booked in, wages and running costs are paid, events roll, and a day report card appears that can be dismissed.
- **Calendar:** 7-day weeks and 4-week months. Seasons drive demand (§10).
- **Scenario length:** 6–12 in-game weeks. At a typical mix of 2× and 4× that is 60–120 real minutes.
- **Auto-pause** (toggleable) on: bankruptcy warning, an event that needs a choice, a goal reached, a staff resignation.

---

## 4. Stock: genres and hit titles

### 4.1 Genre stock (the bulk of the store)

Every store sells **genres**. There are no broader categories: each genre has its own shelf colour, short shelf label, wholesale cost, recommended retail price (RRP) and demand by segment (later, a seasonal curve). A shop opens with no licenses and buys each genre separately once its level (§4.1.1) allows it.

| Shop level | Opens | Genre license |
|---|---|---|
| 1 | Crime & Mystery, Romance, Thriller | $200 |
| 2 | Children's, Biography & Memoir, Fantasy | $250 |
| 3 | Comics & Graphic Novels, History, Food & Drink (and Hits) | $300 |
| 4 | Politics, Science Fiction, Young Adult | $350 |
| 5 | **Hiring an assistant** | — |
| 6 | Classics, Self-Help, Travel (and Premium) | $400 |
| 7 | Horror, Historical Fiction, Adventure | $450 |
| 8 | True Crime, Popular Science, Literary Fiction | $500 |
| 9 | Paranormal, Philosophy, Health & Wellbeing | $550 |
| 10 | **3-tile shelf, 2-tile feature table** | — |
| 11 | Business & Money, Dystopian, Western | $600 |
| 12 | Short Stories, Poetry & Drama, Art & Design | $700 |

Later scenarios may add special lines that are licensed the same way: textbooks, rare and antiquarian books, stationery and gifts, board games and puzzles.

#### 4.1.1 Shop level

Each shop earns **1 XP per $1 of sales** and keeps its own total. There are twelve levels, at 0, 600, 1,500, 2,700, 4,200, 6,000, 8,200, 10,800, 13,800, 17,200, 21,000 and 25,500 XP. A level makes things available to buy or hire; it gives nothing free. The numbers are placeholders for play-testing and live in `content/levels.json`.

**Stock is a hybrid of pooled and per-title tracking:**

- **Genre stock is pooled.** Each genre is one pool of countable "copies" with a running **average unit cost** (each delivery updates the average). A shelf holds N copies of one genre; customers "find a book they like" with a chance based on how full the shelf is (and, later, how varied the store's range is).
- **Hit titles are tracked one by one.** Each has its own stock on shelves and in storage, its own price, hype and preorders. This is what makes goals like "sell 500 copies of a launch title" possible.

This keeps ordering, the simulation and the UI light while hits still feel special.

### 4.2 Hit titles

Hit titles are individual, procedurally generated fictional books, for example *The Lighthouse Keeper's Cat* by Mabel Quill (Fiction). Each one has:

- **Genre**, **RRP** and **wholesale price**, which publisher deals can improve.
- **Hype curve:** an announcement, a preorder window, a launch spike, a decay, then a long tail. Some titles are *sleepers* whose spike comes late, triggered by an event (a film adaptation, a viral post).
- **Hype level** (1–5 stars) shown before release. The forecast is deliberately imperfect, and a staff member with high Knowledge sharpens it.
- **Flops:** about 10% of hyped titles (3+ stars) underperform, selling 30–60% of the forecast. A flop is always **foreshadowed** before launch: an "early reviews are mixed" news item, a delayed release, or a Bibliophile staff member's warning. Return credit (§4.3) softens the loss. Flops make preorder size a real decision without feeling unfair.
- **Exclusives:** some titles can only be ordered through a particular publisher deal.

Hit titles go on **feature tables** or **end caps**, which are fixtures with a high visibility multiplier. They carry the biggest wins and the biggest risks (overstock).

About 3–6 hit titles are announced each in-game week. Names come from two sources:

- **Hand-written pool** (about 150 titles with their authors): used for big hits (4–5 star hype), event titles and scenario set pieces, where the player notices quality and jokes.
- **Template generator** for everyday releases ("The [Adjective] [Noun]", "[Name]'s [Noun]", and so on), with word lists per genre and a cozy, gently punny tone.

A used-name list per save prevents repeats within one scenario.

### 4.3 Buying in bulk

- **Distributors** (fictional) sell genre stock. Each has a lead time (overnight to 3 days), a minimum order and quantity discount tiers. Example: 0% under 50 units, 8% from 50, 15% from 200, 22% from 1,000.
- **Publishers** sell hit titles: preorders before release, restocks after. Preorders get the best price; restocks after launch cost more and take longer.
- **Express delivery** costs +30% and arrives at noon the same day.
- **Returns:** as in the real book trade, unsold stock can be sent back for a partial credit (default 50%, better with publisher deals). This is the overstock safety valve.
- **Storage:** stock that doesn't fit on the shelves goes into **storage**, which has a capacity. Stockers move it from there to the shelves.
- **Markdowns:** stock that has sat on a shelf for more than 8 weeks is flagged, and the player can discount it or send it back.

### 4.4 Pricing

- **Per-genre markup**, typed as a percentage or a shelf price: −30% to +50% of RRP.
- **Per-title price** for hit titles, which overrides the genre markup.
- **Promotions:** "3 for 2", "20% off Comics this weekend" and similar, scheduled from the Marketing panel.
- Customers judge price with a **reference price and a tolerance**. The reference is the RRP. Each segment accepts a markup up to its **tolerance** with no penalty. Above it, the chance to buy falls off smoothly to zero, and below RRP there is a small bonus (capped).

| Segment | Tolerance (markup over RRP before the chance to buy falls) |
|---|---|
| Students | +5% |
| Families | +10% |
| Bookworms | +15% |
| Commuters | +20% |
| Tourists | +25% |
| Collectors | +40% |

  - **Falloff:** price factor = 1 within the tolerance, then (1 − (markup − tolerance) / 0.25)², reaching 0 at 25 points above the tolerance. Below RRP: factor = 1 + 0.5 × discount, capped at 1.15.
  - The tooltip explains this in plain words, for example "Too pricey for Students (+12% vs. their +5% limit)".

---

## 5. Customers

### 5.1 Segments

| Segment | Price sensitivity | Favourite categories | Peak times | Quirks |
|---|---|---|---|---|
| Students | High | Comics, Textbooks, Board games | Afternoons, term start | Use the café to study and stay long |
| Families | Medium | Children's, Board games | Weekends, holidays | Arrive in groups; need wide aisles |
| Commuters | Low | Non-fiction, Fiction | 08–10, 17–19 | Little patience; quick purchases |
| Bookworms | Medium | Fiction, Non-fiction, hit titles | Any time | Browse for a long time; care about variety and staff knowledge |
| Collectors | Very low | Rare, Comics | Weekdays | Rare visits, big baskets |
| Tourists | Low | Gifts, local-interest Non-fiction | Summer, weekends | Only at central, airport and mall locations |

A location's **segment mix** is set by its district (§9).

### 5.2 Customer flow (agent simulation)

1. **Arrival:** traffic = district footfall × reputation × marketing × time of day × season.
2. **Intent:** each customer arrives with **one want**, drawn from their segment's weights: a **genre** (about 60%; about nine in ten of these are for genres the shop carries, the rest for others its level has opened), a **specific hit title** (about 25%, only while a hit is active; like genres, mostly one on a feature table), or **just browsing** (about 15%). After the want is met or given up, there is an **impulse-buy** check at each feature table, end cap or till display they pass (base 8% × the fixture's visibility; gifts and stationery at the till count as impulse items).
3. **Browsing:** they walk the floor (A* on the tile grid) to the shelves that match their want, then to others by attraction (visibility, ambience).
4. **Decision:** chance to buy = found chance (from shelf fullness) × base buy chance (0.85) × price factor (§4.4) × staff help (booksellers raise it) × mood. A failed want is recorded as a **lost sale with one reason**: *out of stock*, *too pricey*, *couldn't find it* (no shelf for that genre), or *gave up queuing*. The day report counts lost sales by reason, which is the main feedback players learn from.
5. **Queue and pay:** till speed depends on staff Speed or on self-checkout.
6. **Leave:** a satisfaction score goes into the store's **reputation**.

**Satisfaction factors:** found what they wanted, price fairness, queue time, crowding, cleanliness, ambience score, staff interaction.

**Visual feedback** in style B: customer tokens are coloured by segment. A small status marker above a token shows its state (a dotted ring for browsing, a "$" for happy, a red "!" for an unmet want, a clock for a long queue). These are drawn shapes, not emoji.

### 5.3 Regulars

Most customers are anonymous tokens. Each store also has **5–10 named regulars** (for example "Mr. Okafor, retired teacher, loves history"):

- They visit often (1–3 times a week) and have a favourite category or two and a price sensitivity.
- They show as a normal segment token with a small dot, and hovering over one shows their name and tastes.
- They **comment on changes** in short lines in the alerts feed: "Where did the poetry shelf go?", "The new reading chairs are lovely!", "Prices are up again…". This makes the effect of your decisions personal and readable.
- A regular who stays unhappy for 2+ weeks stops coming, and a new one eventually takes their place. Happy regulars give a small reputation bonus.
- Regulars are generated per store from per-district templates. They're stored in the save, but cost very little.

### 5.4 Reputation

- A per-store score from 0 to 100, moved by a rolling average of satisfaction.
- *As built so far:* there is no satisfaction score yet, so each book sold raises reputation and each missed sale lowers it.
- Reputation affects traffic and unlocks things: some publisher deals and location permits require a minimum reputation.
- A chain-wide **brand** score is the weighted average across stores and affects how fast new stores ramp up.

---

## 6. Staff

### 6.0 The owner

The player's owner appears on the floor as a distinct staff token: the same rounded square as other staff, but with a white fill, a thick teal `#1f8a8a` outline and a small star glyph. They can work a till or restock with average stats and no wage, which gives the first days something to do and teaches each role before you hire for it. The owner tires like other staff, so they can't cover a whole store for long. As soon as the second employee is hired, a prompt suggests moving the owner "to the office". They then stay off the floor unless you drag them back. In later scenarios the owner is optional help, never a requirement.

### 6.1 Individuals (early game and the store you are viewing)

Each employee is a named, generated person with:

- **Role:** Cashier, Stocker, Bookseller (floor help, upsells), Barista (needs the café permit), Event host (needs the events permit), Store manager (§6.3).
- **Stats from 1 to 5:** Speed, Service, Knowledge, Reliability. Knowledge can carry a **genre specialty** (for example "Comics +2").
- **One or two traits:** *Night Owl* (+Speed after 17:00), *Chatterbox* (+Service, −Speed), *Bibliophile* (+Knowledge, sharper hype forecasts), *Organised* (+stocking efficiency), *Nervous* (−Service when the store is crowded), *Mentor* (raises nearby colleagues' XP), and so on. About 12 traits at launch, with more in post-launch updates.
- **Wage**, set by stats and asked for at hire, with raises on level-up.
- **Morale**, affected by wage against market rate, workload, breaks and the staff room upgrade. Low morale lowers stats and eventually leads to a resignation.
- **Fatigue**, built up over long shifts.
- **Shifts:** each employee has one preset per weekday: Morning (09–15), Evening (15–21), Full day or Off. You set them in a compact 7-toggle row on the Staff panel. Gaps in coverage show as a warning on the timeline, and the store manager fills them automatically at chain scale. Full days cost more fatigue; a sixth working day in a row costs morale.
- **XP and levels:** staff level up stats by working their role. Training courses (in the Staff panel) cost money and time off the floor.

**Hiring:** a pool of 3–5 candidates refreshes weekly. A *recruitment agency* upgrade gives bigger pools and lets you filter by trait.

**Control:** staff follow role AI by default. You can drag a staff token onto a till or shelf to give an override for the rest of the shift.

### 6.2 Labour budget

The weekly wage bill is often the largest cost after rent. Hiring too early is the classic beginner's mistake, and the day report says so plainly ("Payroll was 48% of revenue today").

### 6.3 Store managers (chain scale)

When you own two or more stores, you can hire a **store manager** for any store. A manager:

- Runs the store under a **policy** you set: reorder thresholds per category, pricing strategy (Value / Balanced / Premium), a **weekly budget** and opening hours.
- **Decides on their own, within the budget:** reorders and hit-title restocks, shifts and hiring/firing to the staffing budget, prices within the chosen strategy, and promotions.
- **Never decides alone:** loans, licenses and permits, expansions, fixtures and layout changes. Managers send these to your **inbox** as suggestions with a short reason ("Comics sell out every Saturday; an island shelf would pay back in 5 weeks"), which you approve or decline with one click.
- Has their own stats (Planning, Leadership, Thrift) and traits that decide how well the policy is carried out.
- Runs the store even while you are looking at another one.

You can still drop into any store and manage it directly. Your manual changes override the policy for that week.

---

## 7. Licenses

Licenses are the main way to unlock new options. Each one has an upfront cost, possibly a weekly fee, and requirements.

### 7.1 Genre licenses

Stock a genre (§4.1). One license covers new and used books. Each genre can then add **Hits** (shop level 3) and, where it has a collector edition, **Premium** (level 6).

### 7.2 Publisher deals

Contracts with fictional publishers such as Harbourlight Press, Little Acorn Books and Ironquill Comics.

- **Tiers:** Bronze → Silver → Gold, earned by **purchase volume** and **reputation**.
- **Benefits:** better wholesale prices (−5% / −10% / −15%), better return credit, early preorder windows, **exclusive titles**, and author signing events.
- **Obligations:** a minimum yearly purchase volume. If you fall short you drop a tier.

### 7.3 Service permits

| Permit | Unlocks | Notes |
|---|---|---|
| Café | Café counter and tables, Barista role | High margin; longer stays raise basket size but take floor space |
| Events | Author signings, book clubs, children's story time | Traffic spikes; needs an event space fixture |
| Used-book buyback | Customers sell books to you; a secondhand shelf | **Fixed offer:** one buy price per book (set in the Pricing panel) and one resale price for the secondhand shelf. A higher buy price attracts more sellers. Cheap stock and a high margin, with no quality grades or haggling |
| Extended hours | Opening 07:00–23:00 | Commuter and student traffic; higher wages |
| Loyalty scheme | Loyalty cards (§11) | Repeat-visit bonus |

#### The café (light menu)

- **Menu:** 3–5 items at launch (Coffee, Tea, Pastry, Cold drink, and a seasonal special), each with its own price. Customers judge café prices against a reference price, as they do with books against RRP.
- **Stock:** a single **café supplies** stock, ordered like a genre in bulk. Each sale uses a fixed number of units per item. If supplies run out, the café closes until the next delivery.
- **Staff:** Baristas serve the counter; their Speed sets queue length and their Service sets satisfaction.
- **Effect on the shop:** seated customers stay longer, which raises their book basket size (Bookworms and Students most). Tables take floor space that could hold shelves, which is the key trade-off.
- **Seasonal special:** one slot changes each season (iced drinks in summer, hot chocolate in winter) and gets a demand boost.

#### Events (small planning card)

Hosting an author signing, book club or children's story time opens one **planning card**:

1. **Date:** choose a day in the next 1–3 weeks. Weekends draw bigger crowds and need more staff.
2. **Marketing level:** None / Local / Big push, each with a cost. This scales turnout.
3. **Stock:** how many copies of the author's titles to order for the event, with the usual preorder pricing.
4. **Forecast:** expected turnout and sales as a range, sharpened by an Event host's Knowledge.

On the day, turnout arrives as a traffic spike on the floor, gathering at the event stage. Unsold event stock can be returned on the normal terms.

### 7.4 Location permits

Some districts need a permit before you can open there: **Mall** (requires brand ≥ 50), **University campus** (requires the Textbooks license), **Airport** (requires brand ≥ 70 and 3 stores), **Historic quarter** (requires the Rare & antiquarian license).

---

## 8. Shop upgrades and the layout editor

### 8.1 The grid

- Each store is a tile grid. A starter corner shop is 12×8, matching the mock-up. Larger units are up to 32×20.
- Walls, the entrance and fixed pillars come with each unit. Everything else is placed by the player.

### 8.2 Fixtures

| Fixture | Size | Effect |
|---|---|---|
| Wall shelf | 1×1 (against a wall) | Holds genre stock; cheap |
| Island shelf | 2×1 | Holds genre stock; visible from both sides |
| Feature table | 2×2 | Hit titles; ×2 visibility |
| End cap | 1×1 at the end of an island | Hit titles or promotions; ×1.5 visibility |
| Till | 2×1 | One checkout point; needs a cashier |
| Self-checkout | 1×1 | No staff; slower than a staffed till; some segments (Bookworms) dislike it |
| Café counter / table | 2×1 / 1×1 | Café permit |
| Reading chair | 1×1 | Ambience +; Bookworms stay longer |
| Plant / lamp / rug | 1×1 | Ambience + |
| Kids' corner | 3×3 | Families' satisfaction ++ |
| Event stage | 3×2 | Events permit |
| Storage door | — | Storage capacity upgrades |

Fixtures come in **tiers** (Basic → Oak → Designer). Higher tiers hold more stock, add ambience and cost more.

### 8.3 Layout effects

- **Pathing:** aisles narrower than two tiles slow movement and cause crowding.
- **Visibility:** shelves facing the entrance get more browsing.
- **Adjacency bonuses (small):** Children's next to the kids' corner, Stationery within 3 tiles of a till, the café next to reading chairs.
- **Ambience score:** the sum of decor and fixture tier, minus clutter. It affects satisfaction and dwell time.

### 8.4 Building upgrades

- **Expand into the neighbouring unit:** knock through a wall to add floor space. This is a big cost and closes the store for a day.
- **Upper floor:** a second grid joined by stairs. Floors are shown one at a time with **floor tabs** above the canvas. Stair tiles show how many tokens are on their way up or down, and alerts on the hidden floor put a badge on its tab. This keeps the grid large and readable at 1280×720.
- **Storage extension, staff room** (morale), **air conditioning** (summer comfort).

The layout editor works while paused or live. Moving a stocked shelf costs a small restocking fee.

---

## 9. Locations and chain growth

### 9.1 The city map

Each scenario has a **city map** (not to be confused with the **world map** that picks the scenario, §14.5): a schematic district map in style B, with districts drawn as flat polygons. It is a **location picker only**: you open it to look at districts and lease a vacant unit. It doesn't show live store status; that lives in the chain dashboard (§9.3), which is a table. Each district has:

- **Rent** per tile per week
- **Footfall** curve by time of day and season
- **Segment mix**
- **Available units** (sizes 12×8 to 32×20); a vacant unit appears now and then
- **Permit requirement**, if any

Example districts: High Street, University Quarter, Suburbs, Mall, Station, Old Town, Airport.

### 9.2 Store types (unlocked through the campaign)

| Type | Typical size | Strengths |
|---|---|---|
| Corner shop | 12×8 | Cheap; good for learning |
| Campus store | 16×10 | Students, Textbooks |
| Mall store | 20×12 | High footfall, high rent |
| Station kiosk | 8×6 | Commuters, impulse buys, no café |
| Flagship | 32×20 + upper floor | Events, café, ambience, brand boost |

### 9.3 Chain systems

- **Chain dashboard:** every store's revenue, profit, reputation and alerts on one screen.
- **Central purchasing** (an upgrade): pools orders across stores to reach higher discount tiers.
- **Warehouse** (an upgrade): shared storage stock and transfers between stores.
- **Regional office** (an upgrade): unlocks chain-wide policies and reduces managers' wages.

### 9.4 Simulating more than one store

Only the **store you are viewing** runs the full agent simulation. Every other store runs a **statistical model** with the same formulas: expected customers by segment, expected conversion, expected queue losses. That keeps performance flat however many stores you own, and keeps results consistent with what you see on the floor. (See §17.)

---

## 10. Market forces (no rivals)

The challenge comes from the market, not from AI competitors:

- **Seasonality:** back-to-school (Textbooks, Stationery), the winter holidays (everything, Children's and Board games most), summer reading (Fiction, Tourists), quiet January.
- **Weather:** a **3-day forecast** in the top bar (sunny, cloudy, rain, snow, heatwave). Rain and snow send browsers indoors (+footfall at street-level stores, +café sales) but cut Tourists. Sunny days pull Tourists and lower dwell time. A heatwave cuts footfall unless the store has air conditioning. The forecast is right about 85% of the time. Mall and station stores are less affected by weather.
- **Genre trends:** every few weeks one or two categories run "hot" or "cold" (±10–40% demand). Announced in the weekly trend report with some uncertainty.
- **Hit-title hype** (§4.2), including surprise sleeper hits.
- **Rent reviews:** rent rises at intervals, and faster in popular districts.
- **Supply shocks:** distributor delays and paper shortages that raise wholesale prices for a while.
- **Neighbourhood change:** a new office block nearby (+Commuters) or a university expansion (+Students).
- **E-book surges:** now and then a trend event lowers demand for one category (usually Fiction or Non-fiction) by 10–25% for 2–4 weeks. Ambience, events and book clubs soften it, because they give people reasons to visit a physical shop. There is no online sales channel.

The game has **no theft or damaged stock**, to keep the tone cozy. Layout matters for flow, visibility and ambience instead.

---

## 11. Marketing

| Channel | Cost | Effect |
|---|---|---|
| Window display | Fixture + weekly theme | +Footfall conversion from passers-by; theme picks a category |
| Flyers | Per run | Short local traffic boost for one segment |
| Local radio / newspaper | Per week | Bigger boost; Commuters, Families |
| Social media campaign | Per week | Students, Bookworms; small chance of going viral |
| Loyalty cards | Permit + % discount | Raises repeat visits; builds a customer base that dampens bad weeks |
| Launch party | Per hit title | Bigger launch-day spike for a featured title (Events permit) |

Marketing aims at **segments**, so it works together with the location's segment mix.

---

## 12. Random events

Events arrive at most about twice a week. Some come with a choice card: a short description, 2–3 options, and their costs and effects.

Examples:

- **Author in town:** "Mabel Quill is touring. Host a signing?" Costs a fee and needs the Events permit. Brings a traffic spike and a sales boost for her titles.
- **Viral post:** an old title in your backlist is trending. Reorder now?
- **Burst pipe:** close one zone for a day, or pay for an emergency plumber.
- **Health and safety inspection:** a cluttered layout or blocked aisles bring a fine.
- **Book club request:** a local group wants to meet weekly. Gives regular Bookworm traffic.
- **Heatwave:** foot traffic falls, the café sells more iced drinks, and air conditioning pays for itself.
- **Bulk liquidation:** a closing shop offers 2,000 mixed books cheaply. You have to make room.
- **Staff life events:** a request for time off, a resignation offer, or a staff member asking for promotion.

Events are data-driven (JSON) and weighted by season, district and scenario.

---

## 13. Economy and failure

### 13.1 Costs

- **Rent:** weekly, per tile, depends on the district.
- **Wages:** paid daily.
- **Utilities:** a small cost per tile per day.
- **Licenses and permits:** upfront plus weekly fees.
- **Stock:** paid on order. Return credits are paid on return.
- **Loan interest:** weekly.

### 13.2 Starting values (scenario 1, to be tuned)

- Starting cash $5,000. Starting store: an empty shop on the High Street, rent $600/week.
- Average genre book: wholesale $7, RRP $13. Hit titles: wholesale $9–14, RRP $18–28.
- Cashier wage: $90–140/day depending on stats.

### 13.3 Loans and bankruptcy

- **Bank loans:** up to three loan products (Small / Business / Expansion) with different amounts, interest and terms. The credit limit grows with net worth and reputation.
- **Overdraft warning:** cash below $0 opens an auto-pause warning. You then have **7 in-game days** to return to positive cash, by taking a loan, selling stock back, closing a store or cutting costs.
- **Bankruptcy:** still negative after 7 days, with no credit left, ends the scenario as failed. The failure screen shows a short "what went wrong" analysis (for example "62% of your stock was unsold Comics").
- **Closing a store:** possible at any time. You recover part of the fixture value and pay a lease-break fee.

### 13.4 Reports

Day card · weekly P&L · per-category sales and margin · per-title sell-through · staff productivity · customer satisfaction breakdown. All the charts are simple and drawn in code, following the style-B palette.

---

## 14. Campaign structure

### 14.1 Scenarios

Each scenario sets: a city map, a starting store and cash, which categories, licenses and fixtures are available, special market conditions, the **goal(s)**, and a time limit.

**Goal types:** reach a net worth · earn $X profit in one month · reach reputation X · own N stores · sell N copies of a featured title · run without loans · beat a target with a constraint (for example "no feature tables").

**Star rating:** 1 star for the main goal, 2 for the main goal plus a bonus goal, 3 for both goals plus finishing early. **Scenario 1 is the exception:** its stars are three profit tiers, because its balance model is built around them (see the balance model notes below).

**Difficulty:** there is one fixed difficulty, tuned so that 1 star is approachable for a first-time tycoon player and 3 stars is a real challenge. There are no difficulty presets or sliders; the scenario order and the star tiers carry the curve. (Sandbox keeps its own custom settings, since it has no stars.)

### 14.2 Campaign (ten scenarios, one per city)

The campaign has **10 scenarios**, each set in a popular city and placed on the world map (§14.5). Because the game is built **solo and part-time** (§19), **8 ship at launch**; scenario 9 comes in free Update 1 and scenario 10 in Update 2, each bringing the content it unlocks.

**Hiring is open from day 1 of scenario 1.** The first hire is part of the tutorial, so scenario 2 teaches running a whole team instead.

All numbers below are starting values: each scenario gets a balance model and bot-runner pass like scenario 1 before it ships. 1★ is the main goal; 2★ and 3★ are stricter. Outside scenario 1, 2★ adds a bonus condition and 3★ adds finishing early (or the stated stretch).

| # | City | Scenario | Teaches | 1★ | 2★ | 3★ | Unlocks | Release |
|---|---|---|---|---|---|---|---|---|
| 1 | London | **Grand Opening** (tutorial) | Ordering, pricing, tills, hiring | Sales $15,000 in 4 weeks | $18,000 | $21,000 | — | Launch (free web) |
| 2 | Paris | **The Team** | More than one assistant, traits, morale, shifts | Reputation 60 with 3+ staff by week 6 | Wages under 35% of revenue in the last week | Done by week 5 | Recruitment agency | Launch (free web) |
| 3 | New York | **Release Day** | Hit titles, preorders, feature tables | Sell 500 copies of the launch title within 2 weeks of release | Never out of stock on release day | 700 copies | Publisher deals | Launch (free web) |
| 4 | Berlin | **Back to School** | Genre licenses, seasonality | Net worth $40k by week 8 | Textbooks at least 25% of sales | By week 7 | Textbooks license, Campus store | Launch |
| 5 | Istanbul | **Coffee & Chapters** | Café permit, layout editor | Café earns 25% of revenue for 2 weeks running | Reputation 65 as well | By week 8 | Café permit, decor tier 2 | Launch |
| 6 | Sydney | **Second Shop** | Multiple locations, store manager | 2 stores, each profitable 2 weeks in a row | Second store run by a manager | By week 8 | Managers, Station kiosk | Launch |
| 7 | Tokyo | **The Holiday Rush** | Marketing, events, stock planning | $60k revenue in the holiday month | Lost sales from stockouts under 5% in the last week | $80k | Events permit, Loyalty scheme | Launch |
| 8 | Rome | **Old Town Treasures** | Rare books, collectors | $20k margin from rare books | Collector satisfaction above a set bar | No loans taken | Rare license, Historic quarter, Sandbox | Launch (finale for now) |
| 9 | Dubai | **Mall Rats** | High rent, high footfall | Mall store profitable 4 weeks in a row | Conversion above a set rate | Done within 10 weeks | Mall store, Extended hours | Update 1 |
| 10 | Hong Kong | **Chain Reaction** (finale) | Warehouse, regional office, loans and recovery | 5 stores, brand 60, net worth $300k | Recover from the mid-game downturn with no emergency loan | No loans at all | Flagship, Central purchasing, Warehouse, Regional office, Airport | Update 2 |
| — | **Sandbox** | — | — | Custom settings | — | — | — | Launch (after scenario 8) |

The loan-and-recovery challenge that used to be its own scenario ("Hard Times") now lives in scenario 10's 2★, and the two old finales ("Flagship" and "Chain Reaction") are merged into scenario 10.

**Held back for post-launch updates:** the Mall and Airport store types, the Flagship, the warehouse, the regional office, central purchasing, extended hours, and the trait and event packs. Systems that only these use (for example warehouse stock transfers) are not built for launch. The Rare & antiquarian license is **in the launch scope**, because scenario 8 needs it.

**Free web version:** scenarios 1–3, about 3–5 hours. It ends on scenario 3's publisher-deal unlock, which leads into the Steam campaign. It **releases first**, before the Steam page exists (§18). Steam: the full campaign, Sandbox and achievements.

**Scenario 1 pacing (target):** 4 in-game weeks, about 45–60 real minutes.
- Days 1–4: the owner runs the till and restocks alone, although a hire is possible from day 1. The tutorial covers one system per day: ordering, shelving, pricing, the day report.
- Around day 5: traffic grows until queues regularly pass 4 customers. The advisor suggests the first hire, picked from that day's three applicants, which is now clearly worth its wage. (The balance model's tuned play hires on day 3.)
- Weeks 2–4: the first bulk order at a discount tier, and the owner moving "to the office". The scenario ends with the goal in reach for anyone who followed the prompts.

### 14.3 Campaign ending

After the final available scenario (scenario 8 at launch, then 9, then 10 once Update 2 adds it; at launch the ceremony ends with a note that more cities are coming) the campaign ends with a short **"Bookshop of the Year" ceremony**, drawn in the schematic style. It sums up the player's campaign: total stores, best-selling title, biggest flop survived, stars earned, and quotes from favourite regulars. Credits follow, and then Sandbox unlocks.

### 14.4 Persistent unlocks

Unlocks are **availability**, not power: they add options that later scenarios can enable or restrict. Players don't carry money or stores between scenarios. This keeps scenarios balanced while still rewarding campaign progress.

---

### 14.5 The world map

The campaign is chosen on a **world map** (also called the metamap). It is the start screen and the screen you return to between scenarios.

- **Look:** schematic style B. A dot-matrix world drawn from a small land mask, with ten numbered pins joined by a dashed route in scenario order. It follows the colour theme.
- **States:** a *locked* city is dim with a padlock; an *available* city has a pulsing ring; a *cleared* city shows its stars, and the route up to it is drawn solid. Cities whose scenario is not built yet show "Coming soon" and can't be played.
- **Briefing:** pressing a city opens a card with the scenario name, what it teaches, its goals, your stars and best result, and a Play or Continue button.
- **Unlocking:** city N opens when city N−1 is cleared with at least 1★. The tutorial's **skip** button (§16) clears London without stars and opens Paris. Scenarios 9 and 10 appear from launch as "Coming soon".
- **Free web version:** cities 4–10 appear as a teaser that points to the Steam release.
- **Saves:** each scenario has its own save slot (Continue resumes it, Start over or Restart scenario replaces it) and leaving for the map saves a game that has been started. Campaign progress (stars and persistent unlocks, §14.4) is stored separately from game saves.
- **Names:** the player's name is asked once, for the campaign; the shop's name is asked at the start of each scenario. Both can be changed later.
- **Accessibility:** pins are buttons in scenario order, reachable with Tab, opened with Enter; hovering or focusing a pin shows its name and goal.
- **After a scenario:** a result screen shows stars and unlocks, then the map, where the route draws on to the next city.
- **Crowded cities:** where pins would overlap (London, Paris, Berlin, Rome), a pin is drawn at a small offset from the true spot with a short leader line. The offsets are data (`pin` in `campaign.json`).
- **Dev switches (development builds only):** "open all" treats every city as open; "reset progress" forgets all stars and unlocks. They never appear in the released game.

---

## 15. User interface

### 15.1 Main screen layout (desktop, 1280×720 minimum)

```
┌────────────────────────────────────────────────────────────────┐
│ Top bar: store · date/time · weather · speed ⏸▶ · cash · rep    │
├───────────────────────────────────────────┬────────────────────┤
│                                           │ Context panel      │
│             Store floor (Canvas)          │ (selected shelf,   │
│      schematic grid, tokens, overlays     │  staff, customer,  │
│                                           │  or store summary) │
├───────────────────────────────────────────┴────────────────────┤
│ Bottom dock: Orders · Stock · Pricing · Staff · Build · Market │
│              · Licenses · Finance · Chain · Goals              │
└────────────────────────────────────────────────────────────────┘
```

- **Panels** open as slide-over drawers on top of the floor, so the floor keeps running underneath.
- **Overlays** for the floor: stock level heatmap, traffic heatmap, satisfaction, ambience, staff coverage.
- **Alerts feed** with click-to-locate.
- **Keyboard shortcuts:** Space pauses, 1–4 set speed, B opens Build, O opens Orders, and so on. Every key can be remapped.
- **Gamepad and Steam Deck:** full gamepad navigation, aiming for **Steam Deck Verified**. A grid cursor on the floor snaps to tiles, tokens and fixtures. The shoulder buttons cycle the bottom-dock panels, a radial menu holds speed and quick actions, and the triggers zoom. All UI must be readable at **1280×800** (Deck native), with no text below 12 px at 100% scale. On-screen glyphs switch between keyboard and gamepad prompts automatically. The layout editor works with the cursor, using A to place and Y to rotate.

### 15.2 Art direction: schematic shapes (style B)

The reference is the "B · Schematic shapes" artboard on the canvas: https://claude.ai/artifact/BaK5Bew2UEyFwho9j6MkzR

- **Floor:** warm off-white `#f3f1ec` with a faint grid `#e2ded6`. Walls are slate `#2b2f36`. The entrance is a threshold strip `#c08a3a`.
- **Shelves:** category colour drawn as book-spine stripes (a repeating dark and light band). The stock level is shown by the fill fraction: an emptying shelf loses stripes from right to left. Locked categories use a grey hatch.
- **Customers:** round tokens with a white outline, coloured by segment. Staff: rounded squares with a yellow `#f5c542` outline, and the role shown as a small inner glyph.
- **Fixtures:** simple, recognisable top-down silhouettes (a till as a dark rectangle with a "$", a café table as a circle on brown).
- **Status markers:** drawn shapes (ring, "!", clock, "$"), never emoji.
- **UI icons:** an open-licence line icon set (Lucide, ISC licence).
- **Type:** Inter for everything; tabular numbers for money.
- **Accessibility:** every colour code also has a second channel (shape, pattern or label). The category palette is checked for colour-blind safety, with a colour-blind mode that adds a letter mark to shelves. UI scale goes from 90% to 150%.
- **Readable font option:** a toggle that switches all UI text to Atkinson Hyperlegible (OFL), with OpenDyslexic as a second choice.
- **Input comfort:** full key and button remapping, toggle-or-hold for every held action, and no time-critical inputs (pause is always available and every action works while paused).
- **Motion:** tokens move tile to tile with easing. Purchases show a small "+$" that floats up. A "reduce motion" option is available at launch. A fuller **calm mode** (fewer tokens drawn, no floating "+$", quieter alerts) is planned for a post-launch update.

### 15.3 Audio

- **Music: lo-fi beats.** Relaxed lo-fi hip-hop loops with a "studying in a bookshop" feel. Aim for 12–15 tracks at launch from royalty-free or commissioned sources. Licences must allow Steam distribution and streaming (no Content ID claims on players' videos). Tracks shift with the time of day: mellower in the morning, warmer in the evening.
- **Ambience:** page turns, a till chime, café clatter and soft chatter that grows with the number of customers in the store.
- **Alert cues:** short, gentle sounds for key alerts (empty shelf, long queue, event starting, the bankruptcy warning). Each one can be turned off.
- **Mixer:** separate volume sliders for music, ambience, cues and UI.

---

## 16. Onboarding

- Scenario 1 is the tutorial: one system per in-game day, with step prompts that point at the floor or a panel. All prompts can be skipped.
- **Skip tutorial:** a button on scenario 1 marks it cleared without stars and grants its unlocks. You can still play it later for stars.
- **Advisor tips:** short, contextual, dismissible ("Your Fiction shelf ran empty 3 times this week. Try a bigger order or an auto-reorder rule.").
- An **encyclopedia** of every stat and formula, written in plain language.

---

## 17. Technical design

### 17.1 Stack (recommended)

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** | One codebase for the sim, the UI and the tooling |
| Build | **Vite** | Fast dev loop; simple static web build |
| UI | **React** + a small store (Zustand) | The game is mostly panels, tables and forms |
| Floor rendering | **Canvas 2D** (plain, no engine) | Style B is flat shapes; Canvas handles 200+ moving tokens easily. PixiJS is the fallback if profiling demands it |
| Simulation | **Pure TS module, no DOM** | Deterministic, testable, runs in a Web Worker |
| Desktop / Steam | **Electron** + `steamworks.js` | Mature Steamworks bindings (achievements, cloud saves); the same web build inside |
| Tests | Vitest for the sim; Playwright for smoke tests | |

### 17.2 Architecture

```
 ┌───────────────┐  commands   ┌──────────────────────┐
 │  React UI     │ ──────────► │  Simulation core     │
 │  + Canvas     │ ◄────────── │  (Web Worker)        │
 └───────────────┘  snapshots  │  fixed tick, seeded  │
                               │  RNG, pure data      │
                               └──────────┬───────────┘
                                          │
                                   ┌──────▼──────┐
                                   │ Content JSON│ categories, fixtures,
                                   │ (data-driven)│ events, scenarios, names
                                   └─────────────┘
```

- **Fixed tick:** 10 ticks per in-game minute; speed settings run more ticks per frame. Rendering interpolates between snapshots.
- **Seeded RNG:** given the same seed and inputs, a scenario plays out the same way. This makes bugs reproducible and makes balance tests possible.
- **Two simulation fidelities:** a full agent simulation for the store being viewed, and a statistical model for the other stores (§9.4). Both share the demand and satisfaction formulas.
- **Data-driven content:** categories, fixtures, traits, events, scenarios and name lists live in JSON files with a schema, so balance changes need no code changes. Scenarios are authored this way from day one, so a player-facing editor later is mostly UI.
- **Localisation:** English at launch. All UI text lives in string tables (ICU message format for plurals and numbers) from the first milestone; no hardcoded strings. Generated title templates are per-language assets, so localising them later doesn't need code. Currency and number formatting go through `Intl`.
- **Headless balance runner:** run the sim from Node with scripted bot strategies to check scenario goals and economy curves.

### 17.3 Saves

- A versioned JSON save with migrations between versions.
- **When to save:** an automatic save every night at day end (3 rolling slots), plus **manual saves at any time** while playing. It's a single-player cozy game, so convenience wins over stopping players from reloading a bad bet.
- **Web:** IndexedDB, with the autosaves and 5 manual slots, plus export and import of the save as a file.
- **Steam:** files in the user data directory, plus Steam Cloud.

### 17.4 Modding (data mods at launch)

- The desktop build loads **content packs** from a `mods/` folder. Each pack is a folder with a `manifest.json` (id, name, version, game version) and JSON files using the same schemas as the base content: categories, fixtures, traits, events, title templates, name lists and scenarios.
- **No scripting:** data only, which keeps mods safe and stable.
- Packs are checked against the schema at load. Invalid files are skipped and shown in an in-game mods list, where each pack can be switched on or off.
- Saves record the packs they were made with and warn if any are missing.
- Mods are off in the web build. Steam Workshop comes with the post-launch scenario editor.

### 17.5 Analytics

There is **no telemetry** in any build. Balancing relies on playtests, the headless bot runner (§17.2), and save files that players choose to share.

### 17.6 Performance targets

- 60 fps at 1080p with 150 customers and 20 staff on the floor, on an integrated GPU.
- Steam Deck: a steady 60 fps at 1280×800, with a 30 fps battery-saver cap option.
- A week of simulated time at 4× uses less than 5 ms of CPU per frame.

---

## 18. Release and monetization

- **Free web build:** scenarios 1–3, hosted on itch.io and the game's own site. It **releases first**, to build an audience and gather feedback before the Steam page exists. Until the Steam page is live, the end screen asks players to **join the newsletter** (an email list you own, which reaches players directly when the Steam page opens) and to **follow on itch.io**. There is no Discord for now, to keep upkeep low; it can be added later. Once the page is live, an update switches it to "Wishlist on Steam".
- **Steam (paid, one-time purchase):** the full campaign, Sandbox, achievements, Steam Cloud saves.
- **Achievements:** about 30 at launch, in two kinds, with more added by the post-launch scenarios:
  - **Progress** (about 10): clear each scenario, 3-star each scenario, finish the campaign.
  - **Playful** (about 20): cozy and funny goals that encourage experimenting. Examples: *Green Thumb* (20 plants in one store), *Cookbook Club* (sell 1,000 copies of one non-fiction title), *Full House* (100 customers in one store at once), *Night Shift* (a Night Owl working every evening for a month), *Return to Sender* (get credit for 500 returned books), *Called It* (preorder a sleeper hit before it goes viral).
  - No missable achievements; all of them are possible in Sandbox too, except the scenario ones.
- No ads, microtransactions or energy systems.
- Saves move from web to Steam via export/import, so a player keeps their progress when they upgrade.

### 18.1 Release timeline

| When (relative to Steam launch) | Step |
|---|---|
| About −12 months | **Free web version** (scenarios 1–3) on itch.io. Devlogs start; a community channel opens |
| −12 to −9 months | Patch the web version from player feedback; this also tests the balance of the first scenarios |
| About −9.5 months | Your own trademark search (§18.2) done; the typographic capsule and logo ready (§18.3) |
| About −9 months | **Steam page live** (typographic capsule, trailer from the web version). A newsletter goes out to the list on the same day. The web end screen switches to "Wishlist on Steam" |
| About −3 months | Steam Next Fest with a Steam demo (the same scenarios 1–3) |
| 0 | **Steam launch**: 8 scenarios, Sandbox, achievements, Deck Verified |
| +3 and +6 months | Free Update 1 (scenario 9) and Update 2 (scenario 10) |

**Risk to watch:** players who try the web version long before a store page exists may not come back. The follow, newsletter and Discord prompt, and a save that carries over (§17.3), are there to win them back at launch.

### 18.2 Name and market check

- **"Shelf Life" was dropped:** it is already used by an FPS on Steam (with a sequel announced), an upcoming supermarket horror game and a supermarket management sim, plus several jam games.
- **"Corners, Margins & Pages"** turned up no existing game in Steam and itch.io web searches (December 2026). Those were web searches, not a trademark search.
- **Trademark check: do-it-yourself only.** Before the Steam page goes live, search USPTO Trademark Search and EUIPO eSearch for the full title and the key words ("Corners", "Margins") in **classes 9 (software) and 41 (entertainment)**. Record the date and results in this document. No professional clearance is planned; the small leftover risk is accepted.
- **Written form:** **Corners, Margins & Pages** everywhere (logo, store, itch.io). The short form for handles and URLs is **CMPgame**, or **CornersMargins** where that is free.
- **Crowded genre:** cozy bookshop games are popular right now. Examples include *Tiny Bookshop*, *Bookshop Simulator*, *My Bookshop Dreams* (a bookshop management sim with expansion across cities, 2026) and *Idle Bookstore*. Corners, Margins & Pages stands apart through **bulk buying and the economy, a code-drawn schematic look, chain growth with managers, and a scenario campaign**. The store page and trailer should lead with those.

### 18.3 Capsule art and logo

- The capsule is **typographic**: a strong, type-led logo for "Corners, Margins & Pages" set over a **book-spine pattern** in the game's shelf colours (the striped spines from style B). It's cheap to make, matches the code-drawn look, and stands out from the illustrated covers of competing bookshop games.
- The ampersand is the logo's visual anchor. One option worth trying: the "&" drawn as a folded page corner.
- The same system covers every Steam size (header, small, main, vertical, library hero and logo), the itch.io cover and social banners.
- **Risk:** it tells less of a story than illustrated key art. The trailer's first seconds and the screenshots (a busy floor, the chain dashboard) need to carry the story instead. If wishlists stay low after the Steam page goes live, commissioned key art is the first fallback.

---

## 19. Production roadmap

**Team:** one developer, part-time (evenings and weekends), working with Claude as a coding assistant. **Target:** Steam launch about **18–24 months** after starting, with the free web version at about 9–12 months.

| Milestone | Duration (part-time) | Content | Exit criteria |
|---|---|---|---|
| **M0 — Feel prototype** | ~2 months | Headless sim (one store, genre stock, customers, tills, day cycle) **plus a basic Canvas grid** with moving customer tokens, shelves that empty, and a till queue. Debug panels only | **3–5 testers** (friends and genre fans) play 20 minutes with no help. **Pass:** most keep playing past 10 minutes by choice and can explain why a sale was lost. **Fail:** improve the floor feedback (markers, alerts, the day report) before M1, rather than reworking the economy |
| **M1 — Vertical slice** | ~3 months | Style B floor, ordering, pricing, the owner token, staff hiring and shifts, scenario 1 | Playtesters finish scenario 1 without help in about 1 hour |
| **M2 — Free web release** | ~4 months | Hit titles, publisher deals, the layout editor, events, scenarios 2–3, saves, string tables | **Free web version out (scenarios 1–3)** |
| **M3 — Depth & chain** | ~5 months | Licenses, café, marketing, weather, regulars, city map, multi-store, managers, statistical sim, scenarios 4–7. **Steam page goes live** during this milestone | 3 stores at 4× hold 60 fps |
| **M4 — Launch campaign** | ~3 months | World map, scenario 8 (with the Rare license), Sandbox, ending ceremony, balance pass with the bot runner, onboarding polish, audio | All 8 scenarios can reach 3 stars |
| **M5 — Steam** | ~3 months | Electron build, Steamworks, achievements, cloud saves, gamepad and Steam Deck pass, mod loader, Next Fest demo | Release candidate; passes Steam Deck Verified review |
| **Post-launch** | — | Update 1 (scenario 9), Update 2 (scenario 10), calm mode, the player scenario editor and Steam Workshop if sales justify it, more languages | — |

**Scope cuts made for a solo part-time schedule:** 8 launch scenarios instead of 10, about 12 traits instead of 20, about 30 achievements instead of 40, and the warehouse, regional office, Mall, Airport, Flagship and central purchasing moved to updates. **Next to cut if the schedule slips** (in this order): weather, regulars' comments, café menu depth, the event planning card (fall back to a one-click card).

---

## 20. Decision log

### Round 5

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 1 | Title | ~~Shelf Life~~ (replaced in round 10, see #31) | Corner Pages, Spine & Story, Bookstore Tycoon |
| 2 | Owner on the floor | **Visible early-game worker**, phased out by hiring (§6.0) | Invisible manager; persistent avatar with stats |
| 3 | Shifts | **Presets per weekday** (§6.1) | Weekly hour grid; fully automatic |
| 4 | Theft and damage | **None** (§10) | Abstract shrinkage %; full shoplifting system |
| 5 | E-books | **Occasional trend events** (§10) | Pressure in specific scenarios only; none |
| 6 | Free web cut-off | **Scenarios 1–3** (§14.2, §18) | 1–4; 1–2 |
| 7 | Languages | **English, i18n-ready** (§17.2) | English + 4 major languages at launch; English only |
| 8 | Difficulty | **Fixed; stars are the challenge** (§14.1) | Per-scenario presets; custom sliders |
| 9 | Hit-title names | **Hand-written pool + generator** (§4.2) | Fully procedural; hand-written only |
| 10 | Scenario editor | **Post-launch**, JSON-authored from day one (§17.2, §19) | At launch with Workshop; never |

### Round 6

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 11 | Owner token | **Staff shape, white fill, teal outline, star** (§6.0) | Unique shape; staff token with a floating marker |
| 12 | Scenario 1 pacing | **4 weeks, hiring open from day 1, prompted around day 5** (§14.2) | 2 weeks with an early hire; 6 weeks with a late hire |
| 13 | Hit-title flops | **About 10%, always foreshadowed** (§4.2) | Only size varies; frequent unannounced flops |
| 14 | Manager autonomy | **Day-to-day within a weekly budget; big decisions as inbox suggestions** (§6.3) | Day-to-day only; full autonomy option |
| 15 | Steam achievements | **About 40: progress plus playful** (§18) | Progress only; 80+ challenge set |

### Round 7

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 16 | Café depth | **Light menu**: 3–5 items, one supplies stock (§7.3) | Simple revenue fixture; full ingredient system |
| 17 | Events | **Small planning card**: date, marketing, stock, forecast (§7.3) | One-click choice card; full event planner |
| 18 | Customers | **Anonymous, plus 5–10 named regulars per store** (§5.3) | All anonymous; persistent individuals |
| 19 | City map | **Location picker only** (§9.1) | Live overview; living animated city |
| 20 | Saving | **Day-end autosave plus manual saves at any time** (§17.3) | Day-end only; Ironman option |

### Round 8

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 21 | Used-book buyback | **Fixed offer**: one buy price, one resale price (§7.3) | Condition grades; haggling |
| 22 | Upper floors | **Floor tabs with stair indicators** (§8.4) | Side by side; stacked view |
| 23 | Weather | **3-day forecast** affecting footfall and segments (§10) | Events only; hidden modifier |
| 24 | Skipping the tutorial | **Skip button that grants its unlocks** (§16) | Prompts off but must play; no skipping |
| 25 | Campaign ending | **"Bookshop of the Year" ceremony, credits, then Sandbox** (§14.3) | Straight to Sandbox; epilogue scenario |

### Round 9

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 26 | Audio | **Lo-fi beats**, with gentle alert cues that can be turned off (§15.3) | Acoustic and folk; soft jazz; ambience only |
| 27 | Steam Deck | **Aim for Deck Verified**, with full gamepad navigation (§15.1) | Playable with touch and trackpad; not a goal |
| 28 | Accessibility extras | **Readable font option; remapping and toggle-or-hold** (§15.2) | Screen-reader labels; reduced visual noise mode (not chosen for launch) |
| 29 | Telemetry | **None** (§17.5) | Opt-in anonymous; opt-out anonymous |
| 30 | Modding | **Data-only mods at launch** from a mods folder (§17.4) | Later with Workshop; no modding |

### Round 10

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 31 | Title (name check) | **Corners, Margins, Pages** (§18.2). "Shelf Life" was taken by several games | Corner Pages; Margins; Dog-Eared; Well Read; Shelf Life with a subtitle |
| 32 | Team and schedule | **Solo, part-time, 18–24 months**, scope cut to 8 launch scenarios (§14.2, §19) | Solo full-time ~12 months; small team ~12 months |
| 33 | First prototype | **Sim plus a basic visual floor** (§19, M0) | Headless economy only; spreadsheet model first |
| 34 | Launch order | **Free web version first**, Steam page later (§18.1) | Steam page first, web demo later; both at Steam launch |
| 35 | Calm mode | **Post-launch update** (§15.2) | At launch; not planned |

### Round 11

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 36 | Trademark | **Do-it-yourself search only** (USPTO, EUIPO; classes 9 and 41) (§18.2) | Your own search now plus professional clearance later; professional now |
| 37 | Written title | **Corners, Margins & Pages**; handle CMPgame (§18.2) | Commas only; middle dots |
| 38 | Community | **Newsletter plus itch.io follow** (§18) | Discord; itch.io follow only |
| 39 | Capsule art | **Typographic capsule over a book-spine pattern** (§18.3) | Commissioned illustration; key art in the schematic style |
| 40 | M0 test | **3–5 testers, 20 minutes, clear pass bar** (§19) | Your own gut check; public itch.io prototype |

### Round 12

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 41 | First spec | **M0 technical spec**, written as [`docs/M0-tech-spec.md`](docs/M0-tech-spec.md) | Scenario 1 balance model; content lists; UI wireframes |
| 42 | Stock units | **Hybrid:** pooled category copies plus individually tracked hit titles (§4.1) | Every title individually; pooled only |
| 43 | Price response | **Reference price plus a tolerance for each segment** (§4.4) | Linear elasticity; a hidden maximum price for each customer |
| 44 | Customer want | **One want plus impulse buys**, with a reason recorded for each lost sale (§5.2) | Pure browsing; shopping lists |

### During the M0 build

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 45 | Queue patience | **5× the first values**: Commuters 15 game minutes, Families 30, others 25. Walking makes a visit about 46 game minutes, so 3–6 minutes of patience was out of scale | 3× longer; counting patience in real time |
| 46 | Hit titles in M0 | **Build basic hits early, in week 3**: hit stock on the feature table, ordering, and flat demand. The hype curve stays in week 7 | Hit share 0 until week 7; leave hit wants as lost sales |
| 47 | Getting M0 to testers | **GitHub Pages, deployed from the repo** ([github.com/c-crescent/bookstore-tycoon](https://github.com/c-crescent/bookstore-tycoon)) | Unlisted itch.io page; running it locally with each tester |
| 48 | Customers in the shop at closing | **Last orders:** anyone holding books pays on the way out; anyone still searching leaves empty-handed | Put every basket back (about 6% of sales lost); stop letting people in 30 minutes before closing |

### Round 13: the world map

| # | Question | Decision | Alternatives considered |
|---|---|---|---|
| 49 | Campaign size | **10 scenarios, one per world city; 8 at launch** (§14.2). "Hard Times" folds into scenario 10's 2★, and "Flagship" and "Chain Reaction" merge | Keep 12 scenarios; 10 all at launch |
| 50 | Scenario selection | **A world map with numbered pins, unlocked in order** (§14.5) | A plain list; a map with free choice |
| 51 | Hiring in scenario 1 | **Open from day 1**; scenario 2 becomes "The Team" (§14.2) | Hiring locked until day 5 |
| 52 | Scenario 1 stars | **Keep the balance model's profit tiers** ($3,000, $4,500, $6,500) (§14.1) | Bonus-and-early-finish pattern like the others |
| 53 | Rare license | **Moves into launch scope**, because scenario 8 (Rome) needs it (§14.2) | Put Rome in Update 1 and launch with 7 scenarios |
| 54 | Names | **Player name once, shop name per scenario** (§14.5) | Ask both every time |
| 55 | Unbuilt scenarios | **Shown as "Coming soon" and not playable**, even once the city before is cleared (§14.5) | Playable placeholder scenarios; hide them until built |
| 56 | Saves and the map | **One save slot per scenario; leaving for the map saves a started game; "Restart scenario" deletes that slot** (§14.5) | One save for the whole campaign; timed autosave |
| 57 | Scenario 1 stars, retuned | **$2,000, $4,000, $6,000**: set from simulated games that start with an empty shop (§14.1). Replaces 52 | Keep $3,000 for 1★ |
| 58 | Starting cash, scenario 1 | **$4,000**, so a big shop cannot be stocked on day 1 and has to be earned (§13.2) | $11,515; cap shelves by shop level |
| 59 | Profit | **Money taken less money spent that day**, books counted when ordered (§14.1). Stars moved to sales (60) | Trading profit: revenue less cost of books sold and running costs |
| 60 | Scenario 1 goal and starting cash | **Stars for 4-week sales: $15,000, $18,000, $21,000; start with $5,000.** The tutorial should give a competent player 3★ easily. Replaces 57 and 58 | Stars for profit; $20,000 to start |

### Scenario 1 balance model (after round 12)

The first economy pass is in [`balance/scenario1-balance.xlsx`](balance/scenario1-balance.xlsx). Its findings:

- **Footfall of 9 customers/hour** (about 92 visitors on an average day) makes average play (prices at RRP, first hire on day 5, shelves kept stocked) earn about **$3,650 in 4 weeks: 1★**. Raising markups to +10% and hiring on day 3 earns about **$4,650: 2★**. The proposed star goals are **2★ $4,500** and **3★ $6,500**.
- **The best markup across the whole store is about +10%.** Commuters and Bookworms accept it, but Students (who tolerate only +5%) start to drop off. Above +20%, profit falls fast. This gives the pricing lesson in scenario 1 a clear answer to discover.
- The cash low point is about **$3,960** after buying opening stock, so there's no danger of going broke in the tutorial, as intended.
- One till copes even on a peak Saturday hour (under 10% busy). A queue only becomes a lesson when the owner works alone at the till and has to restock as well.

## 21. Open questions for the next design round

The core design and release plan are now settled. Next comes detailed design and specs, which work better as focused documents than as questions here:

1. **Content lists.** First drafts of the 12 traits, the launch events and the hand-written hit titles.
2. **UI wireframes.** Main screen, Orders, Staff and the Build panel in the schematic style, at 1280×720 and 1280×800.
