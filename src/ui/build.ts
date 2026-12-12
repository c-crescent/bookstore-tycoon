import { footprint, furnitureDef, workSpots } from '../sim/footprint';
import type { Rot, Tile } from '../sim/state';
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

/** Whether a piece could go on these tiles (`own`: the ones it already covers). The sim has the final say. */
function fits(tiles: number[], own: number[]): boolean {
  const g = useGame.getState();
  const busy = g.frame?.busy ?? [];
  return tiles.every((t) => own.includes(t) || (g.floor?.layout.grid[t]?.kind === 'floor' && !busy.includes(t)));
}

/** The grid as it would be with a piece lifted from `own` and put down on `tiles`. */
function gridWith(grid: readonly Tile[], own: number[], tiles: number[]): Tile[] {
  const next = [...grid];
  for (const t of own) next[t] = { kind: 'floor', fixtureId: null };
  for (const t of tiles) next[t] = { kind: 'fixture', fixtureId: null };
  return next;
}

/** What the ghost under the pointer covers, and whether it looks placeable (the sim has the final say). */
export function ghostFor(): { tiles: number[]; ok: boolean; color?: string; spots?: number[] } | null {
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
  const ok = fits(tiles, own);
  // A till also shows where it would be worked from.
  const spots = def.kind === 'till' ? workSpots({ w, h }, gridWith(grid, own, tiles), tiles, tool.rot) : undefined;
  return { tiles, ok, spots, color: tool.mode === 'place' ? g.floor.genreColors[tool.genre ?? '']?.[0] : undefined };
}

export function rotateTool(): void {
  const g = useGame.getState();
  if (!g.floor) return;
  const tool = g.tool;
  const piece = tool.mode === 'place' ? null : pieceById(tool.mode === 'move' ? tool.id : g.selectedId);
  const type = tool.mode === 'place' ? tool.type : piece?.type;
  const def = type === undefined ? undefined : furnitureDef({ furniture: g.floor.catalogue }, type);
  if (!def) return;
  // A till has four facings; anything else only lies one way or the other.
  const turns = def.kind === 'till' ? 4 : 2;
  const next = (rot: Rot, by: number) => ((rot + by) % turns) as Rot;
  if (tool.mode !== 'select') { useGame.setState({ tool: { ...tool, rot: next(tool.rot, 1) } }); return; }
  // Turn the selected piece in place, passing over a facing that does not fit there.
  const { w, h } = g.floor.layout;
  const a = anchorOf(piece!.tiles, w);
  for (let by = 1; by < turns; by++) {
    const rot = next(piece!.rot, by);
    const tiles = footprint(def, rot, a.x, a.y, w, h);
    if (tiles && fits(tiles, piece!.tiles)) { simClient.send({ t: 'move', id: piece!.id, x: a.x, y: a.y, rot }); return; }
  }
  // None fits: ask anyway, so the game says why.
  simClient.send({ t: 'move', id: piece!.id, x: a.x, y: a.y, rot: next(piece!.rot, 1) });
}
