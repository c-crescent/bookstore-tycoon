import type { Content } from '../content/schemas';
import { hashString } from '../content/load';
import { applyCommand, type Command } from './commands';
import type { SimContext } from './context';
import { createState } from './init';
import { buildNav, type Nav } from './nav';
import type { SimState } from './state';
import { arrivals } from './systems/arrivals';
import { customerAI } from './systems/customerAI';
import { dayEnd } from './systems/dayEnd';
import { deliveries } from './systems/deliveries';
import { movement } from './systems/movement';
import { tills } from './systems/tills';
import { ticksPerDay } from './time';

export type { Command } from './commands';
export type { SimState } from './state';

export interface Sim {
  state: SimState;
  content: Content;
  /** Flow fields, derived from the layout. Not part of the state (it is rebuilt, never saved). */
  nav: Nav;
  /** Every command applied, stamped with its tick: seed + content hash + this log reproduces a session. */
  log: { tick: number; cmd: Command }[];
  queue: Command[];
}

export function createSim(content: Content, seed: number): Sim {
  const state = createState(content, seed);
  return { state, content, nav: buildNav(state.store), log: [], queue: [] };
}

export function enqueue(sim: Sim, cmd: Command): void {
  sim.queue.push(cmd);
}

/** Applies queued commands immediately (they also work while paused). Returns refusal messages. */
export function flushCommands(sim: Sim): string[] {
  const errors: string[] = [];
  for (const cmd of sim.queue) {
    const err = applyCommand(sim.state, sim.content, cmd);
    if (err) errors.push(err);
    else sim.log.push({ tick: sim.state.tick, cmd });
  }
  sim.queue.length = 0;
  return errors;
}

/** One fixed tick, systems in the order of M0 spec §4.2. */
function tickOnce(sim: Sim): void {
  const s = sim.state;
  const c = sim.content;
  const ctx: SimContext = { content: c, nav: sim.nav };
  deliveries(s);
  arrivals(s, ctx);
  customerAI(s, ctx);
  movement(s, ctx);
  tills(s, ctx);
  // Week 4: staffAI (restocking; overnightRestock stands in until then).
  s.tickOfDay++;
  s.tick++;
  if (s.tickOfDay >= ticksPerDay(c.balance)) dayEnd(s, c);
}

/** Runs up to n ticks; stops early at day end (the sim waits for continueDay). Returns ticks run. */
export function step(sim: Sim, n: number): number {
  flushCommands(sim);
  let ran = 0;
  while (ran < n && !sim.state.awaitingContinue) {
    tickOnce(sim);
    ran++;
  }
  return ran;
}

/** Stable fingerprint of the whole state, for determinism tests. */
export function hashState(s: SimState): string {
  return hashString(JSON.stringify(s));
}
