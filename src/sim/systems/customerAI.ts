import type { Content, SegmentId } from '../../content/schemas';
import type { SimContext } from '../context';
import { distance } from '../nav';
import { pickWeighted, randInt } from '../rng';
import type { Customer, Fixture, SimState, Want } from '../state';
import { TICKS_PER_MINUTE } from '../time';

/**
 * Picks what a customer came in for (M0 spec §5.2): a category (60%), a hit (25%,
 * only when the content has hits) or just browsing (15%). Category wants follow
 * the segment's favourite-category weights.
 */
export function chooseWant(s: SimState, c: Content, segment: SegmentId): Want {
  const shares = { ...c.balance.wantShares };
  if (s.store.hits.length === 0) shares.hit = 0;
  const kind = pickWeighted(s.rng, ['category', 'hit', 'browse'] as const, shares);
  if (kind === 'category') {
    const ids = c.categories.map((x) => x.id);
    const weights = Object.fromEntries(c.categories.map((x) => [x.id, x.segmentWeights[segment]]));
    return { kind, category: pickWeighted(s.rng, ids, weights) };
  }
  if (kind === 'hit') {
    // Week 7 weights this by hype; until then every hit is equally likely.
    const hit = s.store.hits[randInt(s.rng, 0, s.store.hits.length - 1)]!;
    return { kind, hitId: hit.id };
  }
  return { kind: 'browse' };
}

/** Fixtures that could satisfy a want, nearest first is decided by the caller. */
function candidates(s: SimState, want: Want): Fixture[] {
  const fx = s.store.fixtures;
  if (want.kind === 'category') return fx.filter((f) => f.kind === 'shelf' && f.category === want.category);
  if (want.kind === 'hit') return fx.filter((f) => f.kind === 'feature');
  return fx.filter((f) => f.kind === 'shelf' || f.kind === 'feature');
}

/**
 * Sends a customer to a fixture for their want. Category and hit wants go to the
 * nearest matching fixture; browsers pick one at random. With no matching
 * fixture (week 3 counts that as a `not_stocked` lost sale) they head out.
 */
export function startSeeking(s: SimState, ctx: SimContext, cu: Customer): void {
  const list = candidates(s, cu.want).filter((f) => distance(ctx.nav, `f:${f.id}`, cu.tile) >= 0);
  if (list.length === 0) {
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

/**
 * Phase changes that depend on time or on having arrived (M0 spec §4.2 step 4).
 * Arrival itself is detected by movement, which calls `arrived`.
 */
export function customerAI(s: SimState, ctx: SimContext): void {
  for (const cu of s.customers) {
    if (cu.phase === 'browse' && s.tick >= cu.phaseUntil) {
      // Week 3: the buy decision happens here (found chance × price factor), then the till.
      cu.phase = 'decide';
    }
    if (cu.phase === 'decide') {
      cu.marker = 'none';
      leave(cu);
    }
  }
  void ctx;
}

/** Called by movement when a walker reaches the end of its flow field. */
export function arrived(s: SimState, ctx: SimContext, cu: Customer): void {
  if (cu.phase === 'seek') {
    const { min, max } = ctx.content.balance.browseMinutes;
    cu.phase = 'browse';
    cu.marker = 'browse';
    cu.phaseUntil = s.tick + randInt(s.rng, Math.round(min * TICKS_PER_MINUTE), Math.round(max * TICKS_PER_MINUTE));
  } else if (cu.phase === 'leave') {
    cu.phase = 'leave';
    cu.next = -2; // marked for removal by movement
  }
}
