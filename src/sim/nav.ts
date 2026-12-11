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
  /** Walkable tiles next to each fixture, by fixture id. */
  access: Map<number, number[]>;
  /** Distance maps by goal key ("f:<fixtureId>", "exit"); -1 = unreachable. */
  fields: Map<string, Int32Array>;
  /** The first till, and the tiles its queue fills, nearest first (not the doorway). */
  till: number | null;
  queueSlots: number[];
}

/** Queue positions beyond this share the last tile. */
const MAX_QUEUE_SLOTS = 16;

/** Neighbour offsets in a fixed order (up, right, down, left). */
const DIRS: readonly [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function neighbours(nav: Pick<Nav, 'w' | 'h'>, tile: number): number[] {
  const x = tile % nav.w, y = Math.floor(tile / nav.w);
  const out: number[] = [];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < nav.w && ny < nav.h) out.push(ny * nav.w + nx);
  }
  return out;
}

export function bfs(nav: Pick<Nav, 'w' | 'h' | 'walkable'>, targets: number[]): Int32Array {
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

export function buildNav(store: Pick<SimState['store'], 'w' | 'h' | 'grid' | 'fixtures' | 'entranceTiles'>): Nav {
  const { w, h, grid } = store;
  const walkable = grid.map((t) => t.kind === 'floor' || t.kind === 'entrance');
  const nav: Nav = { w, h, walkable, access: new Map(), fields: new Map(), till: null, queueSlots: [] };
  for (const f of store.fixtures) {
    const acc = new Set<number>();
    for (const t of f.tiles) for (const n of neighbours(nav, t)) if (walkable[n]) acc.add(n);
    const tiles = [...acc].sort((a, b) => a - b);
    nav.access.set(f.id, tiles);
    nav.fields.set(`f:${f.id}`, bfs(nav, tiles));
  }
  nav.fields.set('exit', bfs(nav, store.entranceTiles));

  const till = store.fixtures.find((f) => f.kind === 'till');
  if (till) {
    nav.till = till.id;
    const field = nav.fields.get(`f:${till.id}`)!;
    const doorway = new Set(store.entranceTiles);
    nav.queueSlots = [...field.keys()]
      .filter((t) => field[t]! >= 0 && !doorway.has(t))
      .sort((a, b) => field[a]! - field[b]! || a - b)
      .slice(0, MAX_QUEUE_SLOTS);
  }
  return nav;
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
