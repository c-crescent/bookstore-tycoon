import type { SimState } from '../state';

/** Orders that are due go into storage. Genre stock updates the pool's average cost. */
export function deliveries(s: SimState): void {
  const due = s.orders.filter((o) => o.arrivesTick <= s.tick);
  if (due.length === 0) return;
  s.orders = s.orders.filter((o) => o.arrivesTick > s.tick);
  for (const o of due) {
    if (o.kind === 'category') {
      const pool = s.store.pools[o.target as string];
      if (!pool) continue;
      const units = pool.units + o.units;
      pool.avgCost = Math.round((pool.units * pool.avgCost + o.units * o.unitCost) / units);
      pool.units = units;
    } else {
      const hit = s.store.hits.find((h) => h.id === o.target);
      if (hit) hit.storage += o.units;
    }
  }
}
