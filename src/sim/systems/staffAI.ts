import type { SimContext } from '../context';
import { nextStep } from '../nav';
import type { Fixture, SimState, Staff } from '../state';
import { TICKS_PER_MINUTE } from '../time';

/**
 * Staff restocking (M0 spec §5.5). A free staff member picks the emptiest shelf or feature
 * table below `restock.belowShare`, walks there and moves copies from the backroom at
 * `restock.unitsPerMinute`. The owner on the till role helps only while nobody is queueing,
 * so serving and restocking compete; with the owner on the stock role the till is unstaffed.
 */
export function staffAI(s: SimState, ctx: SimContext): void {
  const b = ctx.content.balance;
  const speed = b.walkTilesPerMinute / TICKS_PER_MINUTE;
  const rate = b.restock.unitsPerMinute / TICKS_PER_MINUTE;
  const queueing = s.store.tillQueue.length > 0;

  for (const st of s.staff) {
    const free = st.role === 'stock' || (st.isOwner && !queueing);
    if (!free) continue; // paused, keeps its task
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
    st.task.progress += rate;
    while (st.task.progress >= 1) {
      st.task.progress -= 1;
      if (!moveOne(s, f)) { st.task = null; break; }
    }
  }
}

function ratio(f: Fixture): number {
  return f.kind === 'till' || f.capacity <= 0 ? 1 : f.units / f.capacity;
}

/** The best hit to put out: active first, then the most copies in the backroom. */
function bestHit(s: SimState) {
  return [...s.store.hits]
    .filter((h) => h.backroom > 0)
    .sort((a, b) => Number(b.activeFromDay <= s.day) - Number(a.activeFromDay <= s.day) || b.backroom - a.backroom || a.id - b.id)[0];
}

function hasStock(s: SimState, f: Fixture): boolean {
  if (f.kind === 'shelf') return (s.store.pools[f.category]?.units ?? 0) > 0;
  if (f.kind === 'feature') return f.units === 0 ? !!bestHit(s) : (s.store.hits.find((h) => h.id === f.hitId)?.backroom ?? 0) > 0;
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

/** Moves one copy from the backroom to the fixture. False when it is full or the backroom has none. */
function moveOne(s: SimState, f: Fixture): boolean {
  if (f.kind === 'shelf') {
    const pool = s.store.pools[f.category];
    if (!pool || pool.units <= 0 || f.units >= f.capacity) return false;
    pool.units--;
    f.units++;
    return f.units < f.capacity && pool.units > 0;
  }
  if (f.kind === 'feature') {
    if (f.units === 0) {
      const pick = bestHit(s);
      if (!pick) return false;
      f.hitId = pick.id;
    }
    const hit = s.store.hits.find((h) => h.id === f.hitId);
    if (!hit || hit.backroom <= 0 || f.units >= f.capacity) return false;
    hit.backroom--;
    f.units++;
    return f.units < f.capacity && hit.backroom > 0;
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
