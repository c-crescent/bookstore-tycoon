import type { Content, TierId } from '../content/schemas';
import { TIER_IDS } from '../content/schemas';
import type { GenreId, Grade, SimState } from './state';

/** A stock line is a genre in one grade. New books use the bare genre id; used ones `<id>:used`. */
export const lineId = (genre: GenreId, grade: Grade): string => (grade === 'used' ? `${genre}:used` : genre);

/** The licenses level (tiers owned) a tier needs. */
export const tierLevel = (tier: TierId): number => TIER_IDS.indexOf(tier) + 1;

export function hasTier(s: Pick<SimState, 'licenses'>, genre: GenreId, tier: TierId): boolean {
  return (s.licenses[genre] ?? 0) >= tierLevel(tier);
}

/** A genre license covers both grades. */
export function lineLicensed(s: Pick<SimState, 'licenses'>, genre: GenreId | null): boolean {
  return genre !== null && hasTier(s, genre, 'genre');
}

/** RRP of a copy in a line, in cents. */
export function lineRrp(c: Content, genre: GenreId, grade: Grade): number {
  const rrp = c.genres.find((x) => x.id === genre)?.rrp ?? 0;
  return grade === 'used' ? Math.round(rrp * c.licenses.usedRrpShare) : rrp;
}

/** Distributor unit cost of a copy in a line, before quantity discounts. */
export function lineCost(c: Content, genre: GenreId, grade: Grade): number {
  const cost = c.genres.find((x) => x.id === genre)?.cost ?? 0;
  return grade === 'used' ? Math.round(cost * c.licenses.usedCostShare) : cost;
}

export const GRADES: readonly Grade[] = ['new', 'used'];
