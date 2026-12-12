import { WORLD, WORLD_ROWS } from './worldMask';

/** The map is drawn in a 1200 × 467 box: the land mask's columns and rows, 6.67 units each. */
export const MAP_W = 1200;
export const MAP_H = Math.round((MAP_W * WORLD.rows) / WORLD.cols);
const UNIT = MAP_W / WORLD.cols;

/** Longitude and latitude to a point in the map box (equirectangular, cropped to the mask's latitudes). */
export function project(lon: number, lat: number): { x: number; y: number } {
  return { x: ((lon - WORLD.lon0) / 360) * MAP_W, y: ((WORLD.latTop - lat) / (WORLD.latTop - WORLD.latBottom)) * MAP_H };
}

let cached: string | null = null;

/** The land as one SVG path of round dots: a zero-length segment per land cell, which a round line cap draws as a dot. */
export function landPath(): string {
  if (cached) return cached;
  const parts: string[] = [];
  WORLD_ROWS.forEach((row, r) => {
    let col = 0, land = false;
    for (const n of row.split(',').map(Number)) {
      if (land) for (let c = col; c < col + n; c++) parts.push(`M${((c + 0.5) * UNIT).toFixed(1)} ${((r + 0.5) * UNIT).toFixed(1)}h0`);
      col += n;
      land = !land;
    }
  });
  return (cached = parts.join(''));
}

/** A shallow arc from a to b, bowed upward in proportion to its length, as an SVG path. */
export function arc(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const cy = Math.max(4, my - len * 0.22);
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${mx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}
