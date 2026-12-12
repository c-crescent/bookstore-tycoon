import { create } from 'zustand';
import type { RenderFrame, UiSnapshot } from '../sim/snapshot';
import type { GenreId, Grade, Speed, Rot } from '../sim/state';
import type { FloorLayout } from '../render/floor';
import { storedSound } from './sound';
import { applyTheme, storedTheme } from './theme';
import type { Progress } from '../sim/progress';
import { loadProgress } from './progressStorage';
import { loadProfile, type Profile } from './profile';

import { WINDOWS, type WindowId } from './windows';

/** One management window: open or not, where it was dragged to (px inside the stage, null = the default cascade spot), and its stacking order. */
export interface WindowState { open: boolean; pos: { x: number; y: number } | null; z: number; slot: number }

/** What a click on the floor does in the Build tab. */
export type BuildTool =
  | { mode: 'select' }
  | { mode: 'place'; type: string; genre: GenreId | null; grade: Grade; rot: Rot }
  | { mode: 'move'; id: number; rot: Rot };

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
  windows: Record<WindowId, WindowState>;
  /** The highest z handed out so far: focusing a window gives it the next one. */
  zTop: number;
  /** Dev only: every city counts as open on the world map (not saved). */
  devOpenAll: boolean;
  /** Who is playing (asked for once, then kept for every scenario). */
  profile: Profile;
  /** Which screen is showing: the world map (the start screen) or the game. */
  screen: 'map' | 'game';
  /** The city picked on the world map, whose briefing is open. */
  mapSelected: string | null;
  /** Stars and unlocks across the campaign. */
  progress: Progress;
  /** The scenario result screen is showing (it appears when the goal is judged, and can be put away). */
  resultOpen: boolean;
  /** When the game was last saved from the options menu (ms), for the "Saved" note. */
  savedAt: number | null;
  /** Build mode: the active tool, the selected piece and the tile under the pointer. */
  tool: BuildTool;
  selectedId: number | null;
  /** The staff member (or the owner) whose panel is open. */
  selectedStaffId: number | null;
  /** Genre and grade used for the next shelf placed. */
  shelfPref: { genre: GenreId | null; grade: Grade };
  hover: { x: number; y: number } | null;
  /** The day report modal is showing (it can be tucked away to build, then reopened). */
  reportOpen: boolean;
  error: { message: string; problems?: string[]; at: number } | null;
  /** The last speed the game ran at (not paused), which the Play button returns to. */
  lastSpeed: Speed;
  /** The colour theme id (see theme.ts). */
  theme: string;
  /** Whether sound effects play (see sound.ts). */
  sound: boolean;
}

const initialTheme = storedTheme();
applyTheme(initialTheme);

const POS_KEY = 'bookstore-tycoon.windows';

function storedPositions(): Partial<Record<WindowId, { x: number; y: number }>> {
  const out: Partial<Record<WindowId, { x: number; y: number }>> = {};
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) ?? '{}') as Record<string, { x?: unknown; y?: unknown } | null>;
    // Only trust finite numbers, in a sane range: anything else (hand-edited storage) is dropped.
    for (const w of WINDOWS) {
      const p = raw?.[w.id];
      if (p && typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < 20000 && Math.abs(p.y) < 20000) out[w.id] = { x: p.x, y: p.y };
    }
  } catch { /* unreadable: use the default spots */ }
  return out;
}

/** Every window closed except Build: the shop starts closed and empty, so the game opens there. */
function initialWindows(): Record<WindowId, WindowState> {
  const saved = storedPositions();
  return Object.fromEntries(WINDOWS.map((w) => [w.id, { open: w.id === 'build', pos: saved[w.id] ?? null, z: 1, slot: 0 }])) as Record<WindowId, WindowState>;
}

export const useGame = create<GameStore>(() => ({
  snap: null, floor: null, frame: null, prevFrame: null, frameAt: 0, prevFrameAt: 0, debugLabels: false, floats: [],
  windows: initialWindows(), zTop: 1, savedAt: null, progress: loadProgress(), profile: loadProfile(), devOpenAll: false, resultOpen: false,
  // A link with ?seed= is a repeatable game and goes straight to the floor.
  screen: new URLSearchParams(location.search).has('seed') ? 'game' : 'map', mapSelected: null,
  tool: { mode: 'select' }, selectedId: null, selectedStaffId: null, shelfPref: { genre: null, grade: 'new' }, hover: null, reportOpen: false, error: null, theme: initialTheme, sound: storedSound(), lastSpeed: 1,
}));

const patch = (id: WindowId, change: Partial<WindowState>) =>
  useGame.setState((g) => ({ windows: { ...g.windows, [id]: { ...g.windows[id], ...change } } }));

/** Opens a window (or brings it to the front if it is already open). New windows cascade a little so they do not hide each other. */
export function openWindow(id: WindowId): void {
  const g = useGame.getState();
  const was = g.windows[id];
  const openCount = Object.values(g.windows).filter((w) => w.open).length;
  useGame.setState({ zTop: g.zTop + 1 });
  patch(id, { open: true, z: g.zTop + 1, slot: was.open ? was.slot : openCount % 6 });
}

export function closeWindow(id: WindowId): void { patch(id, { open: false }); }

export function toggleWindow(id: WindowId): void {
  if (useGame.getState().windows[id].open) closeWindow(id); else openWindow(id);
}

/** Brings an open window to the front. */
export function focusWindow(id: WindowId): void {
  const g = useGame.getState();
  if (g.windows[id].z === g.zTop) return;
  useGame.setState({ zTop: g.zTop + 1 });
  patch(id, { z: g.zTop + 1 });
}

export function moveWindow(id: WindowId, pos: { x: number; y: number } | null): void {
  patch(id, { pos });
}

/** Remember where windows were dragged, for the next visit. */
export function rememberPositions(): void {
  const out: Record<string, { x: number; y: number }> = {};
  for (const [id, w] of Object.entries(useGame.getState().windows)) if (w.pos) out[id] = w.pos;
  try { localStorage.setItem(POS_KEY, JSON.stringify(out)); } catch { /* private mode: positions just are not kept */ }
}

export const isOpen = (id: WindowId) => useGame.getState().windows[id].open;

/** The open window on top, for Esc. */
export function frontWindow(): WindowId | null {
  const open = Object.entries(useGame.getState().windows).filter(([, w]) => w.open);
  if (open.length === 0) return null;
  return open.reduce((a, b) => (b[1].z > a[1].z ? b : a))[0] as WindowId;
}

/** A new game: forget the old one's selection, tools and open reports. */
export function resetForNewGame(): void {
  useGame.setState({ tool: { mode: 'select' }, selectedId: null, selectedStaffId: null, hover: null, reportOpen: false, resultOpen: false, floats: [], error: null, snap: null, frame: null, prevFrame: null });
  openWindow('build');
}
