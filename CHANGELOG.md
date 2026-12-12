# Changelog

All notable changes to Corners, Margins & Pages. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/), with `-alpha` while the game is still being shaped.

## [Unreleased]

### Added

- **Time hotkeys.** `Space` or `2` pauses and plays, `1` goes one step slower (down to 0.5×), `3` one step faster (up to 4×).

### Changed

- **Shelves are topped up from storage as the shop opens**, every day, emptiest first.
- **No default genre.** A shelf placed before you hold any license has no genre; pick one once you buy a license.
- **Customers find books more often** (95% of the time on well-stocked shelves, was 90%).

### Fixed

- A second shelf of a genre with only a few books no longer loses sales as "out of stock": the genre's shelves now count together.

## [0.4.1-alpha] - 2026-12-12

Saved games from earlier builds cannot be loaded.

### Changed

- **More visitors buy.** A shop that keeps its licenses up to date and its shelves stocked now sells to about 70% of visitors once it has an assistant (about 40–50% before), and a little under that while you work alone.
- **Hit requests follow your tables.** Customers after a hit mostly ask for one on a feature table, not any title you hold a license for.
- **Day report.** Its one button, **Go to Day 2** (and so on), takes you to the next morning with the shop closed, ready to set up and open as on day 1.
- **No solo penalty.** Working alone no longer lowers the chance a customer buys; queues still do.

## [0.4.0-alpha] - 2026-12-12

Saved games from earlier builds cannot be loaded.

### Added

- **Reputation.** A score from 0 to 100, starting at 50. Each book sold raises it, each missed sale lowers it, and a higher score brings more customers. It replaces the old rating that rose by itself each day.
- **Sound effects.** A till ka-ching plays when a sale is made, and a chime when you place an order. Turn them off under Options.

### Changed

- **Stars are for sales.** Grand Opening gives one, two and three stars for $15,000, $18,000 and $21,000 of sales in 4 weeks (was $3,000, $4,500 and $6,500 of profit).
- **Simpler profit.** Each day's profit is now the money you took less the money you spent, including books ordered, furniture, licenses and bays. The day report lists each.
- **Less starting money.** A new shop starts with $5,000 (was $11,515), so you grow it as you earn.
- **Turn the till four ways.** R turns it so you work it from above, the right, below or the left, and its work spots show while you place or move it.
- **Couldn't find it.** A customer who misses a book on a well-stocked shelf or table now has their own lost-sales column. Out of stock means the shelf was running low or empty.
- **Wider lost-sales table**, so each column title fits on one line.

### Fixed

- Customers no longer go to an empty shelf when another shelf of the same genre has copies.
- Customers after a hit go to a table that has it, not just the nearest feature table.

## [0.3.0-alpha] - 2026-12-12

Saved games from earlier builds cannot be loaded.

### Added

- **Shop levels.** Each shop earns 1 XP for every $1 of sales and has twelve levels, from 0 to 25,500 XP. The top bar shows the level, and the day report says when you reach a new one.
- **Thirty genres**, three opening at each level except 5 and 10. Each genre's license is bought separately ($200 at level 1, up to $700 at level 12) and covers new and used books.
- **A hit title for every genre.** The Hits license opens at level 3 and Premium at level 6, for the four genres with a collector edition.
- **Choose a table's hit.** Click a feature table to pick the title it shows.
- **Genre names on shelves.**
- **Level rewards.** Level 5 lets you hire an assistant; level 10 opens the 3-tile shelf and the 2-tile feature table.

### Changed

- **Genres replace categories.** Fiction, Non-fiction, Children's and Comics are gone.
- **Licenses.** The separate Used and Basic licenses are now one genre license. Hits costs $300 (was $600) and Premium $500 (was $900).
- **What customers ask for.** About 90% of genre wants are for genres on your shelves, the rest for others your level has opened.
- **Ordering.** The minimum order is 5 copies (was 10), and bulk discounts count everything ordered that day.
- **Lost sales** are listed one genre to a row.

## [0.2.1-alpha] - 2026-12-12

### Changed

- **Faster deliveries.** Orders arrive one game hour after you place them instead of the next morning. Saved games from before this change cannot be loaded.
- **Every game starts from scratch.** All saves begin with an empty shop. Saved games from earlier builds cannot be loaded.
- **Shelf panel.** The "Holds:" label is gone and the note below the choices is reworded.
- **Build window.** The "Place" button is now "Purchase".
- **Storage.** The backroom is now called storage.
- **Pricing.** The markup slider is gone. Type a markup percentage or a shelf price, and the other updates as you type.
- **Copy a markup.** The `%` beside a markup is a button that copies it to every line in that table (all stock, or all hit titles).
- **Moving furniture.** A piece's panel is hidden while you move it, and its Turn button is gone: press `R`.

### Removed

- **Suggested shop.** The button that bought a ready-made layout is gone.

### Fixed

- Moving a piece while the shop is running now shows the same placement preview as in the Build window, including when you turn it.
- The placement preview is red where a customer or member of staff is in the way. A click there keeps the piece in hand.
- `Esc` in a number box now discards what you typed; before, it applied it.

### Under the hood

- Duplicate tests removed or merged (102 tests, including new ones for delivery timing), and the suite made faster.

## [0.2.0-alpha] - 2026-12-12

### Added

- **Campaign data.** `content/campaign.json` lists the ten scenarios, one per city (London, Paris, New York, Berlin, Istanbul, Sydney, Tokyo, Rome, Dubai, Hong Kong), with their star goals and unlocks. Only London is playable so far. Saves now record their scenario.
- **Scenario goal.** London is judged when the 28th day closes: 1, 2 or 3 stars for $3,000, $4,500 or $6,500 of trading profit. The Today window shows progress, and a result screen appears when the goal is judged. You can keep playing afterwards.
- **World map.** The game opens on a dot-matrix world map with the ten cities as numbered pins joined by a route. Pins show locked, ready (pulsing), coming soon or cleared with stars, and a briefing card gives the goals and unlocks. London's briefing has Play or Continue and Skip tutorial. The globe icon in the header and `M` return to the map, and the game pauses while you are away. A link with `?seed=` still goes straight to the floor.
- **Dev switches.** In development builds the world map has "Dev: open all" (every city counts as open, though unbuilt ones still say Coming soon) and "Dev: reset progress". The released game does not show them.
- **Per-scenario saves.** Each city has its own saved game in the browser (an old single save is picked up as London's). Leaving for the world map autosaves a started game, and the briefing then says Continue, with Start over beside it. Nothing is loaded until a city is chosen. A fresh game that has not been named never overwrites a saved one.
- **Restart scenario.** The cog's New game is now Restart scenario: it deletes that scenario's save and starts it over, keeping the same city.
- **Naming.** Your own name is asked once for the whole campaign and kept; each scenario then asks only for the shop's name. Changing your name in the Store window updates it everywhere.
- **Campaign progress.** Best stars per scenario and what has been unlocked are kept in the browser, apart from game saves. Each scenario opens when the one before is cleared with at least 1★.

### Changed

- `M` now opens the world map (it used to close every window; `Esc` still closes the front one).
- The game opens on the world map instead of the shop, except for a `?seed=` link. Nothing is loaded until a city is chosen.
- The cog's New game became Restart scenario (see above). Saves now happen when you leave for the world map or press Save game; there is still no timed autosave.

### Under the hood

- Typed text, stored progress, profile and saves are validated when read, as before. 112 tests (up from 85) cover goals, progress, save slots, the profile and the map layout.
- `tools/make-world-mask.mjs` regenerates the world land mask from Natural Earth data.

## [0.1.0-alpha] - 2026-12-12

The first alpha: a playable bookshop you set up from an empty warehouse, stock, staff and run day by day. Prices, costs and balance are still placeholders.

### The game

- **Setting up.** The shop starts closed and empty inside a bigger warehouse. Buy a till, shelves, feature tables and plants, then open. Opening needs a till, a clear path from the door and a shelf holding a licensed category.
- **Building.** Free placement on the floor, with multi-tile pieces, turn (`R`), move, and sell back (60% of the price). Click a piece to open a panel beside it. The game pauses while the Build window is open.
- **Suggested shop.** One highlighted button buys licenses, furniture and opening stock for a sensible layout. It is only offered on a fresh start.
- **Warehouse bays.** Five bays can be opened for more floor, more customers (footfall) and higher weekly rent. There are no wall tiles: the shop edge is drawn as a border.
- **Licenses.** Four tiers per category, bought in order: Used, Basic, Hits, Premium. Shelf pickers only offer what you are licensed for, and impulse buys skip unlicensed shelves.
- **Stock and pricing.** New and used lines per category. Set a markup with the slider or type an exact percentage or shelf price (kept between −30% and +50%). Order any number of copies with the quantity box (50 by default).
- **Hit titles.** Titles with a hype curve, ordered and featured on feature tables. Collector editions (Premium) draw collectors.
- **Customers.** Six segments arrive from the left street, the right street and the door side. Impulse buys happen near the walk to the till. Lost sales are recorded with the reason (out of stock, too pricey, not stocked, queue).
- **Staff.** You are staff too, with the job Till or Restock. A till only serves while someone stands on one of its two work spots. Every person has their own checkout and restock speed, and bigger baskets take longer to ring up. Assistants stroll past every shelf while restocking.
- **Hiring.** Three random applicants a day, each with their own speeds and daily wage; a fresh three the next day.
- **Days.** The shop is open 09:00 to 21:00, about four minutes a day at 1×. A day report shows visitors, sales, costs, profit and lost sales.
- **Naming.** A new game asks for your name and the shop's, with random suggestions to keep or replace. Both can be renamed later in the Store window.

### Interface

- **Windows.** Build, Licenses, Stock, Hit titles, Staff, Store and Today are separate draggable windows, each with a header icon and a hotkey (`B`, `L`, `S`, `H`, `T`, `O`, `D`). `Esc` closes the front one and `M` closes them all. Positions are remembered. A red dot on Staff means nobody is on the till.
- **Header.** Status on the left, time controls in the middle (pause/play, 0.5×, 1×, 2×, 4×), window icons and the options cog on the right.
- **Options.** The cog holds Save game, New game, How to play and five dark colour themes (Midnight Ink is the default).
- **Floor.** Staff are drawn large with a role badge (`$` till, books restock) and customers small and soft. Click anyone on the floor to switch them between Till and Restock.
- **Tables.** Fixed column widths, so buttons and typed values never shift a table.

### Saving

- **Save game** keeps the game in the browser and resumes it when the page reopens. A save is the seed plus the command log, replayed on load, so it is exact. **New game** starts over and deletes the save.
- An explicit `?seed=` in the address always starts a fresh, repeatable game.

### Under the hood

- Deterministic fixed-tick simulation (seeded RNG, flow-field navigation) running in a web worker, with a React and canvas front end.
- Content is data (`content/*.json`) checked by schemas and fingerprinted with a SHA-256 hash.
- Text and stored input are sanitised: names are cleaned, bad numbers and oversized orders are refused, and saves, seeds and window positions read from outside are validated before use.
- 85 tests cover the sim, saving and replay, hiring, building, customers and rendering.

### Known limits

- Balance is untuned: prices, license costs, bay costs and footfall are placeholders.
- One assistant at most, and one till.
- There is no autosave; save from the cog.
- A save from before names were added asks for them on load. A save made with different game data is ignored and a new game starts.
- The Dev window only exists when running from `npm run dev`.

