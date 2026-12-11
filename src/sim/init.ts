import type { Content } from '../content/schemas';
import { seedRng } from './rng';
import type { DayStats, SimState } from './state';
import { LOST_REASONS } from './state';
import { parseLayout } from './store';

export function newDayStats(day: number, c: Content): DayStats {
  const lost = {} as DayStats['lost'];
  for (const r of LOST_REASONS) lost[r] = Object.fromEntries(c.categories.map((x) => [x.id, 0]));
  return {
    day, visitors: 0, visitorsBySegment: {}, visitorsByHour: Array(c.balance.closeHour - c.balance.openHour).fill(0),
    departed: 0, visitTicks: 0, peakInStore: 0, served: 0, queueTicks: 0,
    unitsByCategory: Object.fromEntries(c.categories.map((x) => [x.id, 0])),
    buyers: 0, unitsSold: 0, impulseUnits: 0, revenue: 0, cogs: 0, wages: 0, rent: 0, utilities: 0, lost,
  };
}

export function newStaff(id: number, isOwner: boolean, role: 'till' | 'stock', tile: number, w: number): SimState['staff'][number] {
  return { id, isOwner, role, tile, next: -1, x: (tile % w) + 0.5, y: Math.floor(tile / w) + 0.5, task: null };
}

export function createState(c: Content, seed: number): SimState {
  let nextId = 1;
  const id = () => nextId++;
  const layout = parseLayout(c, id);
  const b = c.balance;

  const pools: SimState['store']['pools'] = {};
  const markup: SimState['store']['markup'] = {};
  let openingCost = 0;
  for (const cat of c.categories) {
    pools[cat.id] = { units: c.store.openingStockPerCategory, avgCost: cat.cost };
    markup[cat.id] = 0;
    openingCost += cat.cost * c.store.openingStockPerCategory;
  }
  // Fill shelves from the backroom at the start.
  for (const f of layout.fixtures) {
    if (f.kind !== 'shelf') continue;
    const pool = pools[f.category]!;
    const n = Math.min(f.capacity, pool.units);
    f.units = n;
    pool.units -= n;
  }

  const hits = c.hits.map((h) => ({ id: id(), key: h.id, title: h.title, author: h.author, category: h.category, rrp: h.rrp, cost: h.cost, activeFromDay: h.hype.startDay, hype: { ...h.hype }, markup: 0, backroom: 0, sold: 0 }));
  const entrance = layout.entranceTiles[0] ?? 0;
  const staff = [newStaff(id(), true, 'till', entrance, layout.w)];

  return {
    version: 1,
    seed,
    contentHash: c.hash,
    rng: seedRng(seed),
    tickOfDay: 0,
    tick: 0,
    day: 1,
    speed: 1,
    awaitingContinue: false,
    nextId,
    cash: b.startingCashCents - openingCost,
    reputation: b.reputation.start,
    store: { ...layout, pools, hits, markup, tillQueue: [] },
    customers: [],
    staff,
    orders: [],
    ledger: { revenue: 0, cogs: 0, wages: 0, rent: 0, utilities: 0, purchases: openingCost },
    dayStats: newDayStats(1, c),
    history: [],
  };
}
