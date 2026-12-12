import type { Content } from '../src/content/schemas';
import type { Command } from '../src/sim/commands';
import { shopLevel } from '../src/sim/level';
import { lineId } from '../src/sim/lines';
import type { DayStats, SimState } from '../src/sim/state';

/**
 * Scripted players for the headless runner. They act only through commands,
 * at the end of each day, like a player reading the day report.
 *
 * - none:    never orders (stock runs out).
 * - average: the balance workbook's "average play": replace what sold that day,
 *            and keep max(30, 2 days of sales) copies of each hit in hand from 2 days
 *            before it is asked for. The workbook assumes average play never runs dry.
 */
export type Policy = 'none' | 'average';

export function botSetup(c: Content, markup: number): Command[] {
  if (markup === 0) return [];
  return c.genres.map((cat) => ({ t: 'setMarkup', genre: cat.id, markup }));
}

/** Per run: hit id → copies sold at the previous day end. */
const soldAtLastDayEnd = new WeakMap<SimState, Map<number, number>>();

export function botDayEnd(policy: Policy, s: SimState, c: Content, day: DayStats, hireDay = 5): Command[] {
  const cmds: Command[] = [];
  // The workbook's first hire; s.day is already the coming day here.
  if (s.day >= hireDay && s.staff.length < 2 && shopLevel(s, c) >= c.levels.assistantLevel) cmds.push({ t: 'hire' });
  if (policy === 'none') return cmds;
  const dist = c.distributors[0]!;
  let soldBefore = soldAtLastDayEnd.get(s);
  if (!soldBefore) soldAtLastDayEnd.set(s, (soldBefore = new Map()));
  for (const cat of c.genres) {
    const sold = day.unitsByGenre[cat.id] ?? 0;
    if (sold > 0) cmds.push({ t: 'placeOrder', genre: cat.id, units: Math.max(dist.minOrder, sold), distributorId: dist.id });
  }
  for (const h of s.store.hits) {
    if (h.tier !== 'hits' || s.day < h.activeFromDay - 2) continue; // the bot ignores collector editions
    // Hits only for the genres it sells, once the shop's level allows them.
    const owned = s.licenses[h.genre] ?? 0;
    if (owned < 1 || shopLevel(s, c) < c.licenses.tiers[1]!.minLevel) continue;
    if (owned < 2) cmds.push({ t: 'buyLicense', genre: h.genre, tier: 'hits' });
    const onTable = s.store.fixtures.reduce((a, f) => a + (f.kind === 'feature' && f.hitId === h.id ? f.units : 0), 0);
    const onOrder = s.orders.filter((o) => o.kind === 'hit' && o.target === h.id).reduce((a, o) => a + o.units, 0);
    const have = h.storage + onTable + onOrder;
    const target = Math.max(30, 2 * (h.sold - (soldBefore.get(h.id) ?? 0)));
    soldBefore.set(h.id, h.sold);
    if (have < target) cmds.push({ t: 'orderHit', hitId: h.id, units: target - have });
  }
  return cmds;
}

/**
 * Before there is an assistant, the owner does both jobs: restock while nobody is waiting and
 * something on display is running low, otherwise stand at the till. Call it through the day.
 */
export function botTick(s: SimState, c: Content): Command[] {
  const me = s.staff[0]!;
  if (s.staff.length > 1) return me.role === 'till' ? [] : [{ t: 'assignStaff', staffId: me.id, role: 'till' }];
  const waiting = s.customers.some((x) => x.phase === 'queue' || x.phase === 'pay');
  const low = s.store.fixtures.some((f) => f.kind === 'shelf' && f.genre !== null && f.units < f.capacity * c.balance.restock.belowShare && (s.store.pools[lineId(f.genre, f.grade)]?.units ?? 0) > 0);
  const role = !waiting && low ? 'stock' : 'till';
  return me.role === role ? [] : [{ t: 'assignStaff', staffId: me.id, role }];
}
