import { loadContent } from '../src/content/load';
import { createSim, enqueue, flushCommands, step, type Command, type Sim } from '../src/sim';
import type { SimState } from '../src/sim/state';
import { ticksPerDay } from '../src/sim/time';

export const content = loadContent();
export const perDay = ticksPerDay(content.balance);

/** Sends a command and returns its refusal message (or null). */
export function send(sim: Sim, cmd: Command): string | null {
  enqueue(sim, cmd);
  return flushCommands(sim)[0] ?? null;
}

/** Runs each day to closing and opens the next. */
export function playDays(sim: Sim, days: number): void {
  for (let d = 0; d < days; d++) {
    step(sim, perDay);
    send(sim, { t: 'continueDay' });
  }
}

/** The sales, in cents, that put a shop at the given level. */
export const salesFor = (level: number) => content.levels.levels[level - 1]!.xp * 100;

export function reach<T extends Sim>(sim: T, level: number): T {
  sim.state.store.salesCents = salesFor(level);
  return sim;
}

/** A shop past every level, for placing any piece and hiring. */
export const veteran = (sim: Sim = createSim(content, 1)) => reach(sim, content.levels.levels.length);

/** Every copy in the shop: shelves, feature tables, storage and customers' baskets. */
export function booksInShop(s: SimState): number {
  return s.store.fixtures.reduce((a, f) => a + (f.kind === 'till' ? 0 : f.units), 0)
    + Object.values(s.store.pools).reduce((a, p) => a + p.units, 0)
    + s.store.hits.reduce((a, h) => a + h.storage, 0)
    + s.customers.reduce((a, c) => a + c.basket.length, 0);
}

/** Adds up a per-genre count, such as one reason's lost sales. */
export const total = (byGenre: Record<string, number>) => Object.values(byGenre).reduce((a, n) => a + n, 0);
