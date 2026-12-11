import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';

describe('content', () => {
  const c = loadContent();

  it('loads and validates', () => {
    expect(c.categories.map((x) => x.id)).toEqual(['fiction', 'nonfiction', 'kids', 'comics']);
    expect(c.hash).toMatch(/^[0-9a-f]{64}$/);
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

import { sha256 } from '../../src/content/sha256';

describe('sha256', () => {
  it('matches the standard test vectors, including multi-byte text and two blocks', () => {
    expect(sha256('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
    expect(sha256('x'.repeat(200))).toBe('aa20c23e3201834050679e1d88941b9a6fed0557c9a705cb2c315e2e63fd486d');
    expect(sha256('é')).toBe('4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c');
  });
});
