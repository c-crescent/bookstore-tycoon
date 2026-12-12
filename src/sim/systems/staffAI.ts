import type { SimContext } from '../context';
import { lineId, lineLicensed } from '../lines';
import { fieldToTile, nextStep } from '../nav';
import type { Fixture, SimState, Staff } from '../state';
import { TICKS_PER_MINUTE } from '../time';

/**
 * Staff work (M0 spec §5.5). A staff member on the till role walks to one of a till's two work
 * spots and stays there: standing on it is what staffs the till. Everyone else restocks: they
 * pick the emptiest shelf or feature table below `restock.belowShare`, walk there and move
 * copies from storage at `restock.unitsPerMinute`. So serving and restocking compete for
 * the owner's time, and the player decides which by where they send them. A member who was sent
 * to a tile (`dest`) walks there first. Everyone has a restock and a checkout speed (the owner is 1.0).
 */
export function staffAI(s: SimState, ctx: SimContext): void {
  const b = ctx.content.balance;
  const speed = b.walkTilesPerMinute / TICKS_PER_MINUTE;
  const baseRate = b.restock.unitsPerMinute / TICKS_PER_MINUTE;
  const spots = new Set([...ctx.nav.tillSpots.values()].flat());

  for (const st of s.staff) {
    if (st.dest !== null && (!ctx.nav.walkable[st.dest] || fieldToTile(ctx.nav, st.dest)[st.tile]! < 0)) st.dest = null; // the layout changed under it
    if (st.role === 'till') {
      st.task = null;
      if (st.dest === null || !spots.has(st.dest)) st.dest = freeSpot(s, ctx, st);
    }
    if (st.dest !== null) {
      fieldToTile(ctx.nav, st.dest);
      walk(s, ctx, st, `t:${st.dest}`, speed);
      const there = st.next === -1 && st.tile === st.dest;
      st.duty = st.role === 'till' && there && spots.has(st.dest);
      if (there && st.role === 'stock') st.dest = null;
      if (st.role === 'till' || !there) continue;
    } else st.duty = false;
    if (st.role === 'till') continue;
    if (!st.task) {
      const f = pickTarget(s, ctx, st);
      if (!f) continue;
      st.task = { fixtureId: f.id, phase: 'walk', progress: 0 };
    }
    const f = s.store.fixtures.find((x) => x.id === st.task!.fixtureId)!;
    if (st.task.phase === 'walk') {
      walk(s, ctx, st, `f:${f.id}`, speed);
      if (st.next === -1 && nextStep(ctx.nav, `f:${f.id}`, st.tile, 0) === -1) st.task.phase = 'fill';
      continue;
    }
    st.task.progress += baseRate * st.restock;
    while (st.task.progress >= 1) {
      st.task.progress -= 1;
      if (!moveOne(s, f)) { st.task = null; break; }
    }
    // For show: an assistant strolls round the shop past every shelf while they restock. Where they stand
    // never changes how fast books move (the owner stays put).
    if (st.task && !st.isOwner) stroll(s, ctx, st, speed);
  }
}

/** Walks the patrol loop: on to the next stop whenever one is reached. */
function stroll(s: SimState, ctx: SimContext, st: Staff, speed: number): void {
  const stops = ctx.nav.patrol;
  if (stops.length < 2) return;
  st.loop %= stops.length;
  const stop = stops[st.loop]!;
  fieldToTile(ctx.nav, stop);
  walk(s, ctx, st, `t:${stop}`, speed);
  if (st.next === -1 && st.tile === stop) st.loop = (st.loop + 1) % stops.length;
}

/** The nearest work spot nobody else on the till role is using or heading for, or null. */
function freeSpot(s: SimState, ctx: SimContext, st: Staff): number | null {
  const taken = new Set<number>();
  for (const o of s.staff) if (o !== st && o.dest !== null && (o.role === 'till' || o.tile === o.dest)) taken.add(o.dest);
  let best: number | null = null, bestD = Infinity;
  for (const spot of [...ctx.nav.tillSpots.values()].flat()) {
    if (taken.has(spot)) continue;
    const d = fieldToTile(ctx.nav, spot)[st.tile]!;
    if (d >= 0 && d < bestD) { best = spot; bestD = d; }
  }
  return best;
}

function ratio(f: Fixture): number {
  return f.kind === 'till' || f.capacity <= 0 ? 1 : f.units / f.capacity;
}

/** The hit to put on a table: the one the player chose, else active first, then the most copies in storage. */
function bestHit(s: SimState, table: Fixture) {
  const pick = table.kind === 'feature' ? table.pick : null;
  return s.store.hits
    .filter((h) => h.storage > 0 && (pick === null || h.id === pick))
    .sort((a, b) => Number(b.activeFromDay <= s.day) - Number(a.activeFromDay <= s.day) || b.storage - a.storage || a.id - b.id)[0];
}

function hasStock(s: SimState, f: Fixture): boolean {
  if (f.kind === 'shelf') return f.genre !== null && (s.store.pools[lineId(f.genre, f.grade)]?.units ?? 0) > 0 && lineLicensed(s, f.genre);
  if (f.kind === 'feature') return f.units === 0 ? !!bestHit(s, f) : (s.store.hits.find((h) => h.id === f.hitId)?.storage ?? 0) > 0;
  return false;
}

function pickTarget(s: SimState, ctx: SimContext, st: Staff): Fixture | null {
  const claimed = new Set(s.staff.map((x) => x.task?.fixtureId));
  let best: Fixture | null = null;
  let bestKey: [number, number, number] | null = null;
  for (const f of s.store.fixtures) {
    if (f.kind === 'till' || claimed.has(f.id) || ratio(f) >= ctx.content.balance.restock.belowShare || !hasStock(s, f)) continue;
    const key: [number, number, number] = [ratio(f), ctx.nav.fields.get(`f:${f.id}`)![st.tile] ?? 0, f.id];
    if (!bestKey || key[0] < bestKey[0] || (key[0] === bestKey[0] && (key[1] < bestKey[1] || (key[1] === bestKey[1] && key[2] < bestKey[2])))) {
      best = f;
      bestKey = key;
    }
  }
  return best;
}

/** Moves one copy from storage to the fixture. False when it is full or storage has none. */
function moveOne(s: SimState, f: Fixture): boolean {
  if (f.kind === 'shelf' && f.genre !== null) {
    const pool = s.store.pools[lineId(f.genre, f.grade)];
    if (!pool || pool.units <= 0 || f.units >= f.capacity) return false;
    pool.units--;
    f.units++;
    return f.units < f.capacity && pool.units > 0;
  }
  if (f.kind === 'feature') {
    if (f.units === 0) {
      const pick = bestHit(s, f);
      if (!pick) return false;
      f.hitId = pick.id;
    }
    const hit = s.store.hits.find((h) => h.id === f.hitId);
    if (!hit || hit.storage <= 0 || f.units >= f.capacity) return false;
    hit.storage--;
    f.units++;
    return f.units < f.capacity && hit.storage > 0;
  }
  return false;
}

function walk(s: SimState, ctx: SimContext, st: Staff, goal: string, speed: number): void {
  const w = s.store.w;
  let budget = speed;
  while (budget > 0) {
    if (st.next === -1) {
      const n = nextStep(ctx.nav, goal, st.tile, st.id % 4);
      if (n === -1) return;
      st.next = n;
    }
    const tx = (st.next % w) + 0.5, ty = Math.floor(st.next / w) + 0.5;
    const dx = tx - st.x, dy = ty - st.y;
    const d = Math.abs(dx) + Math.abs(dy);
    if (d <= budget) {
      st.x = tx; st.y = ty; st.tile = st.next; st.next = -1;
      budget -= d;
    } else {
      st.x += (dx / d) * budget;
      st.y += (dy / d) * budget;
      budget = 0;
    }
  }
}
