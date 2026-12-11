import type { RenderFrame } from '../sim/snapshot';

/** Positions between two frames. Jumps of more than 3 tiles (a new day) are not smoothed. */
export function blend(cur: RenderFrame, prev: RenderFrame, alpha: number): RenderFrame {
  const mix = <T extends { id: number; x: number; y: number }>(list: T[], before: T[]): T[] => {
    const old = new Map(before.map((p) => [p.id, p]));
    return list.map((c) => {
      const p = old.get(c.id);
      if (!p || Math.abs(c.x - p.x) + Math.abs(c.y - p.y) > 3) return c;
      return { ...c, x: p.x + (c.x - p.x) * alpha, y: p.y + (c.y - p.y) * alpha };
    });
  };
  return { ...cur, customers: mix(cur.customers, prev.customers), staff: mix(cur.staff, prev.staff) };
}
