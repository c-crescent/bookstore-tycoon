import type { Content, SegmentId } from '../../content/schemas';
import type { SimContext } from '../context';
import { foundChance, priceFactor, shelfPrice } from '../formulas';
import { distance } from '../nav';
import { chance, pickWeighted, randInt, random } from '../rng';
import type { CategoryId, Customer, Fixture, HitTitleState, LostReason, SimState, Want } from '../state';
import { TICKS_PER_MINUTE } from '../time';

export function activeHits(s: SimState): HitTitleState[] {
  return s.store.hits.filter((h) => h.activeFromDay <= s.day);
}

/**
 * Picks what a customer came in for (M0 spec §5.2): a category (60%), a hit (25%)
 * or just browsing (15%). While no hit is active its share goes to categories,
 * as in the balance workbook. Category wants follow the segment's weights.
 */
export function chooseWant(s: SimState, c: Content, segment: SegmentId): Want {
  const shares = { ...c.balance.wantShares };
  const hits = activeHits(s);
  if (hits.length === 0) {
    shares.category += shares.hit;
    shares.hit = 0;
  }
  const kind = pickWeighted(s.rng, ['category', 'hit', 'browse'] as const, shares);
  if (kind === 'category') {
    const ids = c.categories.map((x) => x.id);
    const weights = Object.fromEntries(c.categories.map((x) => [x.id, x.segmentWeights[segment]]));
    return { kind, category: pickWeighted(s.rng, ids, weights) };
  }
  if (kind === 'hit') {
    // Flat demand until week 7 adds hype: every active hit is equally likely.
    return { kind, hitId: hits[randInt(s.rng, 0, hits.length - 1)]!.id };
  }
  return { kind: 'browse' };
}

function candidates(s: SimState, want: Want): Fixture[] {
  const fx = s.store.fixtures;
  if (want.kind === 'category') return fx.filter((f) => f.kind === 'shelf' && f.category === want.category);
  if (want.kind === 'hit') return fx.filter((f) => f.kind === 'feature');
  return fx.filter((f) => f.kind === 'shelf' || f.kind === 'feature');
}

function wantCategory(s: SimState, want: Want): CategoryId | null {
  if (want.kind === 'category') return want.category;
  if (want.kind === 'hit') return s.store.hits.find((h) => h.id === want.hitId)?.category ?? null;
  return null;
}

export function recordLost(s: SimState, cu: Customer, reason: LostReason, category: CategoryId | null): void {
  if (category === null) return;
  const row = s.dayStats.lost[reason];
  row[category] = (row[category] ?? 0) + 1;
  cu.marker = 'unmet';
}

/**
 * Sends a customer to a fixture for their want: the nearest match, or a random one
 * for browsers. With no matching fixture the sale is lost as `not_stocked`.
 */
export function startSeeking(s: SimState, ctx: SimContext, cu: Customer): void {
  const list = candidates(s, cu.want).filter((f) => distance(ctx.nav, `f:${f.id}`, cu.tile) >= 0);
  if (list.length === 0) {
    recordLost(s, cu, 'not_stocked', wantCategory(s, cu.want));
    leave(cu);
    return;
  }
  let target: Fixture;
  if (cu.want.kind === 'browse') {
    target = list[randInt(s.rng, 0, list.length - 1)]!;
  } else {
    target = list.reduce((a, b) => (distance(ctx.nav, `f:${b.id}`, cu.tile) < distance(ctx.nav, `f:${a.id}`, cu.tile) ? b : a));
  }
  cu.phase = 'seek';
  cu.goal = `f:${target.id}`;
  cu.targetFixture = target.id;
  cu.marker = 'none';
}

export function leave(cu: Customer): void {
  cu.phase = 'leave';
  cu.goal = 'exit';
  cu.targetFixture = null;
}

/** Puts a customer's basket back where it came from (gave up queueing, or closing time). */
export function returnBasket(s: SimState, cu: Customer): void {
  for (const line of cu.basket) {
    const f = s.store.fixtures.find((x) => x.id === line.fixtureId);
    if (f && f.kind !== 'till' && (line.hitId === null || (f.kind === 'feature' && f.hitId === line.hitId))) f.units++;
    else if (line.hitId !== null) {
      const hit = s.store.hits.find((h) => h.id === line.hitId);
      if (hit) hit.backroom++;
    } else {
      const pool = s.store.pools[line.category];
      if (pool) pool.units++;
    }
  }
  cu.basket = [];
}

/**
 * The buy decision when browsing ends (M0 spec §5.2), matching the workbook's Demand sheet:
 * - category want: found chance × baseBuyChance × priceFactor × moodFactor
 * - hit want: hitFoundChance (if its copies are on the table) × the same
 * - browser: browseBuyChance for one book from the browsed shelf
 * A failed want records one lost-sale reason. Failing the plain base chance at a fair
 * price ("just looking") is not a lost sale; failing only because of price is `too_pricey`.
 */
function decide(s: SimState, ctx: SimContext, cu: Customer): void {
  const c = ctx.content;
  const b = c.balance;
  const f = s.store.fixtures.find((x) => x.id === cu.targetFixture);
  const seg = c.segments.find((x) => x.id === cu.segment)!;
  if (!f || f.kind === 'till') return;

  if (cu.want.kind === 'browse') {
    if (f.units > 0 && chance(s.rng, b.browseBuyChance)) take(s, ctx, cu, f);
    return;
  }

  let found: number;
  let markup: number;
  const category = wantCategory(s, cu.want)!;
  if (cu.want.kind === 'category') {
    if (f.kind !== 'shelf') return;
    found = foundChance(f.units, f.capacity, b);
    markup = s.store.markup[f.category] ?? 0;
  } else {
    const hitId = cu.want.hitId;
    const hit = s.store.hits.find((h) => h.id === hitId)!;
    const onTable = f.kind === 'feature' && f.hitId === hitId && f.units > 0;
    if (!onTable) {
      const everStocked = hit.sold > 0 || hit.backroom > 0 || s.store.fixtures.some((x) => x.kind === 'feature' && x.hitId === hitId);
      recordLost(s, cu, everStocked ? 'out_of_stock' : 'not_stocked', category);
      return;
    }
    found = b.hitFoundChance;
    markup = hit.markup;
  }

  if (!chance(s.rng, found)) {
    recordLost(s, cu, 'out_of_stock', category);
    return;
  }
  const pf = priceFactor(markup, seg.tolerance, b);
  const solo = s.staff.every((x) => x.isOwner) ? b.staffingFactorSolo : 1;
  const fair = b.baseBuyChance * b.moodFactor * solo;
  const u = random(s.rng);
  if (u < Math.min(1, fair * pf)) take(s, ctx, cu, f);
  else if (pf < 1 && u < fair) recordLost(s, cu, 'too_pricey', category);
}

/** Takes one copy off a fixture into the basket, at today's price and the current average cost. */
function take(s: SimState, ctx: SimContext, cu: Customer, f: Fixture): void {
  if (f.kind === 'till' || f.units <= 0) return;
  if (f.kind === 'shelf') {
    const cat = ctx.content.categories.find((x) => x.id === f.category)!;
    const pool = s.store.pools[f.category];
    cu.basket.push({ category: f.category, hitId: null, price: shelfPrice(cat.rrp, s.store.markup[f.category] ?? 0), cost: pool?.avgCost ?? cat.cost, fixtureId: f.id });
  } else {
    const hit = s.store.hits.find((h) => h.id === f.hitId);
    if (!hit) return;
    cu.basket.push({ category: hit.category, hitId: hit.id, price: shelfPrice(hit.rrp, hit.markup), cost: hit.cost, fixtureId: f.id });
  }
  f.units--;
  cu.marker = 'none';
}

/** Phase changes that depend on time (M0 spec §4.2 steps 4 and 6). */
export function customerAI(s: SimState, ctx: SimContext): void {
  for (const cu of s.customers) {
    if (cu.phase !== 'browse' || s.tick < cu.phaseUntil) continue;
    cu.phase = 'decide';
    decide(s, ctx, cu);
    if (cu.basket.length > 0 && ctx.nav.till !== null) {
      // Week 7 rolls impulse buys at feature tables passed on the way.
      cu.phase = 'impulse';
      cu.goal = `f:${ctx.nav.till}`;
      cu.targetFixture = ctx.nav.till;
    } else {
      if (cu.basket.length > 0) returnBasket(s, cu);
      leave(cu);
    }
  }
}

/** Called by movement when a walker reaches the end of its flow field. */
export function arrived(s: SimState, ctx: SimContext, cu: Customer): void {
  if (cu.phase === 'seek') {
    const { min, max } = ctx.content.balance.browseMinutes;
    cu.phase = 'browse';
    if (cu.marker === 'none') cu.marker = 'browse';
    cu.phaseUntil = s.tick + randInt(s.rng, Math.round(min * TICKS_PER_MINUTE), Math.round(max * TICKS_PER_MINUTE));
  } else if (cu.phase === 'impulse') {
    cu.phase = 'queue';
    cu.marker = 'waiting';
    cu.queueSince = s.tick;
    s.store.tillQueue.push(cu.id);
  } else if (cu.phase === 'leave') {
    cu.next = -2; // marked for removal by movement
  }
}
