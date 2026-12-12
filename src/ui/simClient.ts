import type { Command } from '../sim/commands';
import { recordResult } from '../sim/progress';
import { CAMPAIGN } from './campaign';
import { saveProgress } from './progressStorage';
import { clearSlot, readSlot, writeSlot } from './saveSlots';
import { playOrder, playSale } from './sound';
import type { FromWorker, ToWorker } from '../worker/protocol';
import { closeWindow, resetForNewGame, useGame } from './store';

const worker = new Worker(new URL('../worker/sim.worker.ts', import.meta.url), { type: 'module' });

export const FLOAT_MS = 1400;

/** The saved game for a scenario in this browser, if there is a readable one. */
const readSave = (scenario: string) => readSlot(localStorage, scenario);
export const hasSave = (scenario: string): boolean => readSave(scenario) !== null;

/** Counts game starts; snapshots from an earlier game are ignored. */
let epoch = 0;
let floatId = 1;

/** Writes a finished scenario into the campaign progress (only if it improves on what is there). */
function keepResult(id: string, stars: 0 | 1 | 2 | 3) {
  const g = useGame.getState();
  if ((g.progress.best[id] ?? -1) >= stars) return;
  const progress = recordResult(CAMPAIGN, g.progress, id, stars);
  useGame.setState({ progress });
  saveProgress(progress);
}

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const msg = e.data;
  if ((msg.t === 'ready' || msg.t === 'ui') && msg.epoch !== epoch) return;
  if (msg.t === 'ready') useGame.setState({ floor: { layout: msg.layout, zones: msg.zones, tillSpots: msg.tillSpots, catalogue: msg.catalogue, genreColors: msg.genreColors, genreShort: msg.genreShort, segmentColors: msg.segmentColors } });
  else if (msg.t === 'ui') {
    // A day just ended: show its report.
    const was = useGame.getState().snap;
    const dayEnded = msg.snap.awaitingContinue && !!msg.snap.yesterday && !(was?.awaitingContinue && was.day === msg.snap.day);
    // The goal was just judged while playing: show the result (not when a game with a result is merely loaded).
    const judged = !!msg.snap.result && !!was && !was.result;
    useGame.setState({ snap: msg.snap, ...(msg.snap.speed !== 0 ? { lastSpeed: msg.snap.speed } : {}), ...(dayEnded ? { reportOpen: true } : {}), ...(judged ? { resultOpen: true } : {}) });
    if (msg.snap.result) keepResult(msg.snap.scenario.id, msg.snap.result.stars);
  }
  else if (msg.t === 'frame') {
    const g = useGame.getState();
    useGame.setState({ prevFrame: g.frame, prevFrameAt: g.frameAt, frame: msg.frame, frameAt: performance.now() });
  }
  else if (msg.t === 'ordered') {
    if (useGame.getState().sound) playOrder();
  }
  else if (msg.t === 'sale') {
    if (useGame.getState().sound) playSale();
    const now = performance.now();
    const floats = useGame.getState().floats.filter((f) => now - f.at < FLOAT_MS);
    useGame.setState({ floats: [...floats, { id: floatId++, cents: msg.cents, x: msg.x, y: msg.y, at: now }] });
  } else if (msg.t === 'saved') {
    try {
      writeSlot(localStorage, msg.save);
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

/** Starts a game in the worker: a new one, or the scenario's saved one. The page shows nothing of the old game meanwhile. */
function startGame(scenario: string, seed: number, save: ReturnType<typeof readSave>): void {
  epoch++;
  resetForNewGame();
  // Picking up a game in progress: no need to greet the player with the Build window.
  if (save && save.tick > 0) closeWindow('build');
  post({ t: 'init', seed, scenario, save: save ?? undefined, epoch });
}

const freshSeed = () => Math.floor(Math.random() * 2 ** 31);

export const simClient = {
  /** A repeatable game for a given seed (the `?seed=` link): always new, never a saved one. Safe to call twice (React StrictMode runs effects twice in development). */
  start(seed: number) {
    if (started) return;
    started = true;
    startGame(CAMPAIGN[0]!.id, seed, null);
  },
  /** Opens a scenario from the world map: its saved game if it has one, else a new game. */
  open(scenario: string) { startGame(scenario, freshSeed(), readSave(scenario)); },
  /** Keeps the game in this browser, in its scenario's slot; it is picked up again from the world map. */
  save() { post({ t: 'saveGame' }); },
  /** Throws the current scenario's game (and its saved one) away and starts it over from a fresh seed. */
  restart(scenario: string) {
    try { clearSlot(localStorage, scenario); } catch { /* nothing to remove */ }
    startGame(scenario, freshSeed(), null);
  },
  send(cmd: Command) { post({ t: 'command', cmd }); },
  step(ticks: number) { post({ t: 'step', ticks }); },
  exportRepro() { post({ t: 'exportRepro' }); },
};

// Dev only: lets a script drive the running sim from the console (for example to fast-forward a whole scenario).
if (import.meta.env.DEV) (window as unknown as { __simClient: typeof simClient }).__simClient = simClient;
