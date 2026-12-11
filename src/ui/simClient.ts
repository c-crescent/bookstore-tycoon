import type { Command } from '../sim/commands';
import type { FromWorker, ToWorker } from '../worker/protocol';
import { useGame } from './store';

const worker = new Worker(new URL('../worker/sim.worker.ts', import.meta.url), { type: 'module' });

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const msg = e.data;
  if (msg.t === 'ready') useGame.setState({ floor: { layout: msg.layout, categoryColors: msg.categoryColors, segmentColors: msg.segmentColors } });
  else if (msg.t === 'ui') useGame.setState({ snap: msg.snap });
  else if (msg.t === 'frame') {
    const g = useGame.getState();
    useGame.setState({ prevFrame: g.frame, prevFrameAt: g.frameAt, frame: msg.frame, frameAt: performance.now() });
  }
  else if (msg.t === 'error') useGame.setState({ error: { message: msg.message, problems: msg.problems } });
};

function post(msg: ToWorker) {
  worker.postMessage(msg);
}

let started = false;

export const simClient = {
  /** Safe to call twice (React StrictMode runs effects twice in development). */
  start(seed: number) {
    if (started) return;
    started = true;
    post({ t: 'init', seed });
  },
  send(cmd: Command) { post({ t: 'command', cmd }); },
};
