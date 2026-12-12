import type { Content } from '../content/schemas';
import { randInt } from './rng';
import type { Cents, SimState, StaffCandidate } from './state';

/** How many people apply each day. */
export const CANDIDATES_PER_DAY = 3;

/** A hire's wage for a (6-hour) day: faster people cost more, scaled by the average of their two speeds. */
export function dailyWage(c: Content, checkout: number, restock: number): Cents {
  const b = c.balance;
  return Math.round(((checkout + restock) / 2) * b.wagePerHourCents * Math.min(6, b.closeHour - b.openHour));
}

/** Draws one applicant: a name nobody here has (or another applicant), and two speeds in the content range. */
export function rollCandidate(s: SimState, c: Content): StaffCandidate {
  const sb = c.balance.staff;
  const speed = () => randInt(s.rng, Math.round(sb.speedMin * 100), Math.round(sb.speedMax * 100)) / 100;
  const taken = new Set([...s.staff.map((x) => x.name), ...s.candidates.map((x) => x.name)]);
  const free = sb.names.filter((n) => !taken.has(n));
  const pool = free.length > 0 ? free : sb.names;
  const name = pool[randInt(s.rng, 0, pool.length - 1)]!;
  return { id: s.nextId++, name, checkout: speed(), restock: speed() };
}
