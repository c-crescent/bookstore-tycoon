import { footprint, furnitureDef } from '../sim/footprint';
import { simClient } from './simClient';
import { useGame } from './store';

/** The piece (fixture or decor) covering a tile, from the layout the worker sent. */
export function pieceAt(tile: number) {
  const fl = useGame.getState().floor;
  if (!fl) return null;
  return fl.layout.fixtures.find((f) => f.tiles.includes(tile)) ?? fl.layout.decor.find((d) => d.tiles.includes(tile)) ?? null;
}

export const pieceById = (id: number | null) => {
  const fl = useGame.getState().floor;
  if (!fl || id === null) return null;
  return fl.layout.fixtures.find((f) => f.id === id) ?? fl.layout.decor.find((d) => d.id === id) ?? null;
};

/** Top-left tile of a placed piece. */
export function anchorOf(tiles: number[], w: number): { x: number; y: number } {
  return { x: Math.min(...tiles.map((t) => t % w)), y: Math.min(...tiles.map((t) => Math.floor(t / w))) };
}

/** True when the Build tab is showing, so the floor takes clicks as build actions. */
export const buildActive = () => {
  const g = useGame.getState();
  return g.windows.build.open;
};

/** What the ghost under the pointer covers, and whether it looks placeable (the sim has the final say). */
export function ghostFor(): { tiles: number[]; ok: boolean; color?: string } | null {
  const g = useGame.getState();
  if (!g.floor || !g.hover || g.tool.mode === 'select') return null;
  // Placing new pieces belongs to the Build window; a selected piece can be moved at any time.
  if (g.tool.mode === 'place' && !buildActive()) return null;
  const { w, h, grid } = g.floor.layout;
  const tool = g.tool;
  let type: string, own: number[] = [];
  if (tool.mode === 'place') type = tool.type;
  else {
    const p = pieceById(tool.id);
    if (!p) return null;
    type = p.type;
    own = p.tiles;
  }
  const def = furnitureDef({ furniture: g.floor.catalogue }, type);
  if (!def) return null;
  const tiles = footprint(def, tool.rot, g.hover.x, g.hover.y, w, h);
  if (!tiles) {
    // Partly outside: show what is inside, in red.
    return { tiles: footprint({ w: 1, h: 1 }, 0, g.hover.x, g.hover.y, w, h) ?? [], ok: false };
  }
  const busy = g.frame?.busy ?? [];
  const ok = tiles.every((t) => own.includes(t) || (grid[t]?.kind === 'floor' && !busy.includes(t)));
  return { tiles, ok, color: tool.mode === 'place' ? g.floor.categoryColors[tool.category]?.[0] : undefined };
}

export function rotateTool(): void {
  const g = useGame.getState();
  if (g.tool.mode === 'select') {
    // Turn the selected piece in place.
    const p = pieceById(g.selectedId);
    if (!p || !g.floor) return;
    const a = anchorOf(p.tiles, g.floor.layout.w);
    simClient.send({ t: 'move', id: p.id, x: a.x, y: a.y, rot: p.rot === 1 ? 0 : 1 });
  } else useGame.setState({ tool: { ...g.tool, rot: g.tool.rot === 1 ? 0 : 1 } });
}
