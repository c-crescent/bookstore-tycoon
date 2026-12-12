import type { SimState } from './state';

/**
 * Flow-field navigation (M0 spec §4.3). For each target there is one BFS distance
 * map over walkable tiles; a walker steps to the neighbour with the lowest distance.
 * Fields depend only on the layout, so they live beside the state (not in it) and
 * are rebuilt when the layout changes (never in M0).
 */
export interface Nav {
  w: number;
  h: number;
  walkable: boolean[];
  /** Street tiles and doorway tiles. Walls are not tiles: you can step between the street and the shop only through a doorway. */
  street: boolean[];
  door: boolean[];
  /** Walkable tiles next to each fixture, by fixture id. */
  access: Map<number, number[]>;
  /** Distance maps by goal key ("f:<fixtureId>", "exit"); -1 = unreachable. */
  fields: Map<string, Int32Array>;
  /** The first till, and the tiles its queue fills, nearest first (not the doorway). */
  till: number | null;
  queueSlots: number[];
  /** The two tiles to work each till from, by till fixture id. Customers never queue on them. */
  tillSpots: Map<number, number[]>;
  /** A circuit past every shelf and table: one floor tile beside each, in order round the shop. Staff stroll it while restocking (for show). */
  patrol: number[];
}

/** Queue positions beyond this share the last tile. */
const MAX_QUEUE_SLOTS = 16;

/** Neighbour offsets in a fixed order (up, right, down, left). */
const DIRS: readonly [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function neighbours(nav: Pick<Nav, 'w' | 'h' | 'street' | 'door'>, tile: number): number[] {
  const x = tile % nav.w, y = Math.floor(tile / nav.w);
  const out: number[] = [];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= nav.w || ny >= nav.h) continue;
    const n = ny * nav.w + nx;
    // The wall between the street and the shop has a gap only at the door.
    if (nav.street[tile] !== nav.street[n] && !nav.door[tile] && !nav.door[n]) continue;
    out.push(n);
  }
  return out;
}

export function bfs(nav: Pick<Nav, 'w' | 'h' | 'walkable' | 'street' | 'door'>, targets: number[]): Int32Array {
  const dist = new Int32Array(nav.w * nav.h).fill(-1);
  const queue: number[] = [];
  for (const t of targets) {
    if (dist[t] === -1) { dist[t] = 0; queue.push(t); }
  }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]!;
    for (const n of neighbours(nav, cur)) {
      if (nav.walkable[n] && dist[n] === -1) {
        dist[n] = dist[cur]! + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

export function buildNav(store: Pick<SimState['store'], 'w' | 'h' | 'grid' | 'fixtures' | 'entranceTiles' | 'streetTiles'>): Nav {
  const { w, h, grid } = store;
  const walkable = grid.map((t) => t.kind === 'floor' || t.kind === 'entrance' || t.kind === 'street');
  const street = grid.map((t) => t.kind === 'street'), door = grid.map((t) => t.kind === 'entrance');
  const nav: Nav = { w, h, walkable, street, door, access: new Map(), fields: new Map(), till: null, queueSlots: [], tillSpots: new Map(), patrol: [] };
  for (const f of store.fixtures) {
    const acc = new Set<number>();
    for (const t of f.tiles) for (const n of neighbours(nav, t)) if (walkable[n]) acc.add(n);
    const tiles = [...acc].sort((a, b) => a - b);
    nav.access.set(f.id, tiles);
    nav.fields.set(`f:${f.id}`, bfs(nav, tiles));
  }
  // "exit" leads out the door and along the street to where customers disappear.
  nav.fields.set('exit', bfs(nav, store.streetTiles));

  for (const f of store.fixtures) if (f.kind === 'till') nav.tillSpots.set(f.id, workSpots(nav, grid, f.tiles));
  const spotTiles = new Set([...nav.tillSpots.values()].flat());
  nav.patrol = patrolStops(nav, store.fixtures, grid, spotTiles);

  const till = store.fixtures.find((f) => f.kind === 'till');
  if (till) {
    nav.till = till.id;
    const field = nav.fields.get(`f:${till.id}`)!;
    const doorway = new Set(store.entranceTiles);
    nav.queueSlots = [...field.keys()]
      .filter((t) => field[t]! >= 0 && !doorway.has(t) && grid[t]!.kind !== 'street' && !spotTiles.has(t))
      .sort((a, b) => field[a]! - field[b]! || a - b)
      .slice(0, MAX_QUEUE_SLOTS);
  }
  return nav;
}

/**
 * The two floor tiles to work a till from: the free side of the till (behind it first, then
 * in front, then left, then right) whose tiles all lie on open floor. With no such side, the
 * first two open tiles beside it.
 */
function workSpots(nav: Pick<Nav, 'w' | 'h'>, grid: SimState['store']['grid'], tiles: number[]): number[] {
  const { w } = nav;
  const xs = tiles.map((t) => t % w), ys = tiles.map((t) => Math.floor(t / w));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < nav.h && grid[y * w + x]!.kind === 'floor';
  const row = (y: number) => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y] as const);
  const col = (x: number) => Array.from({ length: y1 - y0 + 1 }, (_, i) => [x, y0 + i] as const);
  const sides = [row(y0 - 1), row(y1 + 1), col(x0 - 1), col(x1 + 1)];
  const side = sides.find((s) => s.length === 2 && s.every(([x, y]) => open(x, y)));
  const pick = side ?? sides.flat().filter(([x, y]) => open(x, y)).slice(0, 2);
  return pick.map(([x, y]) => y * w + x);
}

/**
 * One open floor tile beside each shelf and feature table (not a till spot), ordered by angle round
 * the middle of them so walking the list in turn goes round the shop in a circle.
 */
function patrolStops(nav: Nav, fixtures: SimState['store']['fixtures'], grid: SimState['store']['grid'], spots: Set<number>): number[] {
  const stops = new Set<number>();
  for (const f of fixtures) {
    if (f.kind === 'till') continue;
    const tile = (nav.access.get(f.id) ?? []).find((t) => grid[t]!.kind === 'floor' && !spots.has(t));
    if (tile !== undefined) stops.add(tile);
  }
  const list = [...stops];
  if (list.length === 0) return list;
  const cx = list.reduce((a, t) => a + (t % nav.w), 0) / list.length, cy = list.reduce((a, t) => a + Math.floor(t / nav.w), 0) / list.length;
  const angle = (t: number) => Math.atan2(Math.floor(t / nav.w) - cy, (t % nav.w) - cx);
  return list.sort((a, b) => angle(a) - angle(b) || a - b);
}

/** A flow field to one tile, built the first time it is asked for (it is cleared with the nav when the layout changes). */
export function fieldToTile(nav: Nav, tile: number): Int32Array {
  const key = `t:${tile}`;
  let f = nav.fields.get(key);
  if (!f) { f = bfs(nav, [tile]); nav.fields.set(key, f); }
  return f;
}

/**
 * The next tile towards a goal, or -1 when already there (or stuck).
 * Ties go to a different direction per walker (`spread`), so customers
 * heading the same way fan out a little instead of walking in single file.
 */
export function nextStep(nav: Nav, goal: string, tile: number, spread: number): number {
  const field = nav.fields.get(goal);
  if (!field) return -1;
  const here = field[tile]!;
  if (here <= 0) return -1;
  const ns = neighbours(nav, tile);
  let best = -1, bestD = here;
  for (let i = 0; i < ns.length; i++) {
    const n = ns[(i + spread) % ns.length]!;
    const d = field[n]!;
    if (d >= 0 && d < bestD) { best = n; bestD = d; }
  }
  return best;
}

/** The tiles a walker would pass going from `from` to a goal (excluding `from`), at most `max` steps. */
export function pathTiles(nav: Nav, goal: string, from: number, spread: number, max = 60): number[] {
  const out: number[] = [];
  let t = from;
  while (out.length < max) {
    const n = nextStep(nav, goal, t, spread);
    if (n === -1) break;
    out.push(n);
    t = n;
  }
  return out;
}

export function distance(nav: Nav, goal: string, tile: number): number {
  return nav.fields.get(goal)?.[tile] ?? -1;
}
