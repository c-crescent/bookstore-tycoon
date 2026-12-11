import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createSim, step } from '../../src/sim';
import { TICKS_PER_HOUR, TICKS_PER_MINUTE, ticksPerDay } from '../../src/sim/time';

const content = loadContent();

describe('customers (M0 week 2)', () => {
  it('walk only on walkable tiles and stay inside the shop', () => {
    const sim = createSim(content, 4);
    const { w, h } = sim.state.store;
    for (let i = 0; i < ticksPerDay(content.balance) - 1; i += 5) {
      step(sim, 5);
      for (const cu of sim.state.customers) {
        expect(sim.nav.walkable[cu.tile], `customer ${cu.id} on tile ${cu.tile}`).toBe(true);
        expect(cu.x).toBeGreaterThan(0);
        expect(cu.y).toBeGreaterThan(0);
        expect(cu.x).toBeLessThan(w);
        expect(cu.y).toBeLessThan(h);
      }
    }
  });

  it('go to a shelf of the category they want, browse, and leave', () => {
    const sim = createSim(content, 2);
    const seen = new Map<number, Set<string>>();
    for (let i = 0; i < 3 * TICKS_PER_HOUR; i++) {
      step(sim, 1);
      for (const cu of sim.state.customers) {
        if (!seen.has(cu.id)) seen.set(cu.id, new Set());
        seen.get(cu.id)!.add(cu.phase);
        if (cu.phase === 'browse' && cu.want.kind === 'category') {
          const f = sim.state.store.fixtures.find((x) => x.id === cu.targetFixture);
          expect(f?.kind === 'shelf' && f.category).toBe(cu.want.category);
          expect(sim.nav.access.get(f!.id)).toContain(cu.tile);
        }
      }
    }
    const finished = [...seen.values()].filter((p) => p.has('leave'));
    expect(finished.length).toBeGreaterThan(5);
    for (const phases of finished) expect(phases.has('browse')).toBe(true);
  });

  it('account for every visitor by closing time, with a plausible visit length', () => {
    const sim = createSim(content, 3);
    step(sim, ticksPerDay(content.balance));
    const day = sim.state.history[0]!;
    expect(day.departed).toBe(day.visitors);
    expect(sim.state.customers).toHaveLength(0);
    const avgMin = day.visitTicks / day.departed / TICKS_PER_MINUTE;
    expect(avgMin).toBeGreaterThan(10);
    expect(avgMin).toBeLessThan(60);
    expect(day.peakInStore).toBeGreaterThan(1);
  });
});
