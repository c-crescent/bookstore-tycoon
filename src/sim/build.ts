import type { Content, FurnitureItem } from '../content/schemas';
import { footprint, furnitureDef } from './footprint';
import type { SimContext } from './context';
import { shopLevel } from './level';
import { lineId, lineLicensed } from './lines';
import { buildNav, type Nav } from './nav';
import type { GenreId, Decor, Fixture, Grade, SimState, Tile, Rot } from './state';
import { leave, returnBasket, startSeeking } from './systems/customerAI';

type Store = SimState['store'];
type Piece = { kind: 'fixture'; f: Fixture } | { kind: 'decor'; d: Decor };

/** Pieces count per type: placed fixtures and decor. */
export function countOf(s: SimState, type: string): number {
  return s.store.fixtures.filter((f) => f.type === type).length + s.store.decor.filter((d) => d.type === type).length;
}

function findPiece(store: Store, id: number): Piece | null {
  const f = store.fixtures.find((x) => x.id === id);
  if (f) return { kind: 'fixture', f };
  const d = store.decor.find((x) => x.id === id);
  return d ? { kind: 'decor', d } : null;
}

const NAMES: Record<Fixture['kind'], string> = { shelf: 'shelf', feature: 'feature table', till: 'till' };

/**
 * Checks a candidate layout: every piece must still be reachable from the door, and so must
 * everybody standing in the shop. Returns a message, or null if it is fine.
 */
function layoutProblem(s: SimState, store: Pick<Store, 'w' | 'h' | 'grid' | 'fixtures' | 'entranceTiles' | 'streetTiles'>): string | null {
  const nav = buildNav(store);
  const exit = nav.fields.get('exit')!;
  for (const f of store.fixtures) {
    if (!nav.access.get(f.id)!.some((t) => exit[t]! >= 0)) return `That would cut off the ${NAMES[f.kind]}: leave a walkable way to it from the door`;
  }
  for (const cu of s.customers) if (exit[cu.tile]! < 0) return 'That would trap a customer';
  for (const st of s.staff) if (exit[st.tile]! < 0) return 'That would trap a member of staff';
  return null;
}

/** Tiles someone is standing on or about to step onto. */
export function occupied(s: SimState): Set<number> {
  const t = new Set<number>();
  for (const cu of s.customers) { t.add(cu.tile); if (cu.next >= 0) t.add(cu.next); }
  for (const st of s.staff) { t.add(st.tile); if (st.next >= 0) t.add(st.next); }
  return t;
}

/** Why `tiles` can't hold a piece (other than the piece's own `ignore` tiles), or null. */
function tilesProblem(s: SimState, tiles: number[] | null, ignore: number[] = []): string | null {
  if (!tiles) return 'That does not fit inside the warehouse';
  const busy = occupied(s);
  for (const t of tiles) {
    const k = s.store.grid[t]!.kind;
    if (ignore.includes(t)) continue;
    if (k === 'locked') return 'That part of the warehouse is not open yet';
    if (k === 'wall') return 'Walls are in the way';
    if (k === 'entrance') return 'Keep the door clear';
    if (k === 'street') return 'That is the street';
    if (k !== 'floor') return 'Something is already there';
    if (busy.has(t)) return 'Somebody is standing there';
  }
  return null;
}

function setTiles(grid: Tile[], tiles: number[], tile: Tile): void {
  for (const t of tiles) grid[t] = tile;
}

function makePiece(def: FurnitureItem, id: number, rot: Rot, tiles: number[], opts: { genre?: GenreId | null; grade?: Grade }): Fixture | Decor {
  const base = { id, type: def.id, rot, tiles };
  const capacity = def.capacityPerTile * tiles.length;
  if (def.kind === 'shelf') return { ...base, kind: 'shelf', genre: opts.genre ?? null, grade: opts.grade ?? 'new', units: 0, capacity };
  if (def.kind === 'feature') return { ...base, kind: 'feature', hitId: null, pick: null, units: 0, capacity, visibility: def.visibility ?? 1 };
  if (def.kind === 'till') return { ...base, kind: 'till', staffId: null };
  return base;
}

export interface PlaceArgs { type: string; x: number; y: number; rot: Rot; genre?: GenreId | null; grade?: Grade }

/** Buys and places a piece. Returns an error message or null. */
export function placeFurniture(s: SimState, c: Content, a: PlaceArgs): string | null {
  const def = furnitureDef(c, a.type);
  if (!def) return 'Unknown furniture';
  if (shopLevel(s, c) < def.minLevel) return `Reach shop level ${def.minLevel} first`;
  if (def.maxCount !== undefined && countOf(s, def.id) >= def.maxCount) return `You can only have ${def.maxCount} ${def.name.toLowerCase()}`;
  // A shelf may be placed with no genre yet; a genre that is named has to exist.
  if (def.kind === 'shelf' && a.genre != null && !c.genres.some((x) => x.id === a.genre)) return 'Unknown genre';
  const tiles = footprint(def, a.rot, a.x, a.y, s.store.w, s.store.h);
  const bad = tilesProblem(s, tiles);
  if (bad) return bad;
  if (def.price > s.cash) return 'Not enough cash';
  const id = s.nextId++;
  const piece = makePiece(def, id, a.rot, tiles!, a);
  const grid = [...s.store.grid];
  setTiles(grid, tiles!, { kind: def.kind === 'decor' ? 'plant' : 'fixture', fixtureId: id });
  const fixtures = 'kind' in piece ? [...s.store.fixtures, piece] : s.store.fixtures;
  const problem = layoutProblem(s, { ...s.store, grid, fixtures });
  if (problem) { s.nextId--; return problem; }
  s.store.grid = grid;
  if ('kind' in piece) s.store.fixtures.push(piece); else s.store.decor.push(piece);
  s.cash -= def.price;
  s.ledger.furniture += def.price;
  s.dayStats.furniture += def.price;
  return null;
}

/** Moves (and/or turns) a placed piece for free; its stock goes with it. */
export function moveFurniture(s: SimState, c: Content, id: number, x: number, y: number, rot: Rot): string | null {
  const piece = findPiece(s.store, id);
  if (!piece) return 'Unknown furniture';
  const cur = piece.kind === 'fixture' ? piece.f : piece.d;
  const def = furnitureDef(c, cur.type)!;
  const tiles = footprint(def, rot, x, y, s.store.w, s.store.h);
  const bad = tilesProblem(s, tiles, cur.tiles);
  if (bad) return bad;
  const grid = [...s.store.grid];
  const tile: Tile = { kind: def.kind === 'decor' ? 'plant' : 'fixture', fixtureId: id };
  setTiles(grid, cur.tiles, { kind: 'floor', fixtureId: null });
  setTiles(grid, tiles!, tile);
  const moved = { ...cur, tiles: tiles!, rot };
  const fixtures = piece.kind === 'fixture' ? s.store.fixtures.map((f) => (f.id === id ? (moved as Fixture) : f)) : s.store.fixtures;
  const problem = layoutProblem(s, { ...s.store, grid, fixtures });
  if (problem) return problem;
  s.store.grid = grid;
  cur.tiles = tiles!;
  cur.rot = rot;
  return null;
}

/** Puts a shelf's books back in the storage pool of its line. */
function unloadShelf(s: SimState, f: Fixture): void {
  if (f.kind === 'shelf' && f.genre !== null) {
    const pool = s.store.pools[lineId(f.genre, f.grade)];
    if (pool) pool.units += f.units;
    f.units = 0;
  } else if (f.kind === 'feature') {
    const hit = s.store.hits.find((h) => h.id === f.hitId);
    if (hit) hit.storage += f.units;
    f.units = 0;
    f.hitId = null;
  }
}

/** Sells a piece back for part of its price. Stock on it returns to storage. */
export function sellFurniture(s: SimState, c: Content, id: number): string | null {
  const piece = findPiece(s.store, id);
  if (!piece) return 'Unknown furniture';
  const cur = piece.kind === 'fixture' ? piece.f : piece.d;
  const def = furnitureDef(c, cur.type)!;
  if (piece.kind === 'fixture') {
    unloadShelf(s, piece.f);
    s.store.fixtures = s.store.fixtures.filter((f) => f.id !== id);
  } else s.store.decor = s.store.decor.filter((d) => d.id !== id);
  const grid = [...s.store.grid];
  setTiles(grid, cur.tiles, { kind: 'floor', fixtureId: null });
  s.store.grid = grid;
  const refund = Math.round(def.price * c.furniture.sellBackShare);
  s.cash += refund;
  s.ledger.furniture -= refund;
  s.dayStats.furniture -= refund;
  return null;
}

/** Changes what a shelf holds. Its books go back to storage first. */
export function setShelf(s: SimState, c: Content, id: number, genre: GenreId, grade: Grade): string | null {
  const f = s.store.fixtures.find((x) => x.id === id);
  if (!f || f.kind !== 'shelf') return 'That is not a shelf';
  if (!c.genres.some((x) => x.id === genre)) return 'Unknown genre';
  unloadShelf(s, f);
  f.genre = genre;
  f.grade = grade;
  return null;
}

/** Chooses which hit a feature table shows. Other copies on it go back to storage. */
export function setTable(s: SimState, id: number, hitId: number | null): string | null {
  const f = s.store.fixtures.find((x) => x.id === id);
  if (!f || f.kind !== 'feature') return 'That is not a feature table';
  if (hitId !== null && !s.store.hits.some((h) => h.id === hitId)) return 'Unknown title';
  if (hitId !== null && f.hitId !== hitId) unloadShelf(s, f);
  f.pick = hitId;
  return null;
}

/**
 * After the layout or a fixture changed (nav already rebuilt): customers and staff who were
 * heading for something that is gone or moved pick a new goal, and baskets for a removed
 * till go back on the shelves.
 */
export function rehome(s: SimState, ctx: SimContext, changed: number | null): void {
  const ids = new Set(s.store.fixtures.map((f) => f.id));
  for (const st of s.staff) {
    if (st.task && (!ids.has(st.task.fixtureId) || st.task.fixtureId === changed)) { st.task = null; st.next = -1; }
  }
  const noTill = ctx.nav.till === null;
  for (const cu of s.customers) {
    const target = cu.targetFixture;
    if (noTill && (cu.phase === 'impulse' || cu.phase === 'queue' || cu.phase === 'pay')) {
      returnBasket(s, cu);
      cu.marker = 'none';
      leave(cu);
      continue;
    }
    if (cu.phase === 'impulse' && ctx.nav.till !== null) {
      cu.goal = `f:${ctx.nav.till}`;
      cu.targetFixture = ctx.nav.till;
    } else if ((cu.phase === 'seek' || cu.phase === 'browse' || cu.phase === 'decide') && target !== null && (!ids.has(target) || target === changed)) {
      cu.next = -1;
      startSeeking(s, ctx, cu);
    }
  }
  if (noTill) s.store.tillQueue = [];
  else s.store.tillQueue = s.store.tillQueue.filter((id) => s.customers.some((cu) => cu.id === id && cu.phase === 'queue'));
}

/** Everything that stops the shop opening: a till, a clear way to it, and a shelf with a licensed genre. */
export function openBlockers(s: SimState, nav: Nav = buildNav(s.store)): string[] {
  const out: string[] = [];
  const exit = nav.fields.get('exit')!;
  const reach = (id: number) => nav.access.get(id)!.some((t) => exit[t]! >= 0);
  const till = s.store.fixtures.find((f) => f.kind === 'till');
  if (!till) out.push('Place a till.');
  else if (!reach(till.id)) out.push('Leave a clear way from the door to the till.');
  const shelves = s.store.fixtures.filter((f) => f.kind === 'shelf');
  if (shelves.length === 0) out.push('Place a shelf.');
  else if (!shelves.some((f) => f.kind === 'shelf' && lineLicensed(s, f.genre) && reach(f.id))) {
    const unset = Object.values(s.licenses).some((n) => n > 0) && shelves.some((f) => f.kind === 'shelf' && f.genre === null);
    out.push(unset ? 'Pick a genre for one of your shelves (click it).' : 'Buy a license for the books on one of your shelves (Licenses tab).');
  }
  return out;
}
