import { create } from 'zustand';
import type { RenderFrame, UiSnapshot } from '../sim/snapshot';
import type { FloorLayout } from '../render/floor';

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
  error: { message: string; problems?: string[] } | null;
}

export const useGame = create<GameStore>(() => ({ snap: null, floor: null, frame: null, prevFrame: null, frameAt: 0, prevFrameAt: 0, debugLabels: false, floats: [], error: null }));
