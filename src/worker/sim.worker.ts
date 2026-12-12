import { ContentError, loadContent } from '../content/load';
import { createSim, enqueue, flushCommands, replaySave, saveOf, step, type Sim } from '../sim';
import { parseSave } from '../sim/sanitize';
import { renderFrame, uiSnapshot } from '../sim/snapshot';
import { TICKS_PER_SECOND_AT_1X } from '../sim/time';
import type { FromWorker, ToWorker } from './protocol';

// The worker global, typed narrowly so the app can keep the DOM lib.
const ctx = self as unknown as {
  postMessage(msg: FromWorker): void;
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
};

const LOOP_MS = 1000 / 60;
const MAX_TICKS_PER_LOOP = 1000; // avoids a catch-up spiral after the tab sleeps
const UI_EVERY_MS = 250;

let sim: Sim | null = null;
let last = 0;
let carry = 0;
let lastUi = 0;
let postedLayout = -1;
let looping = false;
let epoch = 0;

function postUi() {
  if (sim) ctx.postMessage({ t: 'ui', snap: uiSnapshot(sim.state, sim.content), epoch });
}

function postLayout() {
  if (!sim) return;
  const content = sim.content;
  const genreColors = Object.fromEntries(content.genres.map((c) => [c.id, [c.color, c.colorDark] as [string, string]]));
  const genreShort = Object.fromEntries(content.genres.map((c) => [c.id, c.short]));
  const segmentColors = Object.fromEntries(content.segments.map((x) => [x.id, x.color]));
  const { w, h, grid, fixtures, decor, expansions } = sim.state.store;
  const zones = content.store.expansions.map((e) => ({
    id: e.id, name: e.name, cost: e.cost, owned: expansions.includes(e.id), requires: e.requires,
    x: e.x, y: e.y, w: e.rows[0]!.length, h: e.rows.length,
  }));
  ctx.postMessage({ t: 'ready', epoch, layout: { w, h, grid, fixtures, decor }, zones, tillSpots: [...sim.nav.tillSpots.values()].flat(), catalogue: content.furniture, genreColors, genreShort, segmentColors });
  postedLayout = sim.layoutVersion;
}

function announceSale(cents: number) {
  if (!sim || cents <= 0) return;
  const till = sim.state.store.fixtures.find((f) => f.kind === 'till');
  const tile = till?.tiles[0] ?? 0;
  const w = sim.state.store.w;
  ctx.postMessage({ t: 'sale', cents, x: (tile % w) + 0.5, y: Math.floor(tile / w) });
}

function loop() {
  if (!sim) return;
  const now = performance.now();
  const dt = now - last;
  last = now;
  const s = sim.state;
  if (s.speed > 0 && !s.awaitingContinue) {
    carry += (dt / 1000) * TICKS_PER_SECOND_AT_1X * s.speed;
    const n = Math.min(MAX_TICKS_PER_LOOP, Math.floor(carry));
    carry -= n;
    if (carry > MAX_TICKS_PER_LOOP) carry = 0;
    const before = s.ledger.revenue;
    step(sim, n);
    announceSale(s.ledger.revenue - before);
  } else {
    carry = 0;
  }
  ctx.postMessage({ t: 'frame', frame: renderFrame(s, sim.content) });
  if (now - lastUi >= UI_EVERY_MS || s.awaitingContinue) {
    lastUi = now;
    postUi();
  }
  setTimeout(loop, LOOP_MS);
}

ctx.onmessage = (e) => {
  const msg = e.data;
  if (msg.t === 'init') {
    try {
      epoch = msg.epoch;
      const content = loadContent(msg.save?.scenario ?? msg.scenario);
      if (msg.save && !parseSave(msg.save)) throw new Error('That saved game is damaged, so a new game was started.');
      if (msg.save && msg.save.contentHash !== content.hash) throw new Error('That saved game is from an older version of the shop, so a new game was started.');
      sim = msg.save ? replaySave(content, msg.save) : createSim(content, msg.seed);
      carry = 0;
      postLayout();
      last = performance.now();
      postUi();
      if (!looping) { looping = true; loop(); }
    } catch (err) {
      if (msg.save) {
        // A save that cannot be loaded (old version, damaged): say so and fall back to a new game.
        ctx.postMessage({ t: 'error', message: err instanceof Error ? err.message : String(err) });
        ctx.onmessage?.({ data: { t: 'init', seed: msg.seed, scenario: msg.scenario, epoch: msg.epoch } } as MessageEvent<ToWorker>);
        return;
      }
      ctx.postMessage({ t: 'error', message: String(err), problems: err instanceof ContentError ? err.problems : undefined });
    }
  } else if (msg.t === 'step' && sim) {
    const before = sim.state.ledger.revenue;
    const n = Math.max(0, Math.min(6000, Math.floor(msg.ticks)));
    flushCommands(sim);
    sim.log.push({ tick: sim.state.tick, cmd: { t: 'debug', op: 'stepTicks', value: n } });
    step(sim, n);
    announceSale(sim.state.ledger.revenue - before);
    ctx.postMessage({ t: 'frame', frame: renderFrame(sim.state, sim.content) });
    postUi();
  } else if (msg.t === 'saveGame' && sim) {
    ctx.postMessage({ t: 'saved', save: saveOf(sim) });
  } else if (msg.t === 'exportRepro' && sim) {
    ctx.postMessage({ t: 'repro', seed: sim.state.seed, contentHash: sim.state.contentHash, log: sim.log });
  } else if (msg.t === 'command' && sim) {
    enqueue(sim, msg.cmd);
    const errors = flushCommands(sim);
    if (sim.layoutVersion !== postedLayout) postLayout();
    if (errors.length) ctx.postMessage({ t: 'error', message: errors.join('; ') });
    else if (msg.cmd.t === 'placeOrder' || msg.cmd.t === 'orderHit') ctx.postMessage({ t: 'ordered' });
    postUi();
  }
};
