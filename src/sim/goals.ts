import type { Content } from '../content/schemas';
import type { DayStats, ScenarioResult, SimState } from './state';

/** Everything paid out in a day: stock, furniture, licenses, bays and running costs. */
export const daySpent = (d: DayStats): number => d.purchases + d.furniture + d.licenses + d.expansions + d.wages + d.rent + d.utilities;

/** A day's profit: money taken less money spent that day. Books count when they are bought, not when they sell. */
export const dayProfit = (d: DayStats): number => d.revenue - daySpent(d);

/** Sales over every closed day so far. */
export const totalSales = (s: SimState): number => s.history.reduce((a, d) => a + d.revenue, 0);

export const goalDays = (c: Content): number => (c.scenario.goal ? c.scenario.goal.weeks * 7 : 0);

/** Stars for a sales total: how many of the three targets it reaches. */
export function starsFor(sales: number, targets: readonly number[]): 0 | 1 | 2 | 3 {
  return targets.filter((t) => sales >= t).length as 0 | 1 | 2 | 3;
}

/** The result if the goal's time is up (and none was recorded yet), else null. Called at closing time. */
export function evaluateGoal(s: SimState, c: Content): ScenarioResult | null {
  const goal = c.scenario.goal;
  if (!goal || s.result || s.history.length < goalDays(c)) return null;
  const sales = totalSales(s);
  return { stars: starsFor(sales, goal.targetsCents), sales, day: s.history.length };
}
