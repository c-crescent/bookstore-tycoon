import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createStarterSim } from '../../src/sim';
import { distance, nextStep } from '../../src/sim/nav';

const sim = createStarterSim(loadContent(), 1);
const { nav, state } = sim;
const entrance = state.store.entranceTiles[0]!;

describe('navigation (M0 spec §4.3)', () => {
  it('can reach every fixture from the entrance', () => {
    for (const f of state.store.fixtures) {
      expect(nav.access.get(f.id)!.length, `fixture ${f.id} has no access tile`).toBeGreaterThan(0);
      expect(distance(nav, `f:${f.id}`, entrance), `fixture ${f.id}`).toBeGreaterThanOrEqual(0); // 0 = right by the door (the till)
    }
  });

  it('never steps onto a wall, plant or fixture, and always arrives', () => {
    const bad: string[] = [];
    for (const goal of nav.fields.keys()) {
      for (let tile = 0; tile < nav.walkable.length; tile++) {
        if (!nav.walkable[tile] || distance(nav, goal, tile) < 0) continue;
        for (let spread = 0; spread < 4; spread++) {
          let t = tile, steps = 0;
          for (let n = nextStep(nav, goal, t, spread); n !== -1; n = nextStep(nav, goal, t, spread)) {
            if (!nav.walkable[n] || distance(nav, goal, n) !== distance(nav, goal, t) - 1) bad.push(`${goal}: ${t} to ${n}`);
            t = n;
            steps++;
          }
          if (distance(nav, goal, t) !== 0 || steps !== distance(nav, goal, tile)) bad.push(`${goal}: from ${tile} stopped at ${t}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
