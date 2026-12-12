import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createSim, createStarterSim, enqueue, flushCommands, hashState, step } from '../../src/sim';
import { distance } from '../../src/sim/nav';

const content = loadContent();
const bays = content.store.expansions;

function richSim(seed = 1) {
  const sim = createSim(content, seed);
  enqueue(sim, { t: 'debug', op: 'addCash', value: 5_000_000 });
  flushCommands(sim);
  return sim;
}

describe('warehouse and expansions', () => {
  it('starts with only the small shop open and the rest of the warehouse locked', () => {
    const { state } = createSim(content, 1);
    const open = state.store.grid.filter((t) => t.kind !== 'locked' && t.kind !== 'wall').length;
    expect(state.store.grid.some((t) => t.kind === 'locked')).toBe(true);
    expect(open).toBeLessThan(state.store.grid.length / 3);
    expect(state.store.expansions).toEqual([]);
  });

  it('only overwrites locked tiles and walls, so no fixture, plant or door is lost', () => {
    const sim = richSim();
    for (const e of bays) {
      const before = sim.state.store.grid.map((t) => ({ ...t }));
      const ids = sim.state.store.fixtures.map((f) => f.id);
      enqueue(sim, { t: 'expand', id: e.id }); // bays are listed in an order that satisfies `requires`
      expect(flushCommands(sim), e.id).toEqual([]);
      expect(sim.state.store.expansions).toContain(e.id);
      sim.state.store.grid.forEach((t, i) => {
        if (t.kind !== before[i]!.kind || t.fixtureId !== before[i]!.fixtureId) expect(['wall', 'locked'], `${e.id} tile ${i}`).toContain(before[i]!.kind);
      });
      for (const id of ids) expect(sim.state.store.fixtures.some((f) => f.id === id)).toBe(true);
    }
  });

  it('refuses without cash, twice, or before the required bays', () => {
    const sim = createSim(content, 1);
    sim.state.cash = 0;
    enqueue(sim, { t: 'expand', id: 'east-bay' });
    expect(flushCommands(sim)).toEqual(['Not enough cash']);
    sim.state.cash = 10_000_000;
    enqueue(sim, { t: 'expand', id: 'north-west-bay' });
    expect(flushCommands(sim)[0]).toMatch(/first/);
    enqueue(sim, { t: 'expand', id: 'east-bay' });
    enqueue(sim, { t: 'expand', id: 'east-bay' });
    expect(flushCommands(sim)).toEqual(['Already open']);
    enqueue(sim, { t: 'expand', id: 'nope' });
    expect(flushCommands(sim)).toEqual(['Unknown expansion']);
  });

  it('charges the cost, opens walkable floor, and keeps every fixture reachable', () => {
    const sim = richSim();
    const walkBefore = sim.nav.walkable.filter(Boolean).length;
    const cash = sim.state.cash;
    for (const e of bays) enqueue(sim, { t: 'expand', id: e.id });
    expect(flushCommands(sim)).toEqual([]);
    expect(sim.state.cash).toBe(cash - bays.reduce((a, e) => a + e.cost, 0));
    expect(sim.nav.walkable.filter(Boolean).length).toBeGreaterThan(walkBefore * 2);
    expect(sim.state.store.grid.some((t) => t.kind === 'locked')).toBe(false);
    const entrance = sim.state.store.entranceTiles[0]!;
    for (const f of sim.state.store.fixtures) expect(distance(sim.nav, `f:${f.id}`, entrance), `fixture ${f.id}`).toBeGreaterThanOrEqual(0);
    // Every new fixture has a unique id.
    const ids = sim.state.store.fixtures.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('adds footfall and rent, and stays deterministic over a week', () => {
    const run = () => {
      const sim = createStarterSim(content, 4);
      enqueue(sim, { t: 'debug', op: 'addCash', value: 5_000_000 });
      for (const e of bays) enqueue(sim, { t: 'expand', id: e.id });
      for (let d = 0; d < 7; d++) { step(sim, 7200); enqueue(sim, { t: 'continueDay' }); }
      step(sim, 0);
      return sim;
    };
    const a = run();
    expect(hashState(run().state)).toBe(hashState(a.state));
    const plain = createStarterSim(content, 4);
    for (let d = 0; d < 7; d++) { step(plain, 7200); enqueue(plain, { t: 'continueDay' }); }
    step(plain, 0);
    const visitors = (s: typeof a) => s.state.history.reduce((n, h) => n + h.visitors, 0);
    expect(visitors(a)).toBeGreaterThan(visitors(plain));
    expect(a.state.history[6]!.rent).toBeGreaterThan(plain.state.history[6]!.rent);
  });
});
