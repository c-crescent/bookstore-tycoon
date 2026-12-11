import type { Content } from '../content/schemas';
import type { Fixture, SimState, Tile } from './state';

/**
 * Turns the text layout into tiles and fixtures. Each horizontal run of the same
 * fixture character becomes one fixture (e.g. "FFF" is one Fiction shelf).
 */
export function parseLayout(content: Content, nextId: () => number): Pick<SimState['store'], 'w' | 'h' | 'grid' | 'fixtures' | 'entranceTiles'> {
  const { rows, legend, feature } = content.store;
  const h = rows.length;
  const w = rows[0]!.length;
  const grid: Tile[] = [];
  const fixtures: Fixture[] = [];
  const entranceTiles: number[] = [];
  const capacityOf = (cat: string) => content.categories.find((c) => c.id === cat)?.shelfCapacity ?? 0;

  for (let y = 0; y < h; y++) {
    const row = rows[y]!;
    let x = 0;
    while (x < w) {
      const ch = row[x]!;
      const [kind, arg] = legend[ch]!.split(':') as [string, string | undefined];
      let end = x + 1;
      const isFixture = kind === 'shelf' || kind === 'feature' || kind === 'till';
      if (isFixture) while (end < w && row[end] === ch) end++;
      const tiles = Array.from({ length: end - x }, (_, i) => y * w + x + i);

      if (isFixture) {
        const id = nextId();
        if (kind === 'shelf') fixtures.push({ id, kind: 'shelf', tiles, category: arg!, units: 0, capacity: capacityOf(arg!) });
        else if (kind === 'feature') fixtures.push({ id, kind: 'feature', tiles, hitId: null, units: 0, capacity: feature.capacity, visibility: feature.visibility });
        else fixtures.push({ id, kind: 'till', tiles, staffId: null });
        for (let i = 0; i < tiles.length; i++) grid.push({ kind: 'fixture', fixtureId: id });
      } else {
        const k = kind === 'wall' || kind === 'entrance' || kind === 'plant' ? kind : 'floor';
        grid.push({ kind: k, fixtureId: null });
        if (k === 'entrance') entranceTiles.push(y * w + x);
      }
      x = end;
    }
  }
  return { w, h, grid, fixtures, entranceTiles };
}
