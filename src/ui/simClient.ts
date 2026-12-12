import type { Command } from '../sim/commands';
import type { SaveGame } from '../sim';
import type { FromWorker, ToWorker } from '../worker/protocol';
import { closeWindow, resetForNewGame, useGame } from './store';

const worker = new Worker(new URL('../worker/sim.worker.ts', import.meta.url), { type: 'module' });

export const FLOAT_MS = 1400;
const SAVE_KEY = 'bookstore-tycoon.save';

/** The saved game in this browser, if there is a readable one. */
function readSave(): SaveGame | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const save = raw ? (JSON.parse(raw) as SaveGame) : null;
    return save && save.v === 1 && Array.isArray(save.log) ? save : null;
  } catch { return null; }
}

export const hasSave = () => readSave() !== null;
let floatId = 1;

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const msg = e.data;
  if (msg.t === 'ready') useGame.setState({ floor: { layout: msg.layout, zones: msg.zones, tillSpots: msg.tillSpots, catalogue: msg.catalogue, categoryColors: msg.categoryColors, segmentColors: msg.segmentColors } });
  else if (msg.t === 'ui') {
    // A day just ended: show its report.
    const was = useGame.getState().snap;
    const dayEnded = msg.snap.awaitingContinue && !!msg.snap.yesterday && !(was?.awaitingContinue && was.day === msg.snap.day);
    useGame.setState({ snap: msg.snap, ...(msg.snap.speed !== 0 ? { lastSpeed: msg.snap.speed } : {}), ...(dayEnded ? { reportOpen: true } : {}) });
  }
  else if (msg.t === 'frame') {
    const g = useGame.getState();
    useGame.setState({ prevFrame: g.frame, prevFrameAt: g.frameAt, frame: msg.frame, frameAt: performance.now() });
  }
  else if (msg.t === 'sale') {
    const now = performance.now();
    const floats = useGame.getState().floats.filter((f) => now - f.at < FLOAT_MS);
    useGame.setState({ floats: [...floats, { id: floatId++, cents: msg.cents, x: msg.x, y: msg.y, at: now }] });
  } else if (msg.t === 'saved') {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(msg.save));
      useGame.setState({ savedAt: Date.now() });
    } catch {
      useGame.setState({ error: { message: 'Could not save: the browser refused to store it.', at: performance.now() } });
    }
  } else if (msg.t === 'repro') {
    const blob = new Blob([JSON.stringify({ seed: msg.seed, contentHash: msg.contentHash, log: msg.log }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `repro-seed${msg.seed}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  } else if (msg.t === 'error') useGame.setState({ error: { message: msg.message, problems: msg.problems, at: performance.now() } });
};

function post(msg: ToWorker) {
  worker.postMessage(msg);
}

let started = false;

export const simClient = {
  /** Safe to call twice (React StrictMode runs effects twice in development). */
  start(seed: number, resume = true) {
    if (started) return;
    started = true;
    const save = (resume ? readSave() : null) ?? undefined;
    // Picking up a game in progress: no need to greet the player with the Build window.
    if (save && save.tick > 0) closeWindow('build');
    post({ t: 'init', seed, save });
  },
  /** Keeps the game in this browser; it is picked up again the next time the page opens. */
  save() { post({ t: 'saveGame' }); },
  /** Throws the current game (and the saved one) away and starts over from a fresh seed. */
  newGame() {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* nothing to remove */ }
    resetForNewGame();
    post({ t: 'init', seed: Math.floor(Math.random() * 2 ** 31) });
  },
  send(cmd: Command) { post({ t: 'command', cmd }); },
  step(ticks: number) { post({ t: 'step', ticks }); },
  exportRepro() { post({ t: 'exportRepro' }); },
};
