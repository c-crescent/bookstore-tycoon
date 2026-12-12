import type { Command } from '../sim/commands';
import type { RenderFrame, UiSnapshot } from '../sim/snapshot';
import type { FurnitureItem } from '../content/schemas';
import type { Zone } from '../render/floor';
import type { SimState } from '../sim/state';
import type { SaveGame } from '../sim';

export type ToWorker =
  /** Start a game: a new one from the seed, or the saved one when `save` is given. */
  /** `epoch` counts game starts, so the page can ignore snapshots of a game it has since left. */
  | { t: 'init'; seed: number; scenario?: string; save?: SaveGame; epoch: number }
  | { t: 'saveGame' }
  | { t: 'command'; cmd: Command }
  /** Run n ticks (used by "Step 1 min" while paused). */
  | { t: 'step'; ticks: number }
  | { t: 'exportRepro' };

export type FromWorker =
  /** Sent at start and again whenever the layout changes (an expansion was bought). */
  | { t: 'ready'; epoch: number; layout: Pick<SimState['store'], 'w' | 'h' | 'grid' | 'fixtures' | 'decor'>; zones: Zone[]; tillSpots: number[]; catalogue: { items: FurnitureItem[]; sellBackShare: number }; genreColors: Record<string, [string, string]>; genreShort: Record<string, string>; segmentColors: Record<string, string> }
  | { t: 'ui'; snap: UiSnapshot; epoch: number }
  | { t: 'frame'; frame: RenderFrame }
  /** A till sale, for the floating "+$" (x, y in tile units). Sales within one loop are summed. */
  | { t: 'sale'; cents: number; x: number; y: number }
  /** An order the player placed (books or hit copies) was accepted. */
  | { t: 'ordered' }
  | { t: 'repro'; seed: number; contentHash: string; log: { tick: number; cmd: Command }[] }
  | { t: 'saved'; save: SaveGame }
  | { t: 'error'; message: string; problems?: string[] };
