import type { Content, TierId } from '../content/schemas';
import { TIER_IDS } from '../content/schemas';
import type { CategoryId, Grade, SimState } from './state';

/** A stock line is a category in one grade. New books use the bare category id; used ones `<id>:used`. */
export const lineId = (category: CategoryId, grade: Grade): string => (grade === 'used' ? `${category}:used` : category);

/** The licenses level (tiers owned) a tier needs. */
export const tierLevel = (tier: TierId): number => TIER_IDS.indexOf(tier) + 1;

export const gradeTier = (grade: Grade): TierId => (grade === 'used' ? 'used' : 'basic');

export function hasTier(s: Pick<SimState, 'licenses'>, category: CategoryId, tier: TierId): boolean {
  return (s.licenses[category] ?? 0) >= tierLevel(tier);
}

export function lineLicensed(s: Pick<SimState, 'licenses'>, category: CategoryId, grade: Grade): boolean {
  return hasTier(s, category, gradeTier(grade));
}

/** RRP of a copy in a line, in cents. */
export function lineRrp(c: Content, category: CategoryId, grade: Grade): number {
  const rrp = c.categories.find((x) => x.id === category)?.rrp ?? 0;
  return grade === 'used' ? Math.round(rrp * c.licenses.usedRrpShare) : rrp;
}

/** Distributor unit cost of a copy in a line, before quantity discounts. */
export function lineCost(c: Content, category: CategoryId, grade: Grade): number {
  const cost = c.categories.find((x) => x.id === category)?.cost ?? 0;
  return grade === 'used' ? Math.round(cost * c.licenses.usedCostShare) : cost;
}

export const GRADES: readonly Grade[] = ['new', 'used'];
