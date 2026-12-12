import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createSim, createStarterSim, enqueue, flushCommands, step, type Sim } from '../../src/sim';
import type { Command } from '../../src/sim';
import { workSpots } from '../../src/sim/footprint';
import { discountedUnitCost } from '../../src/sim/formulas';
import type { Customer } from '../../src/sim/state';
import { startSeeking } from '../../src/sim/systems/customerAI';
import { uiSnapshot } from '../../src/sim/snapshot';
import { ticksPerDay } from '../../src/sim/time';

const content = loadContent();
const perDay = ticksPerDay(content.balance);

/** Sends a command and returns its refusal message (or null). */
function send(sim: Sim, cmd: Command): string | null {
  enqueue(sim, cmd);
  return flushCommands(sim)[0] ?? null;
}

function fixtureAt(sim: Sim, x: number, y: number) {
  const t = y * sim.state.store.w + x;
  return sim.state.store.fixtures.find((f) => f.tiles.includes(t));
}

const stock = (s: Sim['state']) =>
  s.store.fixtures.reduce((a, f) => a + (f.kind === 'till' ? 0 : f.units), 0) + Object.values(s.store.pools).reduce((a, p) => a + p.units, 0) +
  s.store.hits.reduce((a, h) => a + h.storage, 0) + s.customers.reduce((a, c) => a + c.basket.length, 0);

/** A new shop past every level, for placing any piece. */
function veteran(): Sim {
  const sim = createSim(content, 1);
  sim.state.store.salesCents = 100_000_00;
  return sim;
}

describe('the empty start', () => {
  it('starts closed with no furniture, no licenses and the equivalent starting cash', () => {
    const { state } = createSim(content, 1);
    expect(state.awaitingContinue).toBe(true);
    expect(state.store.fixtures).toEqual([]);
    expect(Object.values(state.licenses).every((n) => n === 0)).toBe(true);
    expect(state.cash).toBe(content.balance.startingCashCents);
  });

  it('refuses to open until there is a till and a licensed shelf, and says why', () => {
    const sim = veteran();
    expect(send(sim, { t: 'continueDay' })).toMatch(/till/);
    expect(send(sim, { t: 'place', type: 'till', x: 16, y: 12 })).toBeNull();
    expect(send(sim, { t: 'continueDay' })).toMatch(/shelf/);
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 13, y: 7, genre: 'crime' })).toBeNull();
    expect(send(sim, { t: 'continueDay' })).toMatch(/license/);
    expect(uiSnapshot(sim.state, content).openBlockers.join(' ')).toMatch(/license/);
    send(sim, { t: 'buyLicense', genre: 'crime', tier: 'genre' });
    expect(send(sim, { t: 'continueDay' })).toBeNull();
    expect(sim.state.awaitingContinue).toBe(false);
  });

  it('one genre license covers both new and used books', () => {
    const sim = createSim(content, 1);
    send(sim, { t: 'buyLicense', genre: 'crime', tier: 'genre' });
    for (const grade of ['new', 'used'] as const) expect(send(sim, { t: 'placeOrder', genre: 'crime', units: 20, distributorId: 'harbour-books', grade })).toBeNull();
  });

  it('the opening order arrives as the shop opens and the shelves are filled', () => {
    const sim = createStarterSim(content, 2);
    const shelves = sim.state.store.fixtures.filter((f) => f.kind === 'shelf');
    expect(shelves.length).toBe(6);
    for (const f of shelves) expect(f.kind === 'shelf' && f.units).toBe(f.capacity);
    expect(sim.state.orders).toEqual([]);
    expect(sim.state.store.pools['crime']!.units).toBe(120 - 2 * 40); // two crime shelves
  });

  it('empty shelves are filled from storage as each later day opens; part-filled ones are left', () => {
    const sim = createStarterSim(content, 2);
    const [empty, part] = sim.state.store.fixtures.filter((f) => f.kind === 'shelf' && f.genre === 'crime');
    if (empty?.kind !== 'shelf' || part?.kind !== 'shelf') throw new Error('expected two crime shelves');
    step(sim, ticksPerDay(content.balance));
    empty.units = 0;
    part.units = 1;
    sim.state.store.pools['crime']!.units = 100;
    expect(send(sim, { t: 'continueDay' })).toBeNull();
    expect(empty.units).toBe(empty.capacity);
    expect(part.units).toBe(1);
    expect(sim.state.store.pools['crime']!.units).toBe(100 - empty.capacity);
  });
});

/** Sales that put a new shop at the given level. */
const reach = (sim: Sim, level: number) => { sim.state.store.salesCents = content.levels.levels[level - 1]!.xp * 100; };
const price = (level: number) => content.levels.levels[level - 1]!.genreLicenseCents;

describe('licenses', () => {
  it('a genre is bought once, at its level\'s price, and each genre separately', () => {
    const sim = createSim(content, 1);
    const cash = sim.state.cash;
    expect(send(sim, { t: 'buyLicense', genre: 'crime', tier: 'genre' })).toBeNull();
    expect(send(sim, { t: 'buyLicense', genre: 'crime', tier: 'genre' })).toMatch(/already/);
    expect(sim.state.cash).toBe(cash - price(1)!);
    expect(sim.state.licenses['crime']).toBe(1);
    expect(sim.state.licenses['romance']).toBe(0);
    sim.state.cash = 0;
    expect(send(sim, { t: 'buyLicense', genre: 'romance', tier: 'genre' })).toMatch(/cash/);
  });

  it('are locked until the shop reaches the level, exactly on the threshold', () => {
    const sim = createSim(content, 1);
    const fantasy = () => send(sim, { t: 'buyLicense', genre: 'fantasy', tier: 'genre' });
    sim.state.store.salesCents = content.levels.levels[1]!.xp * 100 - 1;
    expect(fantasy()).toMatch(/level 2/);
    sim.state.store.salesCents += 1;
    expect(fantasy()).toBeNull();
    send(sim, { t: 'buyLicense', genre: 'crime', tier: 'genre' });
    expect(send(sim, { t: 'buyLicense', genre: 'crime', tier: 'hits' })).toMatch(/level 3/);
  });

  it('gate ordering: hits need the genre license, then Hits, then Premium', () => {
    const sim = createSim(content, 1);
    reach(sim, 6);
    const hit = sim.state.store.hits.find((h) => h.tier === 'hits' && h.genre === 'romance')!;
    const prem = sim.state.store.hits.find((h) => h.tier === 'premium' && h.genre === 'romance')!;
    expect(send(sim, { t: 'placeOrder', genre: 'romance', units: 20, distributorId: 'harbour-books' })).toMatch(/license/);
    expect(send(sim, { t: 'buyLicense', genre: 'romance', tier: 'hits' })).toMatch(/genre license first/);
    send(sim, { t: 'buyLicense', genre: 'romance', tier: 'genre' });
    expect(send(sim, { t: 'orderHit', hitId: hit.id, units: 10 })).toMatch(/hits license/);
    send(sim, { t: 'buyLicense', genre: 'romance', tier: 'hits' });
    expect(send(sim, { t: 'orderHit', hitId: hit.id, units: 10 })).toBeNull();
    expect(send(sim, { t: 'orderHit', hitId: prem.id, units: 5 })).toMatch(/premium license/);
    send(sim, { t: 'buyLicense', genre: 'romance', tier: 'premium' });
    expect(send(sim, { t: 'orderHit', hitId: prem.id, units: 5 })).toBeNull();
  });

  it('every genre has a hit title of its own', () => {
    for (const g of content.genres) expect(content.hits.filter((h) => h.genre === g.id && h.tier === 'hits'), g.id).toHaveLength(1);
  });

  it('an unlicensed hit is not active, a licensed one is', () => {
    const sim = createSim(content, 1);
    reach(sim, 6);
    const hit = sim.state.store.hits.find((h) => h.tier === 'premium' && h.genre === 'comics')!;
    const active = () => uiSnapshot(sim.state, content).hits.find((h) => h.id === hit.id)!.active;
    expect(active()).toBe(false);
    for (const tier of ['genre', 'hits', 'premium'] as const) send(sim, { t: 'buyLicense', genre: 'comics', tier });
    expect(active()).toBe(true);
  });

  it('customers ask mostly for genres on the shelves, sometimes for other open ones, never for locked ones', () => {
    const sim = createStarterSim(content, 3);
    reach(sim, 2); // the starter shop shelves every level 1 genre, so open level 2 to have others to ask for
    step(sim, perDay);
    const day = sim.state.history[0]!;
    const notStocked = Object.entries(day.lost.not_stocked).filter(([, n]) => n > 0).map(([id]) => id);
    expect(notStocked.length).toBeGreaterThan(0);
    for (const id of notStocked) expect(content.genres.find((g) => g.id === id)!.level).toBe(2);
    const other = Object.values(day.lost.not_stocked).reduce((a, n) => a + n, 0);
    expect(other).toBeLessThan(day.visitors * 0.25);
  });
});

describe('XP and shop level', () => {
  it('the bigger shelf and table open at level 10', () => {
    const sim = createSim(content, 1);
    reach(sim, 9);
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 13, y: 7, genre: 'crime' })).toMatch(/level 10/);
    expect(send(sim, { t: 'place', type: 'feature-2', x: 16, y: 9 })).toMatch(/level 10/);
    reach(sim, 10);
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 13, y: 7, genre: 'crime' })).toBeNull();
    expect(send(sim, { t: 'place', type: 'feature-2', x: 16, y: 9 })).toBeNull();
  });

  it('every level but 5 and 10 opens three genres', () => {
    for (let level = 1; level <= content.levels.levels.length; level++) {
      expect(content.genres.filter((g) => g.level === level), `level ${level}`).toHaveLength(level === 5 || level === 10 ? 0 : 3);
    }
  });

  it('a sale is XP, a sell-back and debug cash are not', () => {
    const sim = createStarterSim(content, 5);
    step(sim, perDay);
    expect(sim.state.store.salesCents).toBe(sim.state.history[0]!.revenue);
    const before = sim.state.store.salesCents;
    send(sim, { t: 'debug', op: 'addCash', value: 1_000_000 });
    send(sim, { t: 'sell', id: fixtureAt(sim, 12, 6)!.id });
    expect(sim.state.store.salesCents).toBe(before);
    const shop = uiSnapshot(sim.state, content).shop;
    expect([shop.level, shop.xp]).toEqual([1, Math.floor(before / 100)]);
  });

  it('the day report says when yesterday\'s sales reached a new level', () => {
    const sim = createStarterSim(content, 5);
    sim.state.store.salesCents = content.levels.levels[1]!.xp * 100 - 1;
    step(sim, perDay);
    expect(uiSnapshot(sim.state, content).shop).toMatchObject({ level: 2, levelledUpYesterday: true });
  });
});

describe('bulk discounts and feature tables', () => {
  it('count everything ordered that day, across genres', () => {
    const sim = createSim(content, 1);
    for (const genre of ['crime', 'romance']) send(sim, { t: 'buyLicense', genre, tier: 'genre' });
    send(sim, { t: 'placeOrder', genre: 'crime', units: 45, distributorId: 'harbour-books' });
    send(sim, { t: 'placeOrder', genre: 'romance', units: 5, distributorId: 'harbour-books' });
    const cost = content.genres.find((g) => g.id === 'romance')!.cost;
    expect(sim.state.orders[1]!.unitCost).toBe(discountedUnitCost(cost, 50, content.distributors[0]!.discountTiers));
    expect(sim.state.orders[1]!.unitCost).toBeLessThan(cost);
  });

  it('a table shows the hit chosen for it, and none other', () => {
    const sim = createStarterSim(content, 9);
    const [first, second] = sim.state.store.hits as [Sim['state']['store']['hits'][number], Sim['state']['store']['hits'][number]];
    first.storage = 40;
    second.storage = 10;
    const table = sim.state.store.fixtures.find((f) => f.kind === 'feature')!;
    expect(send(sim, { t: 'setTable', id: table.id, hitId: second.id })).toBeNull();
    sim.state.store.salesCents = 100_000_00;
    send(sim, { t: 'hire' });
    step(sim, 1500);
    expect(table.kind === 'feature' && table.hitId).toBe(second.id);
    expect(first.storage).toBe(40);
  });
});

describe('placing furniture', () => {
  it('charges the price and refuses when there is no cash', () => {
    const sim = createSim(content, 1);
    const cash = sim.state.cash;
    expect(send(sim, { t: 'place', type: 'plant', x: 15, y: 9 })).toBeNull();
    expect(sim.state.cash).toBe(cash - 2500);
    expect(sim.state.store.decor).toHaveLength(1);
    sim.state.cash = 100;
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 15, y: 10, genre: 'crime' })).toMatch(/cash/);
  });

  it('refuses locked floor, the street, the door, other pieces and the edge', () => {
    const sim = veteran();
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 3, y: 9, genre: 'crime' })).toMatch(/not open/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 11, y: 9, genre: 'crime' })).toMatch(/not open/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 17, y: 14, genre: 'crime' })).toMatch(/street/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 17, y: 13, genre: 'crime' })).toMatch(/door/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 35, y: 9, genre: 'crime' })).toMatch(/not open|fit/);
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 34, y: 9, genre: 'crime' })).toMatch(/fit/);
    expect(send(sim, { t: 'place', type: 'shelf-2', x: 14, y: 9, genre: 'crime' })).toBeNull();
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 15, y: 9, genre: 'crime' })).toMatch(/already/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 15, y: 10 })).toMatch(/genre/);
  });

  it('allows only one till, and turned pieces use their rotated footprint', () => {
    const sim = veteran();
    expect(send(sim, { t: 'place', type: 'till', x: 16, y: 12 })).toBeNull();
    expect(send(sim, { t: 'place', type: 'till', x: 20, y: 12 })).toMatch(/only have 1/);
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 21, y: 7, rot: 1, genre: 'childrens' })).toBeNull();
    const shelf = fixtureAt(sim, 21, 7)!;
    expect(shelf.tiles.map((t) => [t % 36, Math.floor(t / 36)])).toEqual([[21, 7], [21, 8], [21, 9]]);
    expect(shelf.kind === 'shelf' && shelf.capacity).toBe(60);
  });

  it('refuses a piece that would cut off another from the door', () => {
    const sim = veteran();
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 13, y: 12, genre: 'crime' })).toBeNull();
    // Shelves on both sides of the doorway are fine, but filling the tiles in front of it would seal the room.
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 16, y: 13, genre: 'crime' })).toBeNull();
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 19, y: 13, genre: 'crime' })).toBeNull();
    expect(send(sim, { t: 'place', type: 'shelf-2', x: 17, y: 12, genre: 'crime' })).toMatch(/cut off/);
    expect(sim.state.store.fixtures).toHaveLength(3);
    expect(sim.state.store.grid[12 * 36 + 17]!.kind).toBe('floor');
    // Moving the first one into the way is refused too, and nothing changes.
    expect(send(sim, { t: 'place', type: 'till', x: 14, y: 9 })).toBeNull();
    expect(send(sim, { t: 'move', id: fixtureAt(sim, 13, 12)!.id, x: 17, y: 12, rot: 0 })).toMatch(/cut off/);
    expect(fixtureAt(sim, 13, 12)).toBeDefined();
  });
});

describe('moving, selling and re-assigning', () => {
  it('moving is free and keeps the stock; it can turn a piece', () => {
    const sim = createStarterSim(content, 4);
    const shelf = fixtureAt(sim, 12, 6)!;
    const units = shelf.kind === 'shelf' ? shelf.units : -1;
    const cash = sim.state.cash;
    expect(send(sim, { t: 'move', id: shelf.id, x: 13, y: 11, rot: 0 })).toBeNull();
    expect(sim.state.cash).toBe(cash);
    expect(fixtureAt(sim, 12, 6)).toBeUndefined();
    expect(fixtureAt(sim, 13, 11)?.id).toBe(shelf.id);
    expect(shelf.kind === 'shelf' && shelf.units).toBe(units);
    expect(sim.state.store.grid[6 * 36 + 12]!.kind).toBe('floor');
    expect(send(sim, { t: 'move', id: shelf.id, x: 3, y: 11, rot: 0 })).toMatch(/not open/);
  });

  it('selling refunds 60% and returns the books to storage', () => {
    const sim = createStarterSim(content, 5);
    const shelf = fixtureAt(sim, 12, 6)!;
    const pool = sim.state.store.pools['crime']!;
    const before = pool.units;
    const cash = sim.state.cash;
    const books = stock(sim.state);
    expect(send(sim, { t: 'sell', id: shelf.id })).toBeNull();
    expect(sim.state.cash).toBe(cash + Math.round(15000 * content.furniture.sellBackShare));
    expect(pool.units).toBe(before + 40);
    expect(stock(sim.state)).toBe(books);
    expect(sim.state.store.fixtures.some((f) => f.id === shelf.id)).toBe(false);
  });

  it('changing what a shelf holds sends its books back first', () => {
    const sim = createStarterSim(content, 6);
    const shelf = fixtureAt(sim, 12, 6)!;
    const books = stock(sim.state);
    expect(send(sim, { t: 'setShelf', id: shelf.id, genre: 'comics', grade: 'used' })).toBeNull();
    expect(shelf.kind === 'shelf' && [shelf.genre, shelf.grade, shelf.units]).toEqual(['comics', 'used', 0]);
    expect(stock(sim.state)).toBe(books);
    expect(send(sim, { t: 'setShelf', id: 9999, genre: 'comics', grade: 'new' })).toMatch(/not a shelf/);
  });
});

describe('changing the shop while it is open', () => {
  it('keeps every book and keeps customers walking when a shelf is sold or moved mid-day', () => {
    const sim = createStarterSim(content, 8);
    step(sim, 2500);
    expect(sim.state.customers.length).toBeGreaterThan(0);
    const start = stock(sim.state) + sim.state.history.reduce((a, d) => a + d.unitsSold, 0) + sim.state.dayStats.unitsSold;
    send(sim, { t: 'sell', id: fixtureAt(sim, 15, 6)!.id });
    send(sim, { t: 'move', id: fixtureAt(sim, 21, 6)!.id, x: 18, y: 9, rot: 0 });
    const stuck: number[] = [];
    for (let i = 0; i < 400; i++) {
      step(sim, 5);
      for (const cu of sim.state.customers) if (!sim.nav.walkable[cu.tile]) stuck.push(cu.id);
    }
    expect(stuck).toEqual([]);
    step(sim, perDay);
    expect(sim.state.customers).toHaveLength(0);
    const end = stock(sim.state) + sim.state.history.reduce((a, d) => a + d.unitsSold, 0) + sim.state.dayStats.unitsSold;
    expect(end).toBe(start);
  });

  it('selling the till sends queued customers away with their books put back', () => {
    const sim = createStarterSim(content, 9);
    for (const x of sim.state.staff) x.role = 'stock'; // nobody serves, so a queue builds
    for (let i = 0; i < 3000 && sim.state.store.tillQueue.length === 0; i++) step(sim, 1); // until somebody is waiting
    expect(sim.state.store.tillQueue.length).toBeGreaterThan(0);
    const books = stock(sim.state);
    send(sim, { t: 'sell', id: sim.state.store.fixtures.find((f) => f.kind === 'till')!.id });
    expect(sim.state.store.tillQueue).toEqual([]);
    expect(stock(sim.state)).toBe(books);
    expect(sim.state.customers.every((cu) => cu.phase !== 'queue' && cu.basket.length === 0 || cu.phase === 'seek' || cu.phase === 'browse' || cu.phase === 'enter' || cu.phase === 'leave')).toBe(true);
    step(sim, perDay);
    expect(sim.state.customers).toHaveLength(0);
  });
});

describe('used books', () => {
  it('cost a fraction of new ones, sell at a lower price, and are tracked in their own pool', () => {
    const sim = createStarterSim(content, 11);
    sim.state.store.salesCents = 100_000_00;
    send(sim, { t: 'hire' }); // the owner works the till, so an assistant restocks
    // A used crime shelf on the empty floor, stocked from a used order.
    expect(send(sim, { t: 'place', type: 'shelf-2', x: 13, y: 11, genre: 'crime', grade: 'used' })).toBeNull();
    expect(send(sim, { t: 'placeOrder', genre: 'crime', units: 50, distributorId: 'harbour-books', grade: 'used' })).toBeNull();
    const dist = content.distributors[0]!;
    // The discount counts the opening order, placed the same day.
    const unit = discountedUnitCost(Math.round(899 * content.licenses.usedCostShare), sim.state.orderedToday, dist.discountTiers);
    step(sim, perDay); // the first day is not open yet: run it and into the next
    enqueue(sim, { t: 'continueDay' });
    step(sim, 200);
    const pool = sim.state.store.pools['crime:used']!;
    expect(pool.avgCost).toBe(unit);
    const held = pool.units + sim.state.store.fixtures.reduce((a, f) => a + (f.kind === 'shelf' && f.grade === 'used' ? f.units : 0), 0);
    expect(held).toBeLessThanOrEqual(50); // a few may already have sold
    expect(held).toBeGreaterThan(30);
    const prices = new Set<number>();
    for (let i = 0; i < perDay - 300; i++) {
      step(sim, 1);
      for (const cu of sim.state.customers) for (const l of cu.basket) if (l.stock === 'crime:used') { prices.add(l.price); expect(l.cost).toBe(unit); }
    }
    expect([...prices]).toEqual([Math.round(1499 * content.licenses.usedRrpShare)]);
  });

  it('are chosen more by students than by commuters when a genre has both grades', () => {
    const picks: Record<string, { used: number; all: number }> = { students: { used: 0, all: 0 }, commuters: { used: 0, all: 0 } };
    for (let seed = 1; seed <= 4; seed++) {
      const sim = createStarterSim(content, seed);
      send(sim, { t: 'place', type: 'shelf-2', x: 13, y: 11, genre: 'crime', grade: 'used' });
      const seen = new Set<number>();
      for (let d = 0; d < 2; d++) {
        for (let i = 0; i < perDay; i += 10) {
          // Keep every shelf full: an empty one is passed over whatever the segment's taste.
          for (const f of sim.state.store.fixtures) if (f.kind === 'shelf') f.units = f.capacity;
          step(sim, 10);
          for (const cu of sim.state.customers) {
            const f = sim.state.store.fixtures.find((x) => x.id === cu.targetFixture);
            if (cu.phase !== 'seek' || cu.want.kind !== 'genre' || cu.want.genre !== 'crime' || f?.kind !== 'shelf' || seen.has(cu.id)) continue;
            seen.add(cu.id);
            const p = picks[cu.segment];
            if (p) { p.all++; if (f.grade === 'used') p.used++; }
          }
        }
        enqueue(sim, { t: 'continueDay' });
      }
    }
    expect(picks.students!.all).toBeGreaterThan(20);
    expect(picks.commuters!.all).toBeGreaterThan(20);
    expect(picks.students!.used / picks.students!.all).toBeGreaterThan(picks.commuters!.used / picks.commuters!.all);
  });
});

describe('till facing', () => {
  it('puts the work spots above, right, below or left of the till as it is turned', () => {
    const sim = createStarterSim(content, 3);
    const { w, h } = sim.state.store;
    const floor = sim.state.store.grid.map(() => ({ kind: 'floor' as const, fixtureId: null }));
    const at = (x: number, y: number) => y * w + x;
    const flat = [at(10, 8), at(11, 8)], upright = [at(10, 8), at(10, 9)];
    expect(workSpots({ w, h }, floor, flat, 0)).toEqual([at(10, 7), at(11, 7)]);
    expect(workSpots({ w, h }, floor, upright, 1)).toEqual([at(11, 8), at(11, 9)]);
    expect(workSpots({ w, h }, floor, flat, 2)).toEqual([at(10, 9), at(11, 9)]);
    expect(workSpots({ w, h }, floor, upright, 3)).toEqual([at(9, 8), at(9, 9)]);
  });

  it('takes a turn to facing below and moves the spots there', () => {
    const sim = createStarterSim(content, 3);
    const till = sim.state.store.fixtures.find((f) => f.kind === 'till')!;
    const { w } = sim.state.store;
    expect(send(sim, { t: 'move', id: till.id, x: 15, y: 11, rot: 2 })).toBeNull();
    expect(sim.nav.tillSpots.get(till.id)).toEqual([12 * w + 15, 12 * w + 16]);
  });
});

describe('shelf choice and lost sales', () => {
  it('passes over an empty shelf when another of the genre has copies', () => {
    const sim = createStarterSim(content, 3);
    send(sim, { t: 'place', type: 'shelf-2', x: 13, y: 11, genre: 'crime', grade: 'used' });
    let seeks = 0;
    for (let i = 0; i < perDay; i++) {
      for (const f of sim.state.store.fixtures) if (f.kind === 'shelf') f.units = f.grade === 'used' ? 0 : f.capacity;
      step(sim, 1);
      for (const cu of sim.state.customers) {
        const f = sim.state.store.fixtures.find((x) => x.id === cu.targetFixture);
        if (cu.phase !== 'seek' || cu.want.kind !== 'genre' || cu.want.genre !== 'crime' || f?.kind !== 'shelf') continue;
        seeks++;
        expect(f.grade).toBe('new');
      }
    }
    expect(seeks).toBeGreaterThan(0);
  });

  it('sends a hit want to the table showing that title, not just the nearest table', () => {
    const sim = createStarterSim(content, 3);
    sim.state.store.salesCents = 100_000_00; // past every level
    expect(send(sim, { t: 'place', type: 'feature-1', x: 13, y: 11 })).toBeNull();
    const [wanted, other] = sim.state.store.hits;
    const tables = sim.state.store.fixtures.filter((f) => f.kind === 'feature');
    expect(tables).toHaveLength(2);
    // The wanted title sits on each table in turn, so one of the two is the farther one.
    for (const holder of tables) {
      for (const t of tables) Object.assign(t, { hitId: t === holder ? wanted!.id : other!.id, units: 5 });
      const customer = { tile: sim.state.store.entranceTiles[0]!, want: { kind: 'hit', hitId: wanted!.id }, segment: 'students' } as Customer;
      startSeeking(sim.state, { content, nav: sim.nav }, customer);
      expect(customer.targetFixture).toBe(holder.id);
    }
  });

  it('counts a miss on a full shelf as not found, not as out of stock', () => {
    const sim = createStarterSim(content, 3);
    for (let i = 0; i < perDay; i++) {
      for (const f of sim.state.store.fixtures) if (f.kind === 'shelf') f.units = f.capacity;
      step(sim, 1);
    }
    const total = (r: Record<string, number>) => Object.values(r).reduce((a, n) => a + n, 0);
    const day = sim.state.history[0] ?? sim.state.dayStats;
    expect(total(day.lost.not_found)).toBeGreaterThan(0);
    expect(total(day.lost.out_of_stock)).toBe(0);
  });
});
