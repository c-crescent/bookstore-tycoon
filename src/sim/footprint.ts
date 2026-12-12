import type { Content, FurnitureItem } from '../content/schemas';

export const furnitureDef = (c: Pick<Content, 'furniture'>, type: string): FurnitureItem | undefined => c.furniture.items.find((x) => x.id === type);

/** The tiles a piece covers with its top-left corner at (x, y), or null if it leaves the warehouse. */
export function footprint(def: Pick<FurnitureItem, 'w' | 'h'>, rot: 0 | 1, x: number, y: number, w: number, h: number): number[] | null {
  const fw = rot === 1 ? def.h : def.w, fh = rot === 1 ? def.w : def.h;
  // Whole tiles only: a fractional or NaN position would index outside the grid.
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + fw > w || y + fh > h) return null;
  const tiles: number[] = [];
  for (let dy = 0; dy < fh; dy++) for (let dx = 0; dx < fw; dx++) tiles.push((y + dy) * w + x + dx);
  return tiles;
}
