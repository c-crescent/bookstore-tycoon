import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createSim, step } from '../../src/sim';
import { renderFrame } from '../../src/sim/snapshot';
import { hashState } from '../../src/sim';

const content = loadContent();

describe('render frame tooltips', () => {
  it('describes fixtures and customers, and does not change the state', () => {
    const sim = createSim(content, 1);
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
