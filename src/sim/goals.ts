import type { Content } from '../content/schemas';
import type { DayStats, ScenarioResult, SimState } from './state';

/** A day's profit: what came in, less the books sold and the running costs. Setup spending (furniture, licenses, stock bought) is not a cost of trading. */
export const dayProfit = (d: DayStats): number => d.revenue - d.cogs - d.wages - d.rent - d.utilities;

/** Profit over every closed day so far. */
export const totalProfit = (s: SimState): number => s.history.reduce((a, d) => a + dayProfit(d), 0);

export const goalDays = (c: Content): number => (c.scenario.goal ? c.scenario.goal.weeks * 7 : 0);

/** Stars for a profit: how many of the three targets it reaches. */
export function starsFor(profit: number, targets: readonly number[]): 0 | 1 | 2 | 3 {
  return targets.filter((t) => profit >= t).length as 0 | 1 | 2 | 3;
}

/** The result if the goal's time is up (and none was recorded yet), else null. Called at closing time. */
export function evaluateGoal(s: SimState, c: Content): ScenarioResult | null {
  const goal = c.scenario.goal;
  if (!goal || s.result || s.history.length < goalDays(c)) return null;
  const profit = totalProfit(s);
  return { stars: starsFor(profit, goal.targetsCents), profit, day: s.history.length };
}
