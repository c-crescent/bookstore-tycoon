import { occupied } from './build';
import { dailyWage } from './hiring';
import type { Content, TierId } from '../content/schemas';
import { hypeOn, reputationFootfall, shelfPrice } from './formulas';
import { openBlockers } from './build';
import { GRADES, hasTier, lineCost, lineId, lineLicensed, lineRrp } from './lines';
import { expansionBlock, expansionTotals } from './store';
import { levelFor, shopLevel, xpFor } from './level';
import type { Customer, DayStats, Grade, ScenarioResult, SimState, Speed } from './state';
import { goalDays, totalSales } from './goals';
import { clock, ticksPerDay, weekday } from './time';

/** Panel data, sent to the UI at about 4 Hz (M0 spec §6.2). */
export interface UiSnapshot {
  day: number;
  weekday: string;
  clock: string;
  speed: Speed;
  awaitingContinue: boolean;
  cash: number;
  reputation: number;
  /** Foot traffic from reputation compared with a new shop's, as a fraction (0.1 = +10%). */
  reputationTraffic: number;
  genres: { id: string; name: string; color: string; level: number }[];
  /** The shop's level and XP (sales in dollars). `xpFrom` and `xpNext` bound the current level; `xpNext` is null at the top. */
  shop: { level: number; xp: number; xpFrom: number; xpNext: number | null; levelledUpYesterday: boolean; unlocks: string[] };
  /** The level an assistant needs. */
  hireLevel: number;
  /** Genre copies ordered today, and the discount schedule they count towards. */
  orderedToday: number;
  discountTiers: { fromUnits: number; discount: number }[];
  /** One row per genre and grade (new, used). */
  lines: { id: string; genre: string; grade: Grade; name: string; color: string; licensed: boolean; storage: number; shelf: number; capacity: number; avgCost: number; unitCost: number; rrp: number; markup: number; price: number }[];
  /** Per genre: the level its license needs, how many tiers are owned, and each tier. `none`: the genre has no title for it. */
  licenses: { genre: string; name: string; color: string; needs: number; level: number; tiers: { id: TierId; name: string; description: string; cost: number; needs: number; state: 'owned' | 'next' | 'later' | 'none' }[] }[];
  /** Why the shop can't open yet (only while it is closed). */
  openBlockers: string[];
  hits: { id: number; title: string; author: string; genre: string; tier: 'hits' | 'premium'; licensed: boolean; activeFromDay: number; active: boolean; hype: number; storage: number; onTable: number; sold: number; markup: number; price: number; rrp: number; cost: number }[];
  orders: { id: number; label: string; units: number; arrives: string }[];
  staff: { id: number; name: string; isOwner: boolean; role: 'till' | 'stock'; checkout: number; restock: number; doing: string }[];
  canHire: boolean;
  playerName: string;
  storeName: string;
  /** False until the player has named themselves and the shop (a new game asks first). */
  named: boolean;
  /** Smallest genre order the distributor accepts. */
  minOrder: number;
  /** Today's applicants, with what each would cost a day. */
  candidates: { id: number; name: string; checkout: number; restock: number; wage: number }[];
  expansions: { id: string; name: string; description: string; cost: number; owned: boolean; footfallBonus: number; rentPerWeek: number; block: string | null }[];
  /** Open floor tiles, and the share of the warehouse they cover. */
  footfallBonus: number;
  floorTiles: number;
  warehouseTiles: number;
  queueLength: number;
  inStore: number;
  today: DayStats;
  yesterday: DayStats | null;
  /** The scenario being played, and how far along its goal is (null if it has none). */
  scenario: { id: string; name: string; city: string; stars: [string, string, string] };
  goal: { weeks: number; targetsCents: [number, number, number]; sales: number; daysDone: number; daysTotal: number } | null;
  /** Set once the goal has been judged. */
  result: ScenarioResult | null;
}

export interface CustomerToken {
  id: number;
  x: number;
  y: number;
  segment: string;
  marker: Customer['marker'];
  phase: Customer['phase'];
  /** Debug tooltip text: segment, want, phase, mood. */
  tip: string;
}

/** Per-frame data for the floor renderer. Week 5 may pack customers into a Float32Array. */
export interface RenderFrame {
  tick: number;
  fixtures: { id: number; fill: number; tip: string }[];
  staff: { id: number; x: number; y: number; isOwner: boolean; role: 'till' | 'stock' }[];
  customers: CustomerToken[];
  /** Tiles someone is on or stepping onto: nothing can be put there. */
  busy: number[];
}

export function uiSnapshot(s: SimState, c: Content): UiSnapshot {
  return {
    day: s.day,
    weekday: weekday(s.day),
    clock: clock(c.balance, s.tickOfDay).label,
    speed: s.speed,
    awaitingContinue: s.awaitingContinue,
    cash: s.cash,
    reputation: s.reputation,
    reputationTraffic: reputationFootfall(s.reputation, c.balance) / reputationFootfall(c.balance.reputation.start, c.balance) - 1,
    genres: c.genres.map((cat) => ({ id: cat.id, name: cat.name, color: cat.color, level: cat.level })),
    shop: shopProgress(s, c),
    orderedToday: s.orderedToday,
    discountTiers: c.distributors[0]!.discountTiers,
    lines: c.genres.flatMap((cat) => GRADES.map((g) => {
      const id = lineId(cat.id, g);
      const shelves = s.store.fixtures.filter((f) => f.kind === 'shelf' && f.genre === cat.id && f.grade === g);
      const markup = s.store.markup[id] ?? 0;
      return {
        id, genre: cat.id, grade: g, name: g === 'used' ? `${cat.name} (used)` : cat.name, color: cat.color,
        licensed: lineLicensed(s, cat.id),
        storage: s.store.pools[id]?.units ?? 0,
        shelf: shelves.reduce((a, f) => a + (f.kind === 'shelf' ? f.units : 0), 0),
        capacity: shelves.reduce((a, f) => a + (f.kind === 'shelf' ? f.capacity : 0), 0),
        avgCost: s.store.pools[id]?.avgCost ?? lineCost(c, cat.id, g),
        unitCost: lineCost(c, cat.id, g),
        markup,
        rrp: lineRrp(c, cat.id, g),
        price: shelfPrice(lineRrp(c, cat.id, g), markup),
      };
    })),
    licenses: c.genres.map((cat) => {
      const level = s.licenses[cat.id] ?? 0;
      return {
        genre: cat.id, name: cat.name, color: cat.color, needs: cat.level, level,
        tiers: c.licenses.tiers.map((t, i) => {
          const none = t.id !== 'genre' && !s.store.hits.some((h) => h.genre === cat.id && h.tier === t.id);
          return {
            id: t.id, name: t.name, description: t.description,
            cost: i === 0 ? c.levels.levels[cat.level - 1]!.genreLicenseCents! : t.cost,
            needs: i === 0 ? cat.level : t.minLevel,
            state: none ? 'none' as const : i < level ? 'owned' as const : i === level ? 'next' as const : 'later' as const,
          };
        }),
      };
    }),
    openBlockers: s.awaitingContinue ? openBlockers(s) : [],
    hits: s.store.hits.map((h) => ({
      id: h.id, title: h.title, author: h.author, genre: h.genre, tier: h.tier, licensed: hasTier(s, h.genre, h.tier),
      activeFromDay: h.activeFromDay, active: h.activeFromDay <= s.day && hasTier(s, h.genre, h.tier), hype: hypeOn(h.hype, s.day),
      storage: h.storage,
      onTable: s.store.fixtures.reduce((a, f) => a + (f.kind === 'feature' && f.hitId === h.id ? f.units : 0), 0),
      sold: h.sold, markup: h.markup, price: shelfPrice(h.rrp, h.markup), rrp: h.rrp, cost: h.cost,
    })),
    staff: s.staff.map((x) => {
      const f = x.task ? s.store.fixtures.find((y) => y.id === x.task!.fixtureId) : null;
      const where = f ? (f.kind === 'shelf' ? (c.genres.find((k) => k.id === f.genre)?.name ?? 'shelf') : f.kind === 'feature' ? 'feature table' : '') : '';
      const doing = x.role === 'till' ? (x.duty ? (s.store.tillQueue.length > 0 ? 'serving the till' : 'at the till') : x.dest === null ? 'no till spot free' : 'heading to the till')
        : x.dest !== null ? 'walking over'
        : !x.task ? 'idle' : `${x.task.phase === 'walk' ? 'walking to' : 'restocking'} ${where}`;
      return { id: x.id, name: x.isOwner ? `${x.name} (owner)` : x.name, isOwner: x.isOwner, role: x.role, checkout: x.checkout, restock: x.restock, doing };
    }),
    canHire: s.staff.length < 2 && shopLevel(s, c) >= c.levels.assistantLevel,
    hireLevel: c.levels.assistantLevel,
    playerName: s.playerName,
    storeName: s.storeName,
    named: s.named,
    minOrder: c.distributors.find((d) => d.id === 'harbour-books')?.minOrder ?? 1,
    candidates: s.candidates.map((x) => ({ id: x.id, name: x.name, checkout: x.checkout, restock: x.restock, wage: dailyWage(c, x.checkout, x.restock) })),
    expansions: c.store.expansions.map((e) => ({
      id: e.id, name: e.name, description: e.description, cost: e.cost, owned: s.store.expansions.includes(e.id),
      footfallBonus: e.footfallBonus, rentPerWeek: e.rentPerWeekCents, block: expansionBlock(s, e),
    })),
    footfallBonus: expansionTotals(s, c).footfallBonus,
    floorTiles: s.store.grid.filter((t) => t.kind !== 'locked' && t.kind !== 'wall' && t.kind !== 'street').length,
    warehouseTiles: s.store.grid.length,
    queueLength: s.store.tillQueue.length,
    orders: s.orders.map((o) => ({
      id: o.id,
      label: o.kind === 'genre' ? (c.genres.find((x) => x.id === String(o.target).split(':')[0])?.name ?? String(o.target)) + (String(o.target).endsWith(':used') ? ' (used)' : '') : (s.store.hits.find((h) => h.id === o.target)?.title ?? 'Hit'),
      units: o.units,
      // A time today, or "at opening" when it cannot get here before closing.
      arrives: !s.awaitingContinue && s.tickOfDay + o.arrivesTick - s.tick < ticksPerDay(c.balance)
        ? `at ${clock(c.balance, s.tickOfDay + o.arrivesTick - s.tick).label}` : 'at opening',
    })),
    inStore: s.customers.length,
    today: s.dayStats,
    yesterday: s.history[s.history.length - 1] ?? null,
    scenario: { id: c.scenario.id, name: c.scenario.name, city: c.scenario.city, stars: c.scenario.stars },
    goal: c.scenario.goal ? { weeks: c.scenario.goal.weeks, targetsCents: c.scenario.goal.targetsCents, sales: totalSales(s), daysDone: s.history.length, daysTotal: goalDays(c) } : null,
    result: s.result,
  };
}

function shopProgress(s: SimState, c: Content): UiSnapshot['shop'] {
  const level = shopLevel(s, c);
  const yesterday = s.history[s.history.length - 1];
  const genres = c.genres.filter((g) => g.level === level).map((g) => g.name);
  const furniture = c.furniture.items.filter((i) => i.minLevel === level && level > 1).map((i) => i.name);
  return {
    level,
    unlocks: [
      ...(genres.length ? [`New genres to license: ${genres.join(', ')}.`] : []),
      ...(level === c.levels.assistantLevel ? ['You can now hire an assistant (Staff window).'] : []),
      ...(furniture.length ? [`New in Build: ${furniture.join(', ')}.`] : []),
    ],
    xp: xpFor(s.store.salesCents),
    xpFrom: c.levels.levels[level - 1]!.xp,
    xpNext: c.levels.levels[level]?.xp ?? null,
    levelledUpYesterday: s.awaitingContinue && !!yesterday && level > levelFor(c, s.store.salesCents - yesterday.revenue),
  };
}

const PHASE_LABEL: Record<Customer['phase'], string> = {
  enter: 'entering', seek: 'walking to a shelf', browse: 'browsing', decide: 'deciding', impulse: 'impulse look',
  queue: 'in the queue', pay: 'paying', leave: 'leaving',
};

export function renderFrame(s: SimState, c: Content): RenderFrame {
  const catName = (id: string) => c.genres.find((x) => x.id === id)?.name ?? id;
  const wantLabel = (cu: Customer): string => {
    const w = cu.want;
    if (w.kind === 'genre') return `wants ${catName(w.genre)}`;
    if (w.kind === 'hit') return `wants "${s.store.hits.find((h) => h.id === w.hitId)?.title ?? 'a hit'}"`;
    return 'just browsing';
  };
  const fixtureTip = (f: SimState['store']['fixtures'][number]): string => {
    if (f.kind === 'till') return `Till · ${s.store.tillQueue.length} waiting`;
    if (f.kind === 'shelf') {
      if (f.genre === null) return 'Shelf · no genre';
      const line = lineId(f.genre, f.grade);
      const note = lineLicensed(s, f.genre) ? '' : ' · no license';
      return `${catName(f.genre)}${f.grade === 'used' ? ' (used)' : ''} shelf · ${f.units}/${f.capacity} · ${(shelfPrice(lineRrp(c, f.genre, f.grade), s.store.markup[line] ?? 0) / 100).toFixed(2)}${note}`;
    }
    const hit = s.store.hits.find((h) => h.id === f.hitId);
    return hit ? `Feature table · "${hit.title}" · ${f.units}/${f.capacity} · ${(shelfPrice(hit.rrp, hit.markup) / 100).toFixed(2)}` : `Feature table · empty`;
  };
  return {
    tick: s.tick,
    busy: [...occupied(s)],
    fixtures: s.store.fixtures.map((f) => ({ id: f.id, fill: f.kind === 'till' ? 1 : f.capacity > 0 ? f.units / f.capacity : 0, tip: fixtureTip(f) })),
    staff: s.staff.map((x) => ({ id: x.id, x: x.x, y: x.y, isOwner: x.isOwner, role: x.role })),
    customers: s.customers.map((cu) => ({
      id: cu.id, x: cu.x, y: cu.y, segment: cu.segment, marker: cu.marker, phase: cu.phase,
      tip: `${c.segments.find((x) => x.id === cu.segment)?.name ?? cu.segment} · ${wantLabel(cu)} · ${PHASE_LABEL[cu.phase]} · mood ${cu.mood.toFixed(2)}`,
    })),
  };
}
