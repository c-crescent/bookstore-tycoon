import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';

describe('content', () => {
  const c = loadContent();

  it('loads and validates', () => {
    expect(c.categories.map((x) => x.id)).toEqual(['fiction', 'nonfiction', 'kids', 'comics']);
    expect(c.hash).toMatch(/^[0-9a-f]{8}$/);
  });

  it('has category weights that sum to 1 for every segment', () => {
    for (const seg of c.segments) {
      const sum = c.categories.reduce((a, cat) => a + cat.segmentWeights[seg.id], 0);
      expect(sum, seg.id).toBeCloseTo(1, 6);
    }
  });

  it('matches the balance model: hour curve mean 0.85 and want shares summing to 1', () => {
    const mean = c.balance.hourCurve.reduce((a, b) => a + b, 0) / c.balance.hourCurve.length;
    expect(mean).toBeCloseTo(0.85, 6);
    const w = c.balance.wantShares;
    expect(w.category + w.hit + w.browse).toBeCloseTo(1, 6);
  });
});
