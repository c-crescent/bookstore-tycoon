import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createStarterSim, step } from '../../src/sim';
import { moveReputation, reputationFootfall } from '../../src/sim/formulas';
import { recordLost } from '../../src/sim/systems/customerAI';
import { pay } from '../../src/sim/systems/tills';
import type { Customer } from '../../src/sim/state';
import { ticksPerDay } from '../../src/sim/time';

const content = loadContent();
const b = content.balance;
const { start, gainPerSale, lossPerMissed, footfallAtZero, footfallAtFull } = b.reputation;

const book = { genre: 'crime', stock: '', hitId: null, price: 1000, cost: 500, fixtureId: 0 } as const;

describe('reputation', () => {
  it('rises with each book sold', () => {
    const { state } = createStarterSim(content, 1);
    pay(state, b, { basket: [book, book] } as unknown as Customer);
    expect(state.reputation).toBeCloseTo(start + 2 * gainPerSale);
  });

  it('falls with each missed sale', () => {
    const { state } = createStarterSim(content, 1);
    recordLost(state, b, {} as Customer, 'out_of_stock', 'crime');
    expect(state.reputation).toBeCloseTo(start - lossPerMissed);
  });

  it('stays within 0 and 100', () => {
    expect(moveReputation(0.05, -1)).toBe(0);
    expect(moveReputation(99.95, 1)).toBe(100);
  });

  it('brings more foot traffic the higher it is', () => {
    expect(reputationFootfall(0, b)).toBeCloseTo(footfallAtZero);
    expect(reputationFootfall(100, b)).toBeCloseTo(footfallAtFull);
    expect(reputationFootfall(80, b)).toBeGreaterThan(reputationFootfall(20, b));
  });

  it('draws more visitors in a day with a high score than a low one', () => {
    const visitors = (score: number) => {
      const sim = createStarterSim(content, 3);
      sim.state.reputation = score;
      step(sim, 0);
      sim.state.awaitingContinue = false;
      step(sim, ticksPerDay(b));
      return sim.state.history[0]!.visitors;
    };
    expect(visitors(100)).toBeGreaterThan(visitors(0));
  });
});
