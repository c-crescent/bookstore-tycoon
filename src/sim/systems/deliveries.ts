import type { SimState } from '../state';

/** Orders due today arrive at opening time. Genre stock updates the pool's average cost. */
export function deliveries(s: SimState): void {
  if (s.tickOfDay !== 0) return;
  const due = s.orders.filter((o) => o.arrivesDay <= s.day);
  if (due.length === 0) return;
  s.orders = s.orders.filter((o) => o.arrivesDay > s.day);
  for (const o of due) {
    if (o.kind === 'category') {
      const pool = s.store.pools[o.target as string];
      if (!pool) continue;
      const units = pool.units + o.units;
      pool.avgCost = Math.round((pool.units * pool.avgCost + o.units * o.unitCost) / units);
      pool.units = units;
    } else {
      const hit = s.store.hits.find((h) => h.id === o.target);
      if (hit) hit.backroom += o.units;
    }
  }
}
