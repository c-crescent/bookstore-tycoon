import type { Content } from '../content/schemas';
import { hashString } from '../content/load';
import { rehome } from './build';
import { applyCommand, type Command } from './commands';
import type { SimContext } from './context';
import { createState } from './init';
import { buildNav, type Nav } from './nav';
import { STARTER_CASH_CENTS, starterCommands } from './starter';
import type { SimState } from './state';
import { arrivals } from './systems/arrivals';
import { customerAI } from './systems/customerAI';
import { dayEnd } from './systems/dayEnd';
import { deliveries } from './systems/deliveries';
import { movement } from './systems/movement';
import { staffAI } from './systems/staffAI';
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
  /** Bumped whenever the layout changes (the worker re-sends it to the UI). */
  layoutVersion: number;
}

/** Commands that change the floor plan or what the fixtures hold. */
const LAYOUT_COMMANDS = new Set<Command['t']>(['expand', 'place', 'move', 'sell', 'setShelf', 'setTable']);

export function createSim(content: Content, seed: number): Sim {
  const state = createState(content, seed);
  return { state, content, nav: buildNav(state.store), log: [], queue: [], layoutVersion: 0 };
}

/** A sim that starts with a furnished, stocked shop, with the shop open at the start of day 1 (tests, bot, headless runs). */
export function createStarterSim(content: Content, seed: number): Sim {
  const sim = createSim(content, seed);
  sim.state.cash = STARTER_CASH_CENTS;
  for (const cmd of starterCommands(content)) enqueue(sim, cmd);
  enqueue(sim, { t: 'continueDay' });
  const errors = flushCommands(sim);
  if (errors.length > 0) throw new Error(`starter shop failed: ${errors.join('; ')}`);
  return sim;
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
    else {
      sim.log.push({ tick: sim.state.tick, cmd });
      if (LAYOUT_COMMANDS.has(cmd.t)) {
        // The layout changed: the flow fields are derived from it, so rebuild them, and send
        // anyone heading for something that moved or went to a new goal.
        sim.nav = buildNav(sim.state.store);
        rehome(sim.state, { content: sim.content, nav: sim.nav }, cmd.t === 'move' || cmd.t === 'sell' || cmd.t === 'setShelf' || cmd.t === 'setTable' ? cmd.id : null);
        sim.layoutVersion++;
      }
    }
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
  staffAI(s, ctx);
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

/** What a saved game is: the seed and every command with its tick. Replaying it rebuilds the state exactly. */
export interface SaveGame {
  v: 1;
  /** The scenario it was played in (saves from before scenarios existed lack it and mean the first). */
  scenario?: string;
  seed: number;
  contentHash: string;
  /** The tick the game had reached, which may be past the last command. */
  tick: number;
  log: { tick: number; cmd: Command }[];
}

export function saveOf(sim: Sim): SaveGame {
  return { v: 1, scenario: sim.content.scenario.id, seed: sim.state.seed, contentHash: sim.state.contentHash, tick: sim.state.tick, log: sim.log.map((e) => ({ tick: e.tick, cmd: e.cmd })) };
}

/** Rebuilds a game from a save: runs to each command's tick, applies it, and ends at the saved tick. */
export function replaySave(content: Content, save: SaveGame): Sim {
  const sim = createSim(content, save.seed);
  for (const { tick, cmd } of save.log) {
    if (sim.state.tick < tick) step(sim, tick - sim.state.tick);
    if (cmd.t === 'debug' && cmd.op === 'stepTicks') {
      // Stepping is done by the worker, not by applyCommand: do it here and log it the same way.
      sim.log.push({ tick: sim.state.tick, cmd });
      step(sim, Number.isFinite(cmd.value) ? Math.max(0, Math.min(6000, Math.floor(cmd.value))) : 0);
    } else {
      enqueue(sim, cmd);
      try { flushCommands(sim); } catch { sim.queue.length = 0; /* a damaged command: skip it */ }
    }
  }
  if (sim.state.tick < save.tick) step(sim, save.tick - sim.state.tick);
  return sim;
}

/** Stable fingerprint of the whole state, for determinism tests. */
export function hashState(s: SimState): string {
  return hashString(JSON.stringify(s));
}
