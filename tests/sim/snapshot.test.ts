import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createStarterSim, enqueue, step } from '../../src/sim';
import { renderFrame } from '../../src/sim/snapshot';
import { hashState } from '../../src/sim';

const content = loadContent();

describe('render frame tooltips', () => {
  it('describes fixtures and customers, and does not change the state', () => {
    const sim = createStarterSim(content, 1);
    step(sim, 1500);
    const before = hashState(sim.state);
    const frame = renderFrame(sim.state, content);
    expect(hashState(sim.state)).toBe(before);
    expect(frame.fixtures.some((f) => /shelf · \d+\/\d+/.test(f.tip))).toBe(true);
    expect(frame.fixtures.some((f) => f.tip.startsWith('Till'))).toBe(true);
    expect(frame.customers.length).toBeGreaterThan(0);
    for (const cu of frame.customers) expect(cu.tip).toMatch(/mood \d\.\d\d$/);
  });
});

describe('impulse buys', () => {
  it('happen over ten days, are counted in the units sold, and are deterministic', () => {
    const run = () => {
      const sim = createStarterSim(content, 3);
      for (let d = 0; d < 10; d++) { step(sim, 7200); enqueue(sim, { t: 'continueDay' }); }
      step(sim, 0);
      return sim;
    };
    const a = run();
    const days = a.state.history;
    const impulse = days.reduce((n, d) => n + d.impulseUnits, 0);
    expect(impulse).toBeGreaterThan(0);
    expect(days).toHaveLength(10);
    for (const d of days) expect(d.impulseUnits).toBeLessThanOrEqual(d.unitsSold + 20);
    expect(hashState(run().state)).toBe(hashState(a.state));
  });
});
