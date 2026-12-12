import type { Balance } from '../../content/schemas';
import type { SimContext } from '../context';
import { moveReputation } from '../formulas';
import type { Customer, SimState } from '../state';
import { TICKS_PER_MINUTE } from '../time';
import { leave, recordLost, returnBasket } from './customerAI';

const SECONDS_PER_TICK = 60 / TICKS_PER_MINUTE;

/**
 * The till queue (M0 spec §5.4). Queueing customers shuffle up to their place in line;
 * the head is served when someone is on duty at one of the till's work spots; payment goes to the
 * ledger. A customer whose patience runs out puts the basket back and leaves, and
 * each item counts as a lost sale with reason `queue`.
 */
export function tills(s: SimState, ctx: SimContext): void {
  const q = s.store.tillQueue;
  if (q.length === 0) return;
  const b = ctx.content.balance;
  const byId = new Map(s.customers.map((cu) => [cu.id, cu]));
  const speed = b.walkTilesPerMinute / TICKS_PER_MINUTE;
  const slots = ctx.nav.queueSlots;
  const w = s.store.w;
  const staffed = s.staff.some((x) => x.duty);

  // Patience: customers who give up leave the line.
  for (const id of [...q]) {
    const cu = byId.get(id)!;
    if (cu.phase !== 'queue') continue;
    cu.patience--;
    if (cu.patience <= 0) {
      for (const line of cu.basket) recordLost(s, b, cu, 'queue', line.genre);
      returnBasket(s, cu);
      q.splice(q.indexOf(id), 1);
      leave(cu);
    }
  }

  // Shuffle up: each customer walks straight towards their slot.
  q.forEach((id, i) => {
    const cu = byId.get(id)!;
    const slot = slots[Math.min(i, slots.length - 1)];
    if (slot === undefined) return;
    stepTowards(cu, slot, w, speed);
  });

  const head = byId.get(q[0]!);
  if (!head || !staffed) return;
  if (head.phase === 'queue' && head.tile === slots[0] && head.x === (slots[0]! % w) + 0.5 && head.y === Math.floor(slots[0]! / w) + 0.5) {
    // A bigger basket takes longer to ring up.
    head.serveLeft = b.till.baseSec + b.till.perItemSec * head.basket.length;
    head.phase = 'pay';
    head.marker = 'none';
    s.dayStats.queueTicks += s.tick - head.queueSince;
  } else if (head.phase === 'pay') {
    // The fastest person on duty serves; a second person on the other spot adds nothing.
    head.serveLeft -= SECONDS_PER_TICK * Math.max(...s.staff.filter((x) => x.duty).map((x) => x.checkout));
    if (head.serveLeft > 0) return;
    pay(s, b, head);
    q.shift();
    head.marker = 'happy';
    leave(head);
  }
}

function stepTowards(cu: Customer, tile: number, w: number, speed: number): void {
  const tx = (tile % w) + 0.5, ty = Math.floor(tile / w) + 0.5;
  const dx = tx - cu.x, dy = ty - cu.y;
  const d = Math.hypot(dx, dy);
  if (d <= speed) {
    cu.x = tx; cu.y = ty;
    cu.tile = tile;
  } else {
    cu.x += (dx / d) * speed;
    cu.y += (dy / d) * speed;
  }
}

/** Ring up a customer's basket: revenue, cost of books and units go to the day stats and the ledger, and each book sold adds reputation. */
export function pay(s: SimState, b: Balance, cu: Customer): void {
  const st = s.dayStats;
  let revenue = 0, cogs = 0;
  for (const line of cu.basket) {
    revenue += line.price;
    cogs += line.cost;
    st.unitsByGenre[line.genre] = (st.unitsByGenre[line.genre] ?? 0) + 1;
    if (line.hitId !== null) {
      const hit = s.store.hits.find((h) => h.id === line.hitId);
      if (hit) hit.sold++;
    }
  }
  st.revenue += revenue;
  st.cogs += cogs;
  st.unitsSold += cu.basket.length;
  s.reputation = moveReputation(s.reputation, b.reputation.gainPerSale * cu.basket.length);
  st.buyers++;
  st.served++;
  s.cash += revenue;
  s.store.salesCents += revenue;
  s.ledger.revenue += revenue;
  s.ledger.cogs += cogs;
  cu.basket = [];
}
