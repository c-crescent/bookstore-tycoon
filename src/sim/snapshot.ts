import type { Content } from '../content/schemas';
import { hypeOn, shelfPrice } from './formulas';
import type { Customer, DayStats, SimState, Speed } from './state';
import { clock, weekday } from './time';

/** Panel data, sent to the UI at about 4 Hz (M0 spec §6.2). */
export interface UiSnapshot {
  day: number;
  weekday: string;
  clock: string;
  speed: Speed;
  awaitingContinue: boolean;
  cash: number;
  reputation: number;
  categories: { id: string; name: string; color: string; backroom: number; shelf: number; capacity: number; avgCost: number; markup: number; price: number }[];
  hits: { id: number; title: string; author: string; category: string; activeFromDay: number; active: boolean; hype: number; backroom: number; onTable: number; sold: number; markup: number; price: number; cost: number }[];
  orders: { id: number; label: string; units: number; arrivesDay: number }[];
  staff: { id: number; name: string; isOwner: boolean; role: 'till' | 'stock'; doing: string }[];
  canHire: boolean;
  wagePerDay: number;
  queueLength: number;
  inStore: number;
  today: DayStats;
  yesterday: DayStats | null;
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
  staff: { id: number; x: number; y: number; isOwner: boolean }[];
  customers: CustomerToken[];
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
    categories: c.categories.map((cat) => {
      const shelves = s.store.fixtures.filter((f) => f.kind === 'shelf' && f.category === cat.id);
      const markup = s.store.markup[cat.id] ?? 0;
      return {
        id: cat.id, name: cat.name, color: cat.color,
        backroom: s.store.pools[cat.id]?.units ?? 0,
        shelf: shelves.reduce((a, f) => a + (f.kind === 'shelf' ? f.units : 0), 0),
        capacity: shelves.reduce((a, f) => a + (f.kind === 'shelf' ? f.capacity : 0), 0),
        avgCost: s.store.pools[cat.id]?.avgCost ?? cat.cost,
        markup,
        price: shelfPrice(cat.rrp, markup),
      };
    }),
    hits: s.store.hits.map((h) => ({
      id: h.id, title: h.title, author: h.author, category: h.category,
      activeFromDay: h.activeFromDay, active: h.activeFromDay <= s.day, hype: hypeOn(h.hype, s.day),
      backroom: h.backroom,
      onTable: s.store.fixtures.reduce((a, f) => a + (f.kind === 'feature' && f.hitId === h.id ? f.units : 0), 0),
      sold: h.sold, markup: h.markup, price: shelfPrice(h.rrp, h.markup), cost: h.cost,
    })),
    staff: s.staff.map((x) => {
      const f = x.task ? s.store.fixtures.find((y) => y.id === x.task!.fixtureId) : null;
      const where = f ? (f.kind === 'shelf' ? (c.categories.find((k) => k.id === f.category)?.name ?? 'shelf') : f.kind === 'feature' ? 'feature table' : '') : '';
      const doing = x.role === 'till' && !x.task ? (s.store.tillQueue.length > 0 ? 'serving the till' : 'at the till')
        : !x.task ? 'idle' : `${x.task.phase === 'walk' ? 'walking to' : 'restocking'} ${where}`;
      return { id: x.id, name: x.isOwner ? 'You (owner)' : 'Assistant', isOwner: x.isOwner, role: x.role, doing };
    }),
    canHire: s.staff.length < 2,
    wagePerDay: c.balance.wagePerHourCents * Math.min(6, c.balance.closeHour - c.balance.openHour),
    queueLength: s.store.tillQueue.length,
    orders: s.orders.map((o) => ({
      id: o.id,
      label: o.kind === 'category' ? (c.categories.find((x) => x.id === o.target)?.name ?? String(o.target)) : (s.store.hits.find((h) => h.id === o.target)?.title ?? 'Hit'),
      units: o.units,
      arrivesDay: o.arrivesDay,
    })),
    inStore: s.customers.length,
    today: s.dayStats,
    yesterday: s.history[s.history.length - 1] ?? null,
  };
}

const PHASE_LABEL: Record<Customer['phase'], string> = {
  enter: 'entering', seek: 'walking to a shelf', browse: 'browsing', decide: 'deciding', impulse: 'impulse look',
  queue: 'in the queue', pay: 'paying', leave: 'leaving',
};

export function renderFrame(s: SimState, c: Content): RenderFrame {
  const catName = (id: string) => c.categories.find((x) => x.id === id)?.name ?? id;
  const wantLabel = (cu: Customer): string => {
    const w = cu.want;
    if (w.kind === 'category') return `wants ${catName(w.category)}`;
    if (w.kind === 'hit') return `wants "${s.store.hits.find((h) => h.id === w.hitId)?.title ?? 'a hit'}"`;
    return 'just browsing';
  };
  const fixtureTip = (f: SimState['store']['fixtures'][number]): string => {
    if (f.kind === 'till') return `Till · ${s.store.tillQueue.length} waiting`;
    if (f.kind === 'shelf') return `${catName(f.category)} shelf · ${f.units}/${f.capacity} · ${(shelfPrice(c.categories.find((x) => x.id === f.category)?.rrp ?? 0, s.store.markup[f.category] ?? 0) / 100).toFixed(2)}`;
    const hit = s.store.hits.find((h) => h.id === f.hitId);
    return hit ? `Feature table · "${hit.title}" · ${f.units}/${f.capacity} · ${(shelfPrice(hit.rrp, hit.markup) / 100).toFixed(2)}` : `Feature table · empty`;
  };
  return {
    tick: s.tick,
    fixtures: s.store.fixtures.map((f) => ({ id: f.id, fill: f.kind === 'till' ? 1 : f.capacity > 0 ? f.units / f.capacity : 0, tip: fixtureTip(f) })),
    staff: s.staff.map((x) => ({ id: x.id, x: x.x, y: x.y, isOwner: x.isOwner })),
    customers: s.customers.map((cu) => ({
      id: cu.id, x: cu.x, y: cu.y, segment: cu.segment, marker: cu.marker, phase: cu.phase,
      tip: `${c.segments.find((x) => x.id === cu.segment)?.name ?? cu.segment} · ${wantLabel(cu)} · ${PHASE_LABEL[cu.phase]} · mood ${cu.mood.toFixed(2)}`,
    })),
  };
}
