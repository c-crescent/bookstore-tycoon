import { ContentError, loadContent } from '../content/load';
import { createSim, enqueue, flushCommands, step, type Sim } from '../sim';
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

function postUi() {
  if (sim) ctx.postMessage({ t: 'ui', snap: uiSnapshot(sim.state, sim.content) });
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
    step(sim, n);
  } else {
    carry = 0;
  }
  ctx.postMessage({ t: 'frame', frame: renderFrame(s) });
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
      const content = loadContent();
      sim = createSim(content, msg.seed);
      const categoryColors = Object.fromEntries(content.categories.map((c) => [c.id, [c.color, c.colorDark] as [string, string]]));
      const segmentColors = Object.fromEntries(content.segments.map((x) => [x.id, x.color]));
      const { w, h, grid, fixtures } = sim.state.store;
      ctx.postMessage({ t: 'ready', layout: { w, h, grid, fixtures }, categoryColors, segmentColors });
      last = performance.now();
      postUi();
      loop();
    } catch (err) {
      ctx.postMessage({ t: 'error', message: String(err), problems: err instanceof ContentError ? err.problems : undefined });
    }
  } else if (msg.t === 'command' && sim) {
    enqueue(sim, msg.cmd);
    const errors = flushCommands(sim);
    if (errors.length) ctx.postMessage({ t: 'error', message: errors.join('; ') });
    postUi();
  }
};
