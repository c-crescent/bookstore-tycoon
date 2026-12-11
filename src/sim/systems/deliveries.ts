import type { SimState } from '../state';

/** Orders due today arrive at opening time. Genre stock updates the pool's average cost. */
export function deliveries(s: SimState): void {
  if (s.tickOfDay !== 0) return;
  const due = s.orders.filter((o) => o.arrivesDay <= s.day);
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
  overnightRestock(s);
}

/**
 * Stand-in until staff restock in week 4: before opening, shelves are topped up from
 * the backroom, and each feature table shows the active hit with the most copies.
 */
export function overnightRestock(s: SimState): void {
  for (const f of s.store.fixtures) {
    if (f.kind === 'shelf') {
      const pool = s.store.pools[f.category];
      if (!pool) continue;
      const n = Math.min(f.capacity - f.units, pool.units);
      f.units += n;
      pool.units -= n;
    } else if (f.kind === 'feature') {
      // Copies left on the table go back to the backroom, then the best hit goes out.
      const current = s.store.hits.find((h) => h.id === f.hitId);
      if (current) current.backroom += f.units;
      f.units = 0;
      f.hitId = null;
      const ranked = [...s.store.hits]
        .filter((h) => h.backroom > 0)
        .sort((a, b) => Number(b.activeFromDay <= s.day) - Number(a.activeFromDay <= s.day) || b.backroom - a.backroom || a.id - b.id);
      const pick = ranked[0];
      if (!pick) continue;
      const n = Math.min(f.capacity, pick.backroom);
      f.hitId = pick.id;
      f.units = n;
      pick.backroom -= n;
    }
  }
}
