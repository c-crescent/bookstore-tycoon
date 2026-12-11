import { describe, expect, it } from 'vitest';
import { discountedUnitCost, foundChance, priceFactor, shelfPrice } from '../../src/sim/formulas';

const b = { priceFalloff: 0.25, discountSlope: 0.5, discountCap: 1.15, foundChance: 0.9 };

describe('priceFactor (GDD §4.4)', () => {
  it('is 1 at RRP and within the tolerance', () => {
    expect(priceFactor(0, 0.05, b)).toBe(1);
    expect(priceFactor(0.05, 0.05, b)).toBe(1);
  });
  it('gives a capped bonus below RRP', () => {
    expect(priceFactor(-0.1, 0.05, b)).toBeCloseTo(1.05);
    expect(priceFactor(-0.3, 0.05, b)).toBeCloseTo(1.15);
    expect(priceFactor(-0.5, 0.05, b)).toBeCloseTo(1.15);
  });
  it('falls off quadratically above the tolerance and reaches 0 after the falloff width', () => {
    // Students (+5%) at +17.5%: halfway through the falloff → (1 − 0.5)² = 0.25
    expect(priceFactor(0.175, 0.05, b)).toBeCloseTo(0.25);
    expect(priceFactor(0.3, 0.05, b)).toBe(0);
    expect(priceFactor(0.5, 0.05, b)).toBe(0);
  });
  it('matches the balance model\'s Sensitivity sheet at +10% for Commuters (+20%) and Students (+5%)', () => {
    expect(priceFactor(0.1, 0.2, b)).toBe(1);
    expect(priceFactor(0.1, 0.05, b)).toBeCloseTo(0.64);
  });
});

describe('foundChance', () => {
  it('is full at 30%+ fill and falls to 0 when empty', () => {
    expect(foundChance(60, 60, b)).toBeCloseTo(0.9);
    expect(foundChance(18, 60, b)).toBeCloseTo(0.9);
    expect(foundChance(9, 60, b)).toBeCloseTo(0.45);
    expect(foundChance(0, 60, b)).toBe(0);
  });
});

describe('money helpers', () => {
  it('rounds prices to whole cents', () => {
    expect(shelfPrice(1499, 0.1)).toBe(1649);
  });
  it('applies the best discount tier reached', () => {
    const tiers = [{ fromUnits: 0, discount: 0 }, { fromUnits: 50, discount: 0.08 }, { fromUnits: 200, discount: 0.15 }];
    expect(discountedUnitCost(899, 10, tiers)).toBe(899);
    expect(discountedUnitCost(899, 50, tiers)).toBe(827);
    expect(discountedUnitCost(899, 200, tiers)).toBe(764);
  });
});

import { hypeOn } from '../../src/sim/formulas';

describe('hypeOn', () => {
  const h = { startDay: 15, peakDay: 18, peak: 1, decayPerDay: 0.06, tail: 0.2 };
  it('is 0 before launch, rises to the peak, then decays to the tail', () => {
    expect(hypeOn(h, 14)).toBe(0);
    expect(hypeOn(h, 15)).toBeCloseTo(0.25);
    expect(hypeOn(h, 18)).toBe(1);
    expect(hypeOn(h, 19)).toBeCloseTo(0.94);
    expect(hypeOn(h, 60)).toBe(0.2);
  });
});
