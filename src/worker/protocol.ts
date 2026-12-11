import type { Command } from '../sim/commands';
import type { RenderFrame, UiSnapshot } from '../sim/snapshot';
import type { SimState } from '../sim/state';

export type ToWorker =
  | { t: 'init'; seed: number }
  | { t: 'command'; cmd: Command };

export type FromWorker =
  | { t: 'ready'; layout: Pick<SimState['store'], 'w' | 'h' | 'grid' | 'fixtures'>; categoryColors: Record<string, [string, string]>; segmentColors: Record<string, string> }
  | { t: 'ui'; snap: UiSnapshot }
  | { t: 'frame'; frame: RenderFrame }
  | { t: 'error'; message: string; problems?: string[] };
