import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/content/load';
import { createStarterSim, enqueue, hashState, step, type Sim } from '../src/sim';
import { ticksPerDay } from '../src/sim/time';

const content = loadContent();

function run(seed: number, days: number): Sim {
  const sim = createStarterSim(content, seed);
  // A small scripted command log, so commands are part of what is checked.
  enqueue(sim, { t: 'setMarkup', category: 'fiction', markup: 0.1 });
  enqueue(sim, { t: 'placeOrder', category: 'kids', units: 50, distributorId: 'harbour-books' });
  for (let d = 0; d < days; d++) {
    step(sim, ticksPerDay(content.balance));
    enqueue(sim, { t: 'continueDay' });
  }
  return sim;
}

describe('determinism (M0 spec §10)', () => {
  it('gives the same state for the same seed and commands', () => {
    expect(hashState(run(1, 7).state)).toBe(hashState(run(1, 7).state));
  });

  it('gives a different state for a different seed', () => {
    expect(hashState(run(1, 7).state)).not.toBe(hashState(run(2, 7).state));
  });

  it('lands near the balance model\'s visitor count over 28 days', () => {
    // Model (balance/scenario1-balance.xlsx, Summary): ~2,627 visitors in 28 days at footfall 9/h.
    const sims = [1, 2, 3, 4, 5].map((s) => run(s, 28));
    const mean = sims.reduce((a, s) => a + s.state.history.reduce((x, d) => x + d.visitors, 0), 0) / sims.length;
    expect(mean).toBeGreaterThan(2627 * 0.9);
    expect(mean).toBeLessThan(2627 * 1.1);
  });

  it('runs a week headless in well under 2 s', () => {
    const t0 = performance.now();
    run(9, 7);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});
