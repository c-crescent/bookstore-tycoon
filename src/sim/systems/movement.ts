import type { SimContext } from '../context';
import { nextStep } from '../nav';
import type { SimState } from '../state';
import { TICKS_PER_MINUTE } from '../time';
import { arrived } from './customerAI';

/** Customers cover the street this many times faster than the shop floor: it is a long way from either end, and not what is being simulated. */
const STREET_SPEED = 8;

/**
 * Moves walking customers along their flow field at a fixed speed (M0 spec §4.2 step 5).
 * Customers don't block each other in M0. Those who reach the entrance on their way
 * out are removed and their visit time is recorded.
 */
export function movement(s: SimState, ctx: SimContext): void {
  const speed = ctx.content.balance.walkTilesPerMinute / TICKS_PER_MINUTE;
  const w = s.store.w;
  let removed = false;

  for (const cu of s.customers) {
    if (cu.phase !== 'seek' && cu.phase !== 'impulse' && cu.phase !== 'leave') continue;
    let budget = s.store.grid[cu.tile]!.kind === 'street' ? speed * STREET_SPEED : speed;
    while (budget > 0 && cu.next !== -2) {
      if (cu.next === -1) {
        const n = nextStep(ctx.nav, cu.goal, cu.tile, cu.id % 4);
        if (n === -1) {
          arrived(s, ctx, cu);
          break;
        }
        cu.next = n;
      }
      const tx = (cu.next % w) + 0.5, ty = Math.floor(cu.next / w) + 0.5;
      const dx = tx - cu.x, dy = ty - cu.y;
      const d = Math.abs(dx) + Math.abs(dy); // grid moves are straight, so this is the length
      if (d <= budget) {
        cu.x = tx; cu.y = ty;
        cu.tile = cu.next;
        cu.next = -1;
        budget -= d;
      } else {
        cu.x += (dx / d) * budget;
        cu.y += (dy / d) * budget;
        budget = 0;
      }
    }
    if (cu.next === -2) removed = true;
  }

  if (removed) {
    const st = s.dayStats;
    s.customers = s.customers.filter((cu) => {
      if (cu.next !== -2) return true;
      st.departed++;
      st.visitTicks += s.tick - cu.enteredTick;
      return false;
    });
  }
}
