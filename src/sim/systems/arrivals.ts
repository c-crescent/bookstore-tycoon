import { SegmentId } from '../../content/schemas';
import type { SimContext } from '../context';
import { arrivalsPerHour, reputationFootfall } from '../formulas';
import { expansionTotals } from '../store';
import { chance, pickWeighted, randInt } from '../rng';
import type { SimState } from '../state';
import { TICKS_PER_HOUR, TICKS_PER_MINUTE } from '../time';
import { chooseWant, startSeeking } from './customerAI';

const SEGMENT_ORDER = SegmentId.options;

/**
 * Poisson arrivals (M0 spec §5.1): each tick a customer arrives with chance
 * rate / ticksPerHour, on a random entrance tile, with a segment and a want.
 */
export function arrivals(s: SimState, ctx: SimContext): void {
  const c = ctx.content;
  const hourIndex = Math.floor(s.tickOfDay / TICKS_PER_HOUR);
  const rate = arrivalsPerHour(c.store.footfallPerHour * (1 + expansionTotals(s, c).footfallBonus), reputationFootfall(s.reputation, c.balance), c.balance, hourIndex, s.day);
  if (!chance(s.rng, rate / TICKS_PER_HOUR)) return;

  const segment = pickWeighted(s.rng, SEGMENT_ORDER, c.store.segmentMix);
  // Customers walk in from the street: from its left end, its right end or the bottom by the door, each as likely as the others.
  const w = s.store.w;
  const sources = [(t: number) => t % w === 0, (t: number) => t % w === w - 1, (t: number) => t % w > 0 && t % w < w - 1]
    .map((is) => s.store.streetTiles.filter(is))
    .filter((g) => g.length > 0);
  const group = sources[randInt(s.rng, 0, sources.length - 1)]!;
  const tile = group[randInt(s.rng, 0, group.length - 1)]!;
  const customer = {
    id: s.nextId++,
    segment,
    tile,
    next: -1,
    x: (tile % w) + 0.5,
    y: Math.floor(tile / w) + 0.5,
    phase: 'enter' as const,
    goal: 'exit',
    targetFixture: null,
    want: chooseWant(s, c, segment),
    basket: [],
    patience: Math.round(c.segments.find((x) => x.id === segment)!.patienceMin * TICKS_PER_MINUTE),
    mood: 1,
    marker: 'none' as const,
    phaseUntil: 0,
    serveLeft: 0,
    enteredTick: s.tick,
    queueSince: 0,
  };
  s.customers.push(customer);
  startSeeking(s, ctx, customer);

  const st = s.dayStats;
  st.visitors++;
  st.visitorsBySegment[segment] = (st.visitorsBySegment[segment] ?? 0) + 1;
  st.visitorsByHour[hourIndex] = (st.visitorsByHour[hourIndex] ?? 0) + 1;
  st.peakInStore = Math.max(st.peakInStore, s.customers.length);
}
