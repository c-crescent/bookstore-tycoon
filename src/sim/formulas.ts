import type { Balance } from '../content/schemas';

/**
 * How price changes the chance to buy (GDD §4.4).
 * markup: price / RRP − 1. tolerance: the segment's accepted markup.
 */
export function priceFactor(markup: number, tolerance: number, b: Pick<Balance, 'priceFalloff' | 'discountSlope' | 'discountCap'>): number {
  if (markup <= 0) return Math.min(b.discountCap, 1 + b.discountSlope * -markup);
  if (markup <= tolerance) return 1;
  const over = (markup - tolerance) / b.priceFalloff;
  return over >= 1 ? 0 : (1 - over) ** 2;
}

/**
 * How strongly a hit is asked for on a day (M0 spec §5.2): 0 before its start day, a linear
 * rise to `peak` on the peak day, then a decay of `decayPerDay` that stops at `tail`.
 */
export function hypeOn(h: { startDay: number; peakDay: number; peak: number; decayPerDay: number; tail: number }, day: number): number {
  if (day < h.startDay) return 0;
  if (day <= h.peakDay) return (h.peak * (day - h.startDay + 1)) / (h.peakDay - h.startDay + 1);
  return Math.max(Math.min(h.tail, h.peak), h.peak - h.decayPerDay * (day - h.peakDay));
}

/** Chance a customer finds a book they like on a shelf (M0 spec §5.2). */
export function foundChance(units: number, capacity: number, b: Pick<Balance, 'foundChance'>): number {
  if (capacity <= 0 || units <= 0) return 0;
  return b.foundChance * Math.min(1, units / (0.3 * capacity));
}

/** The reputation score after a sale or a missed sale, held to 0–100. */
export function moveReputation(score: number, delta: number): number {
  return Math.min(100, Math.max(0, score + delta));
}

/** What a reputation score (0–100) multiplies foot traffic by. */
export function reputationFootfall(score: number, b: Pick<Balance, 'reputation'>): number {
  const { footfallAtZero, footfallAtFull } = b.reputation;
  return footfallAtZero + (footfallAtFull - footfallAtZero) * (score / 100);
}

/** Expected customers in one game hour. hourIndex counts from opening time. */
export function arrivalsPerHour(footfall: number, reputationFactor: number, b: Pick<Balance, 'hourCurve' | 'weekdayFactor'>, hourIndex: number, day: number): number {
  const curve = b.hourCurve[hourIndex] ?? 0;
  const wd = b.weekdayFactor[(day - 1) % 7] ?? 1;
  return footfall * reputationFactor * curve * wd;
}

/** Shelf price in cents from RRP and a genre markup. */
export function shelfPrice(rrp: number, markup: number): number {
  return Math.round(rrp * (1 + markup));
}

/** Unit cost after the distributor's quantity discount. */
export function discountedUnitCost(cost: number, units: number, tiers: { fromUnits: number; discount: number }[]): number {
  let d = 0;
  for (const t of tiers) if (units >= t.fromUnits) d = Math.max(d, t.discount);
  return Math.round(cost * (1 - d));
}
