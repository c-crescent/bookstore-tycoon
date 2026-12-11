import type { Content } from '../../content/schemas';
import type { SimState } from '../state';
import { newDayStats } from '../init';

/** Closing time: charge running costs, archive the day report and pause for the player. */
export function dayEnd(s: SimState, c: Content): void {
  const b = c.balance;
  const st = s.dayStats;
  const hours = b.closeHour - b.openHour;

  // M0: the one hired staff member works a 6-hour shift; the owner is unpaid.
  const paid = s.staff.filter((x) => !x.isOwner).length;
  st.wages = paid * b.wagePerHourCents * Math.min(6, hours);
  st.rent = s.day % 7 === 0 ? b.rentPerWeekCents : 0;
  st.utilities = b.utilitiesPerDayCents;

  const costs = st.wages + st.rent + st.utilities;
  s.cash -= costs;
  s.ledger.wages += st.wages;
  s.ledger.rent += st.rent;
  s.ledger.utilities += st.utilities;

  // Anyone still inside leaves at closing time.
  for (const cu of s.customers) {
    st.departed++;
    st.visitTicks += s.tick - cu.enteredTick;
  }
  s.history.push(st);
  s.customers = [];
  s.store.tillQueue = [];
  s.reputation = Math.min(b.reputation.cap, s.reputation + b.reputation.gainPerDay);
  s.day += 1;
  s.tickOfDay = 0;
  s.dayStats = newDayStats(s.day, c);
  s.awaitingContinue = true;
}
