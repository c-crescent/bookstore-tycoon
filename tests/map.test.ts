import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/content/load';
import { MAP_H, MAP_W, arc, landPath, project } from '../src/ui/worldMap';

const camp = loadContent().campaign;

/** Where each pin and label box sit on a map `width` px wide (pins are 30px; labels about 7px a letter, 14px tall). */
function layout(width: number) {
  const k = width / MAP_W;
  return camp.map((sc) => {
    const at = project(sc.lon, sc.lat);
    const x = (at.x + sc.pin.dx) * k, y = (at.y + sc.pin.dy) * k;
    const w = sc.city.length * 7, h = 14, r = 15, gap = 6;
    const box = {
      e: { x: x + r + gap, y: y - h / 2 }, w: { x: x - r - gap - w, y: y - h / 2 },
      n: { x: x - w / 2, y: y - r - 4 - h }, s: { x: x - w / 2, y: y + r + 4 },
    }[sc.labelSide];
    return { id: sc.id, pin: { x, y, r }, label: { ...box, w, h } };
  });
}

const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('world map', () => {
  for (const width of [900, 1200, 1600]) {
    it(`keeps pins and labels clear of each other at ${width}px wide`, () => {
      const l = layout(width);
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const a = l[i]!, b = l[j]!;
        expect(Math.hypot(a.pin.x - b.pin.x, a.pin.y - b.pin.y), `${a.id} and ${b.id} pins`).toBeGreaterThanOrEqual(a.pin.r + b.pin.r + 4);
        expect(overlap(a.label, b.label), `${a.id} and ${b.id} labels`).toBe(false);
        const pinBox = (p: typeof a) => ({ x: p.pin.x - p.pin.r, y: p.pin.y - p.pin.r, w: p.pin.r * 2, h: p.pin.r * 2 });
        expect(overlap(a.label, pinBox(b)), `${a.id} label on ${b.id} pin`).toBe(false);
        expect(overlap(b.label, pinBox(a)), `${b.id} label on ${a.id} pin`).toBe(false);
      }
    });
  }

  it('keeps every pin and label inside the map', () => {
    const l = layout(1200);
    for (const c of l) {
      expect(c.pin.x - 15, c.id).toBeGreaterThanOrEqual(0);
      expect(c.pin.x + 15, c.id).toBeLessThanOrEqual(MAP_W);
      expect(c.pin.y - 15, c.id).toBeGreaterThanOrEqual(0);
      expect(c.pin.y + 15, c.id).toBeLessThanOrEqual(MAP_H);
      expect(c.label.x, c.id).toBeGreaterThanOrEqual(0);
      expect(c.label.x + c.label.w, c.id).toBeLessThanOrEqual(MAP_W);
    }
  });

  it('draws land and arcs', () => {
    expect(landPath().length).toBeGreaterThan(5000);
    expect(arc({ x: 0, y: 100 }, { x: 100, y: 100 })).toMatch(/^M0\.0 100\.0Q50\.0 /);
    // London sits on the right side of the prime meridian line, north of Sydney.
    expect(project(-0.13, 51.5).x).toBeCloseTo(MAP_W / 2, -1);
    expect(project(-0.13, 51.5).y).toBeLessThan(project(151.2, -33.9).y);
  });
});
