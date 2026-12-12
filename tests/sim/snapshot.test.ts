import { describe, expect, it } from 'vitest';
import { content } from '../helpers';
import { createStarterSim, hashState, step } from '../../src/sim';
import { renderFrame } from '../../src/sim/snapshot';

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
