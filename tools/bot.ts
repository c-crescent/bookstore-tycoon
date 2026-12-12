import type { Content } from '../src/content/schemas';
import type { Command } from '../src/sim/commands';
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
  return c.categories.map((cat) => ({ t: 'setMarkup', category: cat.id, markup }));
}

/** Per run: hit id → copies sold at the previous day end. */
const soldAtLastDayEnd = new WeakMap<SimState, Map<number, number>>();

export function botDayEnd(policy: Policy, s: SimState, c: Content, day: DayStats, hireDay = 5): Command[] {
  const cmds: Command[] = [];
  // The workbook's first hire; s.day is already the coming day here.
  if (s.day >= hireDay && s.staff.length < 2) cmds.push({ t: 'hire' });
  if (policy === 'none') return cmds;
  const dist = c.distributors[0]!;
  let soldBefore = soldAtLastDayEnd.get(s);
  if (!soldBefore) soldAtLastDayEnd.set(s, (soldBefore = new Map()));
  for (const cat of c.categories) {
    const sold = day.unitsByCategory[cat.id] ?? 0;
    if (sold > 0) cmds.push({ t: 'placeOrder', category: cat.id, units: Math.max(dist.minOrder, sold), distributorId: dist.id });
  }
  for (const h of s.store.hits) {
    if (h.tier !== 'hits' || s.day < h.activeFromDay - 2) continue; // the bot ignores collector editions
    if ((s.licenses[h.category] ?? 0) < 3) cmds.push({ t: 'buyLicense', category: h.category, tier: 'hits' });
    const onTable = s.store.fixtures.reduce((a, f) => a + (f.kind === 'feature' && f.hitId === h.id ? f.units : 0), 0);
    const onOrder = s.orders.filter((o) => o.kind === 'hit' && o.target === h.id).reduce((a, o) => a + o.units, 0);
    const have = h.backroom + onTable + onOrder;
    const target = Math.max(30, 2 * (h.sold - (soldBefore.get(h.id) ?? 0)));
    soldBefore.set(h.id, h.sold);
    if (have < target) cmds.push({ t: 'orderHit', hitId: h.id, units: target - have });
  }
  return cmds;
}
