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
  error: { message: string; problems?: string[] } | null;
}

export const useGame = create<GameStore>(() => ({ snap: null, floor: null, frame: null, prevFrame: null, frameAt: 0, prevFrameAt: 0, error: null }));
