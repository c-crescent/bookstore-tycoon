import type { Content, FurnitureItem } from '../content/schemas';
import type { Rot, Tile } from './state';

export const furnitureDef = (c: Pick<Content, 'furniture'>, type: string): FurnitureItem | undefined => c.furniture.items.find((x) => x.id === type);

/** The tiles a piece covers with its top-left corner at (x, y), or null if it leaves the warehouse. */
export function footprint(def: Pick<FurnitureItem, 'w' | 'h'>, rot: Rot, x: number, y: number, w: number, h: number): number[] | null {
  const turned = rot % 2 === 1;
  const fw = turned ? def.h : def.w, fh = turned ? def.w : def.h;
  // Whole tiles only: a fractional or NaN position would index outside the grid.
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + fw > w || y + fh > h) return null;
  const tiles: number[] = [];
  for (let dy = 0; dy < fh; dy++) for (let dx = 0; dx < fw; dx++) tiles.push((y + dy) * w + x + dx);
  return tiles;
}

/**
 * The two floor tiles to work a till from. `rot` says which side of the till they are on:
 * 0 above, 1 right, 2 below, 3 left. If that side is not all open floor, the opposite side
 * is used, then the others; with no whole side open, the first two open tiles beside it.
 */
export function workSpots(size: { w: number; h: number }, grid: readonly Tile[], tiles: number[], rot: Rot): number[] {
  const { w, h } = size;
  const xs = tiles.map((t) => t % w), ys = tiles.map((t) => Math.floor(t / w));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && grid[y * w + x]!.kind === 'floor';
  const row = (y: number) => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y] as const);
  const col = (x: number) => Array.from({ length: y1 - y0 + 1 }, (_, i) => [x, y0 + i] as const);
  const sides = [row(y0 - 1), col(x1 + 1), row(y1 + 1), col(x0 - 1)];
  const order = [0, 2, 1, 3].map((i) => sides[(rot + i) % 4]!);
  const side = order.find((s) => s.length === 2 && s.every(([x, y]) => open(x, y)));
  const pick = side ?? order.flat().filter(([x, y]) => open(x, y)).slice(0, 2);
  return pick.map(([x, y]) => y * w + x);
}
