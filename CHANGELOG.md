# Changelog

All notable changes to Corners, Margins & Pages. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/), with `-alpha` while the game is still being shaped.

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

