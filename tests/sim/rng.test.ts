import { describe, expect, it } from 'vitest';
import { nextU32, pickWeighted, random, seedRng } from '../../src/sim/rng';

describe('rng', () => {
  it('repeats the same stream for the same seed', () => {
    const a = seedRng(42), b = seedRng(42);
    const xs = Array.from({ length: 100 }, () => nextU32(a));
    const ys = Array.from({ length: 100 }, () => nextU32(b));
    expect(xs).toEqual(ys);
  });

  it('gives different streams for different seeds', () => {
    expect(nextU32(seedRng(1))).not.toBe(nextU32(seedRng(2)));
  });

  it('stays in [0, 1) with a mean near 0.5', () => {
    const st = seedRng(7);
    let sum = 0, min = 1, max = 0;
    for (let i = 0; i < 100_000; i++) {
      const r = random(st);
      min = Math.min(min, r);
      max = Math.max(max, r);
      sum += r;
    }
    expect(min).toBeGreaterThanOrEqual(0);
    expect(max).toBeLessThan(1);
    expect(sum / 100_000).toBeCloseTo(0.5, 2);
  });

  it('picks by weight and never picks zero-weight keys', () => {
    const st = seedRng(3);
    const counts = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 30_000; i++) counts[pickWeighted(st, ['a', 'b', 'c'] as const, { a: 1, b: 2, c: 0 })]++;
    expect(counts.c).toBe(0);
    expect(counts.b / counts.a).toBeCloseTo(2, 1);
  });
});
