import { evaluateGoal } from '../goals';
import { dailyWage } from '../hiring';
import type { Content } from '../../content/schemas';
import type { SimState } from '../state';
import { newDayStats } from '../init';
import { expansionTotals } from '../store';
import { returnBasket } from './customerAI';
import { pay } from './tills';

/** Closing time: charge running costs, archive the day report and pause for the player. */
export function dayEnd(s: SimState, c: Content): void {
  const b = c.balance;
  const st = s.dayStats;

  // M0: the one hired staff member works a 6-hour shift; the owner is unpaid.
  // Faster staff cost more: the wage scales with the average of their two speeds.
  st.wages = s.staff.filter((x) => !x.isOwner).reduce((a, x) => a + dailyWage(c, x.checkout, x.restock), 0);
  s.candidates = []; // tomorrow brings a new set of applicants
  s.orderedToday = 0;
  st.rent = s.day % 7 === 0 ? b.rentPerWeekCents + expansionTotals(s, c).rentPerWeek : 0;
  st.utilities = b.utilitiesPerDayCents;

  const costs = st.wages + st.rent + st.utilities;
  s.cash -= costs;
  s.ledger.wages += st.wages;
  s.ledger.rent += st.rent;
  s.ledger.utilities += st.utilities;

  // Last orders (decision 48): at closing, anyone holding books pays for them on the way
  // out, and anyone still searching leaves empty-handed. Runs before costs so the
  // day report includes these sales.
  for (const cu of s.customers) {
    if (cu.basket.length > 0 && s.staff.some((x) => x.duty)) pay(s, cu);
    returnBasket(s, cu);
    st.departed++;
    st.visitTicks += s.tick - cu.enteredTick;
  }
  s.history.push(st);
  // Anything still on its way is waiting at the door next morning.
  for (const o of s.orders) o.arrivesTick = Math.min(o.arrivesTick, s.tick);
  s.customers = [];
  s.store.tillQueue = [];
  s.reputation = Math.min(b.reputation.cap, s.reputation + b.reputation.gainPerDay);
  s.day += 1;
  s.tickOfDay = 0;
  s.dayStats = newDayStats(s.day, c);
  s.awaitingContinue = true;
  s.result = evaluateGoal(s, c) ?? s.result;
}
