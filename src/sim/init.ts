import type { Content } from '../content/schemas';
import { seedRng } from './rng';
import type { DayStats, SimState } from './state';
import { LOST_REASONS } from './state';
import { GRADES, lineCost, lineId } from './lines';
import { parseLayout } from './store';

export function newDayStats(day: number, c: Content): DayStats {
  const lost = {} as DayStats['lost'];
  for (const r of LOST_REASONS) lost[r] = Object.fromEntries(c.genres.map((x) => [x.id, 0]));
  return {
    day, visitors: 0, visitorsBySegment: {}, visitorsByHour: Array(c.balance.closeHour - c.balance.openHour).fill(0),
    departed: 0, visitTicks: 0, peakInStore: 0, served: 0, queueTicks: 0,
    unitsByGenre: Object.fromEntries(c.genres.map((x) => [x.id, 0])),
    buyers: 0, unitsSold: 0, impulseUnits: 0, revenue: 0, cogs: 0, wages: 0, rent: 0, utilities: 0, purchases: 0, furniture: 0, licenses: 0, expansions: 0, lost,
  };
}

export function newStaff(id: number, isOwner: boolean, role: 'till' | 'stock', tile: number, w: number, who: { name: string; checkout: number; restock: number } = { name: 'You', checkout: 1, restock: 1 }): SimState['staff'][number] {
  return { id, ...who, isOwner, role, tile, next: -1, x: (tile % w) + 0.5, y: Math.floor(tile / w) + 0.5, task: null, dest: null, loop: 0, duty: false };
}

export function createState(c: Content, seed: number): SimState {
  let nextId = 1;
  const id = () => nextId++;
  const layout = parseLayout(c);
  const b = c.balance;

  // One storage pool and one markup per stock line (new and used copies of each genre).
  const pools: SimState['store']['pools'] = {};
  const markup: SimState['store']['markup'] = {};
  for (const cat of c.genres) {
    for (const g of GRADES) {
      pools[lineId(cat.id, g)] = { units: 0, avgCost: lineCost(c, cat.id, g) };
      markup[lineId(cat.id, g)] = 0;
    }
  }

  const hits = c.hits.map((h) => ({
    id: id(), key: h.id, title: h.title, author: h.author, genre: h.genre, rrp: h.rrp, cost: h.cost,
    tier: h.tier, affinity: { ...(h.segmentAffinity ?? {}) },
    activeFromDay: h.hype.startDay, hype: { ...h.hype }, markup: 0, storage: 0, sold: 0,
  }));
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
    // The shop starts closed, so the player can set it up first (build, licenses, a stock order).
    awaitingContinue: true,
    nextId,
    cash: b.startingCashCents,
    reputation: b.reputation.start,
    licenses: Object.fromEntries(c.genres.map((x) => [x.id, 0])),
    store: { ...layout, salesCents: 0, expansions: [], pools, hits, markup, tillQueue: [] },
    customers: [],
    staff,
    playerName: 'You',
    storeName: 'Your bookshop',
    named: false,
    candidates: [],
    orders: [],
    orderedToday: 0,
    ledger: { revenue: 0, cogs: 0, wages: 0, rent: 0, utilities: 0, purchases: 0, expansions: 0, furniture: 0, licenses: 0 },
    dayStats: newDayStats(1, c),
    history: [],
    result: null,
  };
}
