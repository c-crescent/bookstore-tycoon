import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/content/load';
import { createStarterSim, enqueue, hashState, step, type Command, type Sim } from '../src/sim';
import { ticksPerDay } from '../src/sim/time';

const content = loadContent();

function run(seed: number, days: number, extra: Command[] = [], eachDay?: (sim: Sim, day: number) => void): Sim {
  const sim = createStarterSim(content, seed);
  // A small scripted command log, so commands are part of what is checked.
  enqueue(sim, { t: 'setMarkup', genre: 'crime', markup: 0.1 });
  enqueue(sim, { t: 'placeOrder', genre: 'childrens', units: 50, distributorId: 'harbour-books' });
  for (const cmd of extra) enqueue(sim, cmd);
  for (let d = 0; d < days; d++) {
    eachDay?.(sim, d);
    step(sim, ticksPerDay(content.balance));
    enqueue(sim, { t: 'continueDay' });
  }
  return sim;
}

describe('determinism (M0 spec §10)', () => {
  it('gives the same state for the same seed and commands', () => {
    // Hiring, expanding and building are in the log too. They change footfall, so only this check uses them.
    const extra: Command[] = [
      { t: 'debug', op: 'addXp', value: 100_000 }, { t: 'hire' }, { t: 'debug', op: 'addCash', value: 5_000_000 }, { t: 'expand', id: 'east-bay' }, { t: 'place', type: 'plant', x: 18, y: 10 },
    ];
    expect(hashState(run(1, 7, extra).state)).toBe(hashState(run(1, 7, extra).state));
  });

  it('gives a different state for a different seed', () => {
    expect(hashState(run(1, 1).state)).not.toBe(hashState(run(2, 1).state));
  });

  it('lands near the balance model\'s visitor count over 28 days', () => {
    // Model (balance/scenario1-balance.xlsx, Summary): ~2,627 visitors in 28 days at footfall 9/h.
    // The model has reputation multiplying footfall by 0.80, +0.015 a day, up to 1.2. In the game it follows
    // sales, so hold it on the model's ramp here: this checks arrivals, not how well the shop is run.
    const { footfallAtZero: lo, footfallAtFull: hi } = content.balance.reputation;
    const onRamp = (sim: Sim, d: number) => { sim.state.reputation = ((Math.min(1.2, 0.8 + 0.015 * d) - lo) / (hi - lo)) * 100; };
    const sims = [1, 2].map((s) => run(s, 28, [], onRamp));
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
