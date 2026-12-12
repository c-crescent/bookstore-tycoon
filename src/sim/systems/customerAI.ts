import type { Balance, Content, SegmentId } from '../../content/schemas';
import type { SimContext } from '../context';
import { foundChance, hypeOn, moveReputation, priceFactor, shelfPrice } from '../formulas';
import { shopLevel } from '../level';
import { hasTier, lineCost, lineId, lineLicensed, lineRrp } from '../lines';
import { distance, pathTiles } from '../nav';
import { chance, pickWeighted, randInt, random } from '../rng';
import type { GenreId, Customer, Fixture, HitTitleState, LostReason, SimState, Want } from '../state';
import { TICKS_PER_MINUTE } from '../time';

/** Hits customers ask for: past their start day, and the shop holds the license to sell them. */
export function activeHits(s: SimState): HitTitleState[] {
  return s.store.hits.filter((h) => h.activeFromDay <= s.day && hasTier(s, h.genre, h.tier));
}

/** How much a segment asks for a title: its hype times the segment's affinity. */
function hitWeight(s: SimState, h: HitTitleState, segment: SegmentId): number {
  return hypeOn(h.hype, s.day) * (h.affinity[segment] ?? 1);
}

/**
 * The genres this customer picks from: mostly those the shop carries (licensed, with a shelf out),
 * sometimes another that the shop's level has opened up. Locked genres are never asked for.
 */
function genresAsked(s: SimState, c: Content): GenreId[] {
  const level = shopLevel(s, c);
  const shelved = new Set(s.store.fixtures.flatMap((f) => (f.kind === 'shelf' ? [f.genre] : [])));
  const carried: GenreId[] = [], others: GenreId[] = [];
  for (const g of c.genres) {
    if (lineLicensed(s, g.id) && shelved.has(g.id)) carried.push(g.id);
    else if (g.level <= level) others.push(g.id);
  }
  if (carried.length === 0) return others;
  return others.length > 0 && chance(s.rng, c.balance.otherGenreShare) ? others : carried;
}

/**
 * The hits this customer picks from: mostly those on a feature table, sometimes any licensed one,
 * as with genres. With none on show, any.
 */
function hitsAsked(s: SimState, c: Content, hits: HitTitleState[]): HitTitleState[] {
  const shown = new Set(s.store.fixtures.flatMap((f) => (f.kind === 'feature' ? [f.hitId] : [])));
  const carried = hits.filter((h) => shown.has(h.id));
  if (carried.length === 0 || carried.length === hits.length) return hits;
  return chance(s.rng, c.balance.otherGenreShare) ? hits : carried;
}

/**
 * Picks what a customer came in for (M0 spec §5.2): a genre (60%), a hit (25%)
 * or just browsing (15%). While no hit is active its share goes to genres,
 * as in the balance workbook. Genre wants follow the segment's weights.
 */
export function chooseWant(s: SimState, c: Content, segment: SegmentId): Want {
  const shares = { ...c.balance.wantShares };
  const hits = activeHits(s);
  // The hit share scales with total hype (a full share at 1.0); the rest goes to genres.
  const totalHype = hits.reduce((a, h) => a + hitWeight(s, h, segment), 0);
  const hitShare = shares.hit * Math.min(1, totalHype);
  shares.genre += shares.hit - hitShare;
  shares.hit = hitShare;
  const kind = pickWeighted(s.rng, ['genre', 'hit', 'browse'] as const, shares);
  if (kind === 'genre') {
    const ids = genresAsked(s, c);
    const weights = Object.fromEntries(c.genres.map((x) => [x.id, x.segmentWeights[segment]]));
    return { kind, genre: pickWeighted(s.rng, ids, weights) };
  }
  if (kind === 'hit') {
    const asked = hitsAsked(s, c, hits);
    const pick = pickWeighted(s.rng, asked.map((h) => String(h.id)), Object.fromEntries(asked.map((h) => [String(h.id), hitWeight(s, h, segment)])));
    return { kind, hitId: Number(pick) };
  }
  return { kind: 'browse' };
}

function candidates(s: SimState, want: Want): Fixture[] {
  const fx = s.store.fixtures;
  // A shelf whose books the shop has no license for can never be stocked, so it is not worth walking to.
  if (want.kind === 'genre') return fx.filter((f) => f.kind === 'shelf' && f.genre === want.genre && lineLicensed(s, f.genre));
  if (want.kind === 'hit') return fx.filter((f) => f.kind === 'feature');
  return fx.filter((f) => (f.kind === 'shelf' && lineLicensed(s, f.genre)) || f.kind === 'feature');
}

function wantGenre(s: SimState, want: Want): GenreId | null {
  if (want.kind === 'genre') return want.genre;
  if (want.kind === 'hit') return s.store.hits.find((h) => h.id === want.hitId)?.genre ?? null;
  return null;
}

/** Counts a missed sale in the day report; each one costs the shop some reputation. */
export function recordLost(s: SimState, b: Balance, cu: Customer, reason: LostReason, genre: GenreId | null): void {
  if (genre === null) return;
  const row = s.dayStats.lost[reason];
  row[genre] = (row[genre] ?? 0) + 1;
  s.reputation = moveReputation(s.reputation, -b.reputation.lossPerMissed);
  cu.marker = 'unmet';
}

/**
 * Sends a customer to a fixture for their want: the nearest match, or a random one
 * for browsers. With no matching fixture the sale is lost as `not_stocked`.
 */
export function startSeeking(s: SimState, ctx: SimContext, cu: Customer): void {
  let list = candidates(s, cu.want).filter((f) => distance(ctx.nav, `f:${f.id}`, cu.tile) >= 0);
  if (cu.want.kind === 'hit') {
    // Go to a table that has the title; with none, the nearest table finds that out.
    const hitId = cu.want.hitId;
    const holding = list.filter((f) => f.kind === 'feature' && f.hitId === hitId && f.units > 0);
    if (holding.length > 0) list = holding;
  }
  if (cu.want.kind === 'genre') {
    // An empty shelf is passed over when another shelf of the genre has copies.
    const holding = list.filter((f) => f.kind === 'shelf' && f.units > 0);
    if (holding.length > 0) list = holding;
    // With both used and new shelves for the genre, the segment's taste for used books decides which.
    const used = list.filter((f) => f.kind === 'shelf' && f.grade === 'used');
    if (used.length > 0 && used.length < list.length) {
      const seg = ctx.content.segments.find((x) => x.id === cu.segment)!;
      list = chance(s.rng, seg.usedShare) ? used : list.filter((f) => !used.includes(f));
    }
  }
  if (list.length === 0) {
    recordLost(s, ctx.content.balance, cu, 'not_stocked', wantGenre(s, cu.want));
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
      if (hit) hit.storage++;
    } else {
      const pool = s.store.pools[line.stock];
      if (pool) pool.units++;
    }
  }
  cu.basket = [];
}

/**
 * The buy decision when browsing ends (M0 spec §5.2), matching the workbook's Demand sheet:
 * - genre want: found chance × baseBuyChance × priceFactor × moodFactor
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
  /** The fixture the book comes off. */
  let from: Fixture = f;

  if (cu.want.kind === 'browse') {
    if (f.units > 0 && chance(s.rng, b.browseBuyChance)) take(s, ctx, cu, f);
    return;
  }

  let found: number;
  // A missed find on a well-filled fixture is bad luck; below that the shop is running low.
  let wellFilled = true;
  let markup: number;
  const genre = wantGenre(s, cu.want)!;
  if (cu.want.kind === 'genre') {
    if (f.kind !== 'shelf' || f.genre === null) return;
    // The genre's shelves of this grade count as one display: splitting stock over two does not make
    // either look low, and if this one has sold out the customer takes a copy from the fullest other.
    const row = s.store.fixtures.filter((x) => x.kind === 'shelf' && x.genre === f.genre && x.grade === f.grade);
    let onShow = 0;
    for (const x of row) {
      if (x.kind !== 'shelf') continue;
      onShow += x.units;
      if (f.units === 0 && from.kind === 'shelf' && x.units > from.units) from = x;
    }
    found = foundChance(onShow, f.capacity, b);
    wellFilled = found >= b.foundChance;
    markup = s.store.markup[lineId(f.genre, f.grade)] ?? 0;
  } else {
    const hitId = cu.want.hitId;
    const hit = s.store.hits.find((h) => h.id === hitId)!;
    const onTable = f.kind === 'feature' && f.hitId === hitId && f.units > 0;
    if (!onTable) {
      const everStocked = hit.sold > 0 || hit.storage > 0 || s.store.fixtures.some((x) => x.kind === 'feature' && x.hitId === hitId);
      recordLost(s, b, cu, everStocked ? 'out_of_stock' : 'not_stocked', genre);
      return;
    }
    found = b.hitFoundChance;
    markup = hit.markup;
  }

  if (!chance(s.rng, found)) {
    recordLost(s, b, cu, wellFilled ? 'not_found' : 'out_of_stock', genre);
    return;
  }
  const pf = priceFactor(markup, seg.tolerance, b);
  const solo = s.staff.every((x) => x.isOwner) ? b.staffingFactorSolo : 1;
  const fair = b.baseBuyChance * b.moodFactor * solo;
  const u = random(s.rng);
  if (u < Math.min(1, fair * pf)) take(s, ctx, cu, from);
  else if (pf < 1 && u < fair) recordLost(s, b, cu, 'too_pricey', genre);
}

/** Takes one copy off a fixture into the basket, at today's price and the current average cost. */
function take(s: SimState, ctx: SimContext, cu: Customer, f: Fixture): void {
  if (f.kind === 'till' || f.units <= 0) return;
  if (f.kind === 'shelf') {
    if (f.genre === null) return;
    const line = lineId(f.genre, f.grade);
    const pool = s.store.pools[line];
    cu.basket.push({
      genre: f.genre, stock: line, hitId: null,
      price: shelfPrice(lineRrp(ctx.content, f.genre, f.grade), s.store.markup[line] ?? 0),
      cost: pool?.avgCost ?? lineCost(ctx.content, f.genre, f.grade), fixtureId: f.id,
    });
  } else {
    const hit = s.store.hits.find((h) => h.id === f.hitId);
    if (!hit) return;
    cu.basket.push({ genre: hit.genre, stock: '', hitId: hit.id, price: shelfPrice(hit.rrp, hit.markup), cost: hit.cost, fixtureId: f.id });
  }
  f.units--;
  cu.marker = 'none';
}

/**
 * Impulse buys (M0 spec §5.3), rolled once when browsing ends, for the fixtures within
 * `impulse.reach` tiles of the walk to the till. Each feature table gets one roll of
 * `impulse.feature × visibility × priceFactor`. Browsers (want = browse) also roll
 * `impulse.shelf` against each shelf they pass. Rolls go in fixture order, so the RNG use is fixed.
 */
function impulseBuys(s: SimState, ctx: SimContext, cu: Customer): void {
  const b = ctx.content.balance;
  const seg = ctx.content.segments.find((x) => x.id === cu.segment)!;
  const w = s.store.w;
  const path = [cu.tile, ...pathTiles(ctx.nav, `f:${ctx.nav.till}`, cu.tile, cu.id % 4)];
  const near = (f: Fixture) => f.tiles.some((t) => path.some((p) => Math.abs((t % w) - (p % w)) + Math.abs(Math.floor(t / w) - Math.floor(p / w)) <= b.impulse.reach));
  for (const f of s.store.fixtures) {
    if (f.kind === 'till' || f.units <= 0 || f.id === cu.targetFixture || !near(f)) continue;
    if (f.kind === 'shelf' && !lineLicensed(s, f.genre)) continue; // no selling off a shelf you are not licensed for
    let p: number;
    if (f.kind === 'feature') {
      const hit = s.store.hits.find((h) => h.id === f.hitId);
      if (!hit) continue;
      p = b.impulse.feature * f.visibility * priceFactor(hit.markup, seg.tolerance, b);
    } else if (cu.want.kind === 'browse' && f.genre !== null) {
      p = b.impulse.shelf * priceFactor(s.store.markup[lineId(f.genre, f.grade)] ?? 0, seg.tolerance, b);
    } else continue;
    if (chance(s.rng, Math.min(1, p))) {
      take(s, ctx, cu, f);
      s.dayStats.impulseUnits++;
    }
  }
}

/** Phase changes that depend on time (M0 spec §4.2 steps 4 and 6). */
export function customerAI(s: SimState, ctx: SimContext): void {
  for (const cu of s.customers) {
    if (cu.phase !== 'browse' || s.tick < cu.phaseUntil) continue;
    cu.phase = 'decide';
    decide(s, ctx, cu);
    if (ctx.nav.till !== null && (cu.basket.length > 0 || cu.want.kind === 'browse')) impulseBuys(s, ctx, cu);
    if (cu.basket.length > 0 && ctx.nav.till !== null) {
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
