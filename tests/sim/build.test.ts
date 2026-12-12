import { untouched } from '../../src/sim/starter';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createSim, createStarterSim, enqueue, flushCommands, hashState, step, type Sim } from '../../src/sim';
import type { Command } from '../../src/sim';
import { discountedUnitCost } from '../../src/sim/formulas';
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
  s.store.hits.reduce((a, h) => a + h.backroom, 0) + s.customers.reduce((a, c) => a + c.basket.length, 0);

describe('the empty start', () => {
  it('starts closed with no furniture, no licenses and the equivalent starting cash', () => {
    const { state } = createSim(content, 1);
    expect(state.awaitingContinue).toBe(true);
    expect(state.store.fixtures).toEqual([]);
    expect(Object.values(state.licenses).every((n) => n === 0)).toBe(true);
    expect(state.cash).toBe(content.balance.startingCashCents);
  });

  it('refuses to open until there is a till and a licensed shelf, and says why', () => {
    const sim = createSim(content, 1);
    expect(send(sim, { t: 'continueDay' })).toMatch(/till/);
    expect(send(sim, { t: 'place', type: 'till', x: 16, y: 12 })).toBeNull();
    expect(send(sim, { t: 'continueDay' })).toMatch(/shelf/);
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 13, y: 7, category: 'fiction' })).toBeNull();
    expect(send(sim, { t: 'continueDay' })).toMatch(/license/);
    expect(uiSnapshot(sim.state, content).openBlockers.join(' ')).toMatch(/license/);
    send(sim, { t: 'buyLicense', category: 'fiction', tier: 'used' });
    send(sim, { t: 'buyLicense', category: 'fiction', tier: 'basic' });
    expect(send(sim, { t: 'continueDay' })).toBeNull();
    expect(sim.state.awaitingContinue).toBe(false);
  });

  it('a used license is enough for a used shelf, but not for a new-books shelf', () => {
    const sim = createSim(content, 1);
    send(sim, { t: 'place', type: 'till', x: 16, y: 12 });
    send(sim, { t: 'place', type: 'shelf-3', x: 13, y: 7, category: 'fiction', grade: 'new' });
    send(sim, { t: 'buyLicense', category: 'fiction', tier: 'used' });
    expect(send(sim, { t: 'continueDay' })).toMatch(/license/);
    send(sim, { t: 'setShelf', id: fixtureAt(sim, 13, 7)!.id, category: 'fiction', grade: 'used' });
    expect(send(sim, { t: 'continueDay' })).toBeNull();
  });

  it('the suggested shop is only for a fresh start: anything bought first refuses it', () => {
    const sim = createSim(content, 3);
    expect(untouched(sim.state)).toBe(true);
    send(sim, { t: 'place', type: 'plant', x: 14, y: 9 });
    expect(untouched(sim.state)).toBe(false);
    expect(send(sim, { t: 'starterShop' })).toMatch(/fresh start/);
    const other = createSim(content, 4);
    send(other, { t: 'buyLicense', category: 'fiction', tier: 'used' });
    expect(send(other, { t: 'starterShop' })).toMatch(/fresh start/);
    const fresh = createSim(content, 5);
    expect(send(fresh, { t: 'starterShop' })).toBeNull();
    expect(untouched(fresh.state)).toBe(false);
  });

  it('the opening order arrives as the shop opens and the shelves are filled', () => {
    const sim = createStarterSim(content, 2);
    const shelves = sim.state.store.fixtures.filter((f) => f.kind === 'shelf');
    expect(shelves.length).toBe(5);
    for (const f of shelves) expect(f.kind === 'shelf' && f.units).toBe(f.capacity);
    expect(sim.state.orders).toEqual([]);
    expect(sim.state.store.pools['fiction']!.units).toBe(150 - 2 * 60); // two fiction shelves
  });
});

describe('licenses', () => {
  it('are bought in order, one tier at a time, and cost money', () => {
    const sim = createSim(content, 1);
    const cash = sim.state.cash;
    expect(send(sim, { t: 'buyLicense', category: 'fiction', tier: 'basic' })).toMatch(/used/);
    expect(send(sim, { t: 'buyLicense', category: 'fiction', tier: 'used' })).toBeNull();
    expect(send(sim, { t: 'buyLicense', category: 'fiction', tier: 'used' })).toMatch(/already/);
    expect(sim.state.cash).toBe(cash - content.licenses.tiers[0]!.cost);
    expect(sim.state.licenses['fiction']).toBe(1);
    expect(sim.state.licenses['kids']).toBe(0);
    sim.state.cash = 0;
    expect(send(sim, { t: 'buyLicense', category: 'fiction', tier: 'basic' })).toMatch(/cash/);
  });

  it('gate ordering: new books need basic, used need used, hits need hits, premium needs premium', () => {
    const sim = createSim(content, 1);
    const order = (grade: 'new' | 'used') => send(sim, { t: 'placeOrder', category: 'fiction', units: 20, distributorId: 'harbour-books', grade });
    expect(order('new')).toMatch(/license/);
    send(sim, { t: 'buyLicense', category: 'fiction', tier: 'used' });
    expect(order('used')).toBeNull();
    expect(order('new')).toMatch(/license/);
    send(sim, { t: 'buyLicense', category: 'fiction', tier: 'basic' });
    expect(order('new')).toBeNull();

    const hit = sim.state.store.hits.find((h) => h.tier === 'hits' && h.category === 'fiction')!;
    const prem = sim.state.store.hits.find((h) => h.tier === 'premium' && h.category === 'fiction')!;
    expect(send(sim, { t: 'orderHit', hitId: hit.id, units: 10 })).toMatch(/hits license/);
    send(sim, { t: 'buyLicense', category: 'fiction', tier: 'hits' });
    expect(send(sim, { t: 'orderHit', hitId: hit.id, units: 10 })).toBeNull();
    expect(send(sim, { t: 'orderHit', hitId: prem.id, units: 5 })).toMatch(/premium license/);
    send(sim, { t: 'buyLicense', category: 'fiction', tier: 'premium' });
    expect(send(sim, { t: 'orderHit', hitId: prem.id, units: 5 })).toBeNull();
  });

  it('an unlicensed hit is not active, a licensed one is', () => {
    const sim = createSim(content, 1);
    const hit = sim.state.store.hits.find((h) => h.tier === 'premium' && h.category === 'comics')!;
    const active = () => uiSnapshot(sim.state, content).hits.find((h) => h.id === hit.id)!.active;
    expect(active()).toBe(false);
    for (const tier of ['used', 'basic', 'hits', 'premium'] as const) send(sim, { t: 'buyLicense', category: 'comics', tier });
    expect(active()).toBe(true);
  });

  it('customers do not walk to a shelf whose category is unlicensed: the sale is lost as not stocked', () => {
    const sim = createStarterSim(content, 3);
    // Only fiction is licensed; the other three shelves are decoration.
    sim.state.licenses['nonfiction'] = 0;
    sim.state.licenses['kids'] = 0;
    sim.state.licenses['comics'] = 0;
    step(sim, perDay);
    const day = sim.state.history[0]!;
    const notStocked = (c: string) => day.lost.not_stocked[c] ?? 0;
    expect(notStocked('kids') + notStocked('nonfiction') + notStocked('comics')).toBeGreaterThan(20);
    expect(day.unitsByCategory['kids'] ?? 0).toBe(0);
    expect(day.unitsByCategory['fiction']).toBeGreaterThan(0);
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
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 15, y: 10, category: 'fiction' })).toMatch(/cash/);
  });

  it('refuses locked floor, the street, the door, other pieces and the edge', () => {
    const sim = createSim(content, 1);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 3, y: 9, category: 'fiction' })).toMatch(/not open/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 11, y: 9, category: 'fiction' })).toMatch(/not open/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 17, y: 14, category: 'fiction' })).toMatch(/street/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 17, y: 13, category: 'fiction' })).toMatch(/door/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 35, y: 9, category: 'fiction' })).toMatch(/not open|fit/);
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 34, y: 9, category: 'fiction' })).toMatch(/fit/);
    expect(send(sim, { t: 'place', type: 'shelf-2', x: 14, y: 9, category: 'fiction' })).toBeNull();
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 15, y: 9, category: 'fiction' })).toMatch(/already/);
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 15, y: 10 })).toMatch(/category/);
  });

  it('allows only one till, and turned pieces use their rotated footprint', () => {
    const sim = createSim(content, 1);
    expect(send(sim, { t: 'place', type: 'till', x: 16, y: 12 })).toBeNull();
    expect(send(sim, { t: 'place', type: 'till', x: 20, y: 12 })).toMatch(/only have 1/);
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 21, y: 7, rot: 1, category: 'kids' })).toBeNull();
    const shelf = fixtureAt(sim, 21, 7)!;
    expect(shelf.tiles.map((t) => [t % 36, Math.floor(t / 36)])).toEqual([[21, 7], [21, 8], [21, 9]]);
    expect(shelf.kind === 'shelf' && shelf.capacity).toBe(60);
  });

  it('refuses a piece that would cut off another from the door', () => {
    const sim = createSim(content, 1);
    expect(send(sim, { t: 'place', type: 'shelf-3', x: 13, y: 12, category: 'fiction' })).toBeNull();
    // Shelves on both sides of the doorway are fine, but filling the tiles in front of it would seal the room.
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 16, y: 13, category: 'fiction' })).toBeNull();
    expect(send(sim, { t: 'place', type: 'shelf-1', x: 19, y: 13, category: 'fiction' })).toBeNull();
    expect(send(sim, { t: 'place', type: 'shelf-2', x: 17, y: 12, category: 'fiction' })).toMatch(/cut off/);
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

  it('selling refunds 60% and returns the books to the backroom', () => {
    const sim = createStarterSim(content, 5);
    const shelf = fixtureAt(sim, 12, 6)!;
    const pool = sim.state.store.pools['fiction']!;
    const before = pool.units;
    const cash = sim.state.cash;
    const books = stock(sim.state);
    expect(send(sim, { t: 'sell', id: shelf.id })).toBeNull();
    expect(sim.state.cash).toBe(cash + Math.round(22500 * content.furniture.sellBackShare));
    expect(pool.units).toBe(before + 60);
    expect(stock(sim.state)).toBe(books);
    expect(sim.state.store.fixtures.some((f) => f.id === shelf.id)).toBe(false);
  });

  it('changing what a shelf holds sends its books back first', () => {
    const sim = createStarterSim(content, 6);
    const shelf = fixtureAt(sim, 12, 6)!;
    const books = stock(sim.state);
    expect(send(sim, { t: 'setShelf', id: shelf.id, category: 'comics', grade: 'used' })).toBeNull();
    expect(shelf.kind === 'shelf' && [shelf.category, shelf.grade, shelf.units]).toEqual(['comics', 'used', 0]);
    expect(stock(sim.state)).toBe(books);
    expect(send(sim, { t: 'setShelf', id: 9999, category: 'comics', grade: 'new' })).toMatch(/not a shelf/);
  });

  it('cash always equals the ledger, furniture and licenses included', () => {
    const sim = createStarterSim(content, 7);
    step(sim, 2000);
    send(sim, { t: 'sell', id: fixtureAt(sim, 16, 9)!.id });
    send(sim, { t: 'place', type: 'plant', x: 18, y: 10 });
    send(sim, { t: 'buyLicense', category: 'fiction', tier: 'hits' });
    step(sim, 2000);
    const L = sim.state.ledger;
    expect(sim.state.cash).toBe(content.balance.startingCashCents + L.revenue - L.purchases - L.wages - L.rent - L.utilities - L.expansions - L.furniture - L.licenses);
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
    for (let i = 0; i < 400; i++) {
      step(sim, 5);
      for (const cu of sim.state.customers) expect(sim.nav.walkable[cu.tile]).toBe(true);
    }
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

  it('is deterministic with building commands in the log', () => {
    const run = () => {
      const sim = createStarterSim(content, 10);
      step(sim, 1500);
      send(sim, { t: 'sell', id: fixtureAt(sim, 15, 6)!.id });
      send(sim, { t: 'place', type: 'shelf-2', x: 15, y: 6, category: 'kids', grade: 'new' });
      step(sim, perDay);
      return hashState(sim.state);
    };
    expect(run()).toBe(run());
  });
});

describe('used books', () => {
  it('cost a fraction of new ones, sell at a lower price, and are tracked in their own pool', () => {
    const sim = createStarterSim(content, 11);
    send(sim, { t: 'hire' }); // the owner works the till, so an assistant restocks
    // A used fiction shelf on the empty floor, stocked from a used order.
    expect(send(sim, { t: 'place', type: 'shelf-2', x: 13, y: 11, category: 'fiction', grade: 'used' })).toBeNull();
    expect(send(sim, { t: 'placeOrder', category: 'fiction', units: 50, distributorId: 'harbour-books', grade: 'used' })).toBeNull();
    const dist = content.distributors[0]!;
    const unit = discountedUnitCost(Math.round(899 * content.licenses.usedCostShare), 50, dist.discountTiers);
    step(sim, perDay); // delivered next morning, so run a second day
    enqueue(sim, { t: 'continueDay' });
    step(sim, 200);
    const pool = sim.state.store.pools['fiction:used']!;
    expect(pool.avgCost).toBe(unit);
    const held = pool.units + sim.state.store.fixtures.reduce((a, f) => a + (f.kind === 'shelf' && f.grade === 'used' ? f.units : 0), 0);
    expect(held).toBeLessThanOrEqual(50); // a few may already have sold
    expect(held).toBeGreaterThan(30);
    const prices = new Set<number>();
    for (let i = 0; i < perDay - 300; i++) {
      step(sim, 1);
      for (const cu of sim.state.customers) for (const l of cu.basket) if (l.stock === 'fiction:used') { prices.add(l.price); expect(l.cost).toBe(unit); }
    }
    expect([...prices]).toEqual([Math.round(1499 * content.licenses.usedRrpShare)]);
  });

  it('are chosen more by students than by commuters when a category has both grades', () => {
    const picks: Record<string, { used: number; all: number }> = { students: { used: 0, all: 0 }, commuters: { used: 0, all: 0 } };
    for (let seed = 1; seed <= 8; seed++) {
      const sim = createStarterSim(content, seed);
      send(sim, { t: 'place', type: 'shelf-2', x: 13, y: 11, category: 'fiction', grade: 'used' });
      const seen = new Set<number>();
      for (let d = 0; d < 3; d++) {
        for (let i = 0; i < perDay; i += 10) {
          step(sim, 10);
          for (const cu of sim.state.customers) {
            const f = sim.state.store.fixtures.find((x) => x.id === cu.targetFixture);
            if (cu.phase !== 'seek' || cu.want.kind !== 'category' || cu.want.category !== 'fiction' || f?.kind !== 'shelf' || seen.has(cu.id)) continue;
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
