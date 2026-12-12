import type { Content } from '../content/schemas';
import type { SimState } from './state';

/** XP for an amount of sales: 1 for every whole dollar. */
export const xpFor = (salesCents: number): number => Math.floor(salesCents / 100);

/** The shop level (from 1) that an amount of sales has reached. */
export function levelFor(c: Content, salesCents: number): number {
  const xp = xpFor(salesCents);
  return c.levels.levels.filter((l) => xp >= l.xp).length;
}

export const shopLevel = (s: Pick<SimState, 'store'>, c: Content): number => levelFor(c, s.store.salesCents);
