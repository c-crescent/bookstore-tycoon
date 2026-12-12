import { STARTER_CASH_CENTS } from '../../src/sim/starter';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createSim, createStarterSim, enqueue, step, type Sim } from '../../src/sim';
import { type LostReason, type SimState } from '../../src/sim/state';
import { TICKS_PER_HOUR, ticksPerDay } from '../../src/sim/time';
import { starterCommands } from '../../src/sim/starter';

const content = loadContent();
const perDay = ticksPerDay(content.balance);

const lostHist = (s: SimState, r: LostReason) => s.history.reduce((a, d) => a + Object.values(d.lost[r]).reduce((x, y) => x + y, 0), 0);

/** Every copy in the shop: shelves, feature tables, storage and customers' baskets. */
function stockCount(s: SimState): number {
  let n = 0;
  for (const f of s.store.fixtures) if (f.kind !== 'till') n += f.units;
  for (const p of Object.values(s.store.pools)) n += p.units;
  for (const h of s.store.hits) n += h.storage;
  for (const cu of s.customers) n += cu.basket.length;
  return n;
}

function runDays(sim: Sim, days: number): void {
  for (let d = 0; d < days; d++) {
    step(sim, perDay);
    enqueue(sim, { t: 'continueDay' });
  }
  step(sim, 0);
}

describe('buying and the till (M0 week 3)', () => {
  it('cash always equals the ledger', () => {
    const sim = createStarterSim(content, 3);
    for (let d = 0; d < 3; d++) {
      for (let i = 0; i < perDay; i += TICKS_PER_HOUR) {
        step(sim, TICKS_PER_HOUR);
        const L = sim.state.ledger;
        expect(sim.state.cash).toBe(STARTER_CASH_CENTS + L.revenue - L.purchases - L.wages - L.rent - L.utilities - L.expansions - L.furniture - L.licenses);
      }
      enqueue(sim, { t: 'placeOrder', genre: 'crime', units: 20, distributorId: content.distributors[0]!.id });
      if (d === 0) {
        sim.state.store.salesCents = 10_000_00;
        enqueue(sim, { t: 'place', type: 'plant', x: 18, y: 10 });
        enqueue(sim, { t: 'buyLicense', genre: 'crime', tier: 'hits' });
      }
      enqueue(sim, { t: 'continueDay' });
    }
    expect(sim.state.ledger.furniture).toBeGreaterThan(0);
    expect(sim.state.ledger.revenue).toBeGreaterThan(0);
  });

  it('customers buy, queue and pay; sold copies leave the stock and nothing else does', () => {
    const sim = createStarterSim(content, 5);
    const before = stockCount(sim.state);
    step(sim, perDay);
    const st = sim.state.history[0]!;
    expect(st.buyers).toBeGreaterThan(10);
    expect(st.served).toBe(st.buyers);
    expect(st.revenue).toBeGreaterThan(0);
    expect(st.cogs).toBeGreaterThan(0);
    expect(st.cogs).toBeLessThan(st.revenue);
    expect(Object.values(st.unitsByGenre).reduce((a, n) => a + n, 0)).toBe(st.unitsSold);
    expect(stockCount(sim.state)).toBe(before - st.unitsSold);
    expect(sim.state.customers).toHaveLength(0);
  });

  it('empty shelves lose sales as out of stock', () => {
    const sim = createStarterSim(content, 6);
    // Empty storage too, so nobody can refill the shelves.
    for (const f of sim.state.store.fixtures) if (f.kind === 'shelf') f.units = 0;
    for (const p of Object.values(sim.state.store.pools)) p.units = 0;
    step(sim, perDay);
    const st = sim.state.history[0]!;
    expect(Object.values(st.lost.out_of_stock).reduce((a, n) => a + n, 0)).toBeGreaterThan(20);
    expect(st.unitsSold).toBe(0);
  });

  it('high prices lose sales as too pricey, and sell fewer books', () => {
    const plain = createStarterSim(content, 7);
    const dear = createStarterSim(content, 7);
    for (const cat of content.genres) enqueue(dear, { t: 'setMarkup', genre: cat.id, markup: 0.4 });
    runDays(plain, 2);
    runDays(dear, 2);
    expect(lostHist(plain.state, 'too_pricey')).toBe(0);
    expect(lostHist(dear.state, 'too_pricey')).toBeGreaterThan(10);
    const units = (s: SimState) => s.history.reduce((a, d) => a + d.unitsSold, 0);
    expect(units(dear.state)).toBeLessThan(units(plain.state));
  });

  it('a hit nobody ordered is lost as not stocked once it is asked for', () => {
    const sim = createStarterSim(content, 8);
    const hit = sim.state.store.hits[0]!;
    sim.state.store.salesCents = 10_000_00; // hits open at level 3
    enqueue(sim, { t: 'buyLicense', genre: hit.genre, tier: 'hits' }); // asked for only once the shop is licensed for hits
    sim.state.day = hit.hype.peakDay; // full hype, so plenty of hit wants
    step(sim, perDay);
    expect(Object.values(sim.state.history[0]!.lost.not_stocked).reduce((a, n) => a + n, 0)).toBeGreaterThan(5);
  });

  it('an ordered hit goes on the feature table and sells at RRP × (1 + markup)', () => {
    const sim = createStarterSim(content, 9);
    sim.state.store.salesCents = 100_000_00; // past every level
    enqueue(sim, { t: 'hire' }); // the owner works the till, so an assistant puts the copies out
    const hit = sim.state.store.hits[0]!;
    sim.state.store.salesCents = 10_000_00; // hits open at level 3
    enqueue(sim, { t: 'buyLicense', genre: hit.genre, tier: 'hits' });
    sim.state.day = hit.activeFromDay - 1;
    enqueue(sim, { t: 'orderHit', hitId: hit.id, units: 25 });
    enqueue(sim, { t: 'setHitMarkup', hitId: hit.id, markup: 0.1 });
    step(sim, perDay);
    enqueue(sim, { t: 'continueDay' });
    step(sim, 300); // the owner walks to the table and puts the copies out
    const table = sim.state.store.fixtures.find((f) => f.kind === 'feature');
    expect(table?.kind === 'feature' && table.hitId).toBe(hit.id);
    // Every copy taken from the table carries the hit's price.
    const prices = new Set<number>();
    for (let i = 0; i < perDay - 301; i++) {
      step(sim, 1);
      for (const cu of sim.state.customers) for (const l of cu.basket) if (l.hitId === hit.id) prices.add(l.price);
    }
    expect(hit.sold).toBeGreaterThan(0);
    expect(sim.state.dayStats.lost.not_stocked[hit.genre] ?? 0).toBe(0);
    expect([...prices]).toEqual([Math.round(hit.rrp * 1.1)]);
  });

  it('with nobody on the till, customers give up, lose sales as queue and put the books back', () => {
    const sim = createStarterSim(content, 10);
    for (const x of sim.state.staff) x.role = 'stock';
    const before = stockCount(sim.state);
    step(sim, perDay);
    const st = sim.state.history[0]!;
    expect(st.unitsSold).toBe(0);
    expect(st.revenue).toBe(0);
    expect(Object.values(st.lost.queue).reduce((a, n) => a + n, 0)).toBeGreaterThan(5);
    expect(stockCount(sim.state)).toBe(before);
  });
});

describe('deliveries', () => {
  const order = (sim: ReturnType<typeof createSim>) => enqueue(sim, { t: 'placeOrder', genre: 'crime', units: 10, distributorId: 'harbour-books' });

  it('arrives one game hour after an order placed while open', () => {
    const sim = createSim(content, 1);
    for (const cmd of starterCommands(content)) enqueue(sim, cmd);
    enqueue(sim, { t: 'continueDay' });
    step(sim, 100);
    order(sim);
    step(sim, 600);
    expect(sim.state.orders).toHaveLength(1);
    step(sim, 1);
    expect(sim.state.orders).toEqual([]);
  });

  it('arrives at the next opening when the shop closes first', () => {
    const sim = createSim(content, 1);
    for (const cmd of starterCommands(content)) enqueue(sim, cmd);
    enqueue(sim, { t: 'continueDay' });
    step(sim, ticksPerDay(content.balance) - 10);
    order(sim);
    step(sim, 10);
    expect(sim.state.orders).toHaveLength(1);
    enqueue(sim, { t: 'continueDay' });
    step(sim, 1);
    expect(sim.state.orders).toEqual([]);
  });
});


describe('two shelves of a genre', () => {
  it('judge stock together, so a thin second shelf does not read as running low', () => {
    let visitors = 0, outOfStock = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const sim = createSim(content, seed);
      // 50 copies over two 40-book shelves a genre: one gets 40, the other only 10.
      const genres = ['crime', 'romance', 'thriller'];
      for (const [i, genre] of genres.entries()) {
        enqueue(sim, { t: 'buyLicense', genre, tier: 'genre' });
        enqueue(sim, { t: 'place', type: 'shelf-2', x: 12 + i * 3, y: 6, genre });
        enqueue(sim, { t: 'place', type: 'shelf-2', x: 12 + i * 3, y: 9, genre });
        enqueue(sim, { t: 'placeOrder', genre, units: 50, distributorId: content.distributors[0]!.id });
      }
      enqueue(sim, { t: 'place', type: 'till', x: 20, y: 12 });
      enqueue(sim, { t: 'continueDay' });
      step(sim, perDay);
      const day = sim.state.history[0]!;
      visitors += day.visitors;
      outOfStock += Object.values(day.lost.out_of_stock).reduce((a, n) => a + n, 0);
    }
    expect(outOfStock / visitors).toBeLessThan(0.05);
  });
});
