import { create } from 'zustand';
import type { RenderFrame, UiSnapshot } from '../sim/snapshot';
import type { CategoryId, Grade, Speed } from '../sim/state';
import type { FloorLayout } from '../render/floor';
import { applyTheme, storedTheme } from './theme';

export type ManageTab = 'build' | 'licenses' | 'stock' | 'hits' | 'staff' | 'store' | 'today' | 'dev';

/** What a click on the floor does in the Build tab. */
export type BuildTool =
  | { mode: 'select' }
  | { mode: 'place'; type: string; category: CategoryId; grade: Grade; rot: 0 | 1 }
  | { mode: 'move'; id: number; rot: 0 | 1 };

interface GameStore {
  snap: UiSnapshot | null;
  floor: FloorLayout | null;
  frame: RenderFrame | null;
  /** The frame before `frame`, and when each arrived (ms), for interpolation. */
  prevFrame: RenderFrame | null;
  frameAt: number;
  prevFrameAt: number;
  /** Draw a debug label on every token. */
  debugLabels: boolean;
  /** Floating "+$" texts: x, y in tile units, the time they appeared (ms). */
  floats: { id: number; cents: number; x: number; y: number; at: number }[];
  manageOpen: boolean;
  manageTab: ManageTab;
  /** Where the Manage window has been dragged to (px inside the stage), or null while it is docked to the right edge. */
  managePos: { x: number; y: number } | null;
  /** Build mode: the active tool, the selected piece and the tile under the pointer. */
  tool: BuildTool;
  selectedId: number | null;
  /** The staff member (or the owner) whose panel is open. */
  selectedStaffId: number | null;
  /** Category and grade used for the next shelf placed. */
  shelfPref: { category: CategoryId | null; grade: Grade };
  hover: { x: number; y: number } | null;
  /** The day report modal is showing (it can be tucked away to build, then reopened). */
  reportOpen: boolean;
  error: { message: string; problems?: string[]; at: number } | null;
  /** The last speed the game ran at (not paused), which the Play button returns to. */
  lastSpeed: Speed;
  /** The colour theme id (see theme.ts). */
  theme: string;
}

const initialTheme = storedTheme();
applyTheme(initialTheme);

export const useGame = create<GameStore>(() => ({
  snap: null, floor: null, frame: null, prevFrame: null, frameAt: 0, prevFrameAt: 0, debugLabels: false, floats: [],
  // The shop starts closed and empty, so the game opens on the Build tab.
  manageOpen: true, manageTab: 'build', managePos: null, tool: { mode: 'select' }, selectedId: null, selectedStaffId: null, shelfPref: { category: null, grade: 'new' }, hover: null, reportOpen: false, error: null, theme: initialTheme, lastSpeed: 1,
}));
