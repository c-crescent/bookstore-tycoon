import { create } from 'zustand';
import type { RenderFrame, UiSnapshot } from '../sim/snapshot';
import type { FloorLayout } from '../render/floor';

interface GameStore {
  snap: UiSnapshot | null;
  floor: FloorLayout | null;
  frame: RenderFrame | null;
  error: { message: string; problems?: string[] } | null;
}

export const useGame = create<GameStore>(() => ({ snap: null, floor: null, frame: null, error: null }));
