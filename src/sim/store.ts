import type { Content, Expansion } from '../content/schemas';
import type { SimState, Tile } from './state';

type Store = SimState['store'];

/** How far along the street from the door customers appear and leave. */
const STREET_REACH = 1;

/**
 * Parses terrain rows placed at (ox, oy) of a grid `gridW` wide. Furniture is not in the
 * layout text: the player places it (see build.ts).
 */
function parseRows(content: Content, rows: string[], ox: number, oy: number, gridW: number) {
  const cells: { index: number; tile: Tile }[] = [];
  const entranceTiles: number[] = [];
  for (let ry = 0; ry < rows.length; ry++) {
    for (let x = 0; x < rows[ry]!.length; x++) {
      const kind = content.store.legend[rows[ry]![x]!]!;
      const k = kind === 'wall' || kind === 'entrance' || kind === 'plant' || kind === 'locked' || kind === 'street' ? kind : 'floor';
      const index = (oy + ry) * gridW + ox + x;
      cells.push({ index, tile: { kind: k, fixtureId: null } });
      if (k === 'entrance') entranceTiles.push(index);
    }
  }
  return { cells, entranceTiles };
}

/** Turns the text layout (the whole warehouse as it starts) into tiles. */
export function parseLayout(content: Content): Pick<Store, 'w' | 'h' | 'grid' | 'fixtures' | 'decor' | 'entranceTiles' | 'streetTiles'> {
  const { rows } = content.store;
  const w = rows[0]!.length;
  const parsed = parseRows(content, rows, 0, 0, w);
  const grid: Tile[] = new Array(w * rows.length);
  for (const c of parsed.cells) grid[c.index] = c.tile;
  // Customers appear at, and disappear into, three places: both ends of the street (they walk along it
  // to the door) and the bottom of the street beside the door.
  const h = rows.length;
  const streetTiles: number[] = [];
  const isStreet = (x: number, y: number) => grid[y * w + x]!.kind === 'street';
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) if (isStreet(x, y)) streetTiles.push(y * w + x);
  const xs = parsed.entranceTiles.map((t) => t % w);
  for (let x = Math.max(1, Math.min(...xs) - STREET_REACH); x <= Math.min(w - 2, Math.max(...xs) + STREET_REACH); x++) if (isStreet(x, h - 1)) streetTiles.push((h - 1) * w + x);
  return { w, h, grid, fixtures: [], decor: [], entranceTiles: parsed.entranceTiles, streetTiles };
}

/** Opens an expansion: its rows replace the rectangle it covers. */
export function applyExpansion(store: Store, content: Content, exp: Expansion): void {
  const parsed = parseRows(content, exp.rows, exp.x, exp.y, store.w);
  for (const c of parsed.cells) {
    const here = store.grid[c.index]!.kind;
    if (here !== 'fixture' && here !== 'plant') store.grid[c.index] = c.tile; // never overwrite furniture
  }
  store.entranceTiles.push(...parsed.entranceTiles);
  store.expansions.push(exp.id);
}

/** Why an expansion can't be bought right now, or null if it can. */
export function expansionBlock(s: SimState, exp: Expansion): string | null {
  if (s.store.expansions.includes(exp.id)) return 'Already open';
  const missing = exp.requires.filter((r) => !s.store.expansions.includes(r));
  if (missing.length > 0) return `Open ${missing.join(', ')} first`;
  if (exp.cost > s.cash) return 'Not enough cash';
  return null;
}

/** Extra weekly rent and footfall from the bays that are open. */
export function expansionTotals(s: SimState, c: Content): { rentPerWeek: number; footfallBonus: number } {
  let rentPerWeek = 0, footfallBonus = 0;
  for (const e of c.store.expansions) {
    if (!s.store.expansions.includes(e.id)) continue;
    rentPerWeek += e.rentPerWeekCents;
    footfallBonus += e.footfallBonus;
  }
  return { rentPerWeek, footfallBonus };
}
