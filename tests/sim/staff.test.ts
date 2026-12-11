import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createSim, enqueue, step } from '../../src/sim';
import { staffAI } from '../../src/sim/systems/staffAI';
import { ticksPerDay } from '../../src/sim/time';

const content = loadContent();
const perDay = ticksPerDay(content.balance);
const shelves = (sim: ReturnType<typeof createSim>) => sim.state.store.fixtures.filter((f) => f.kind === 'shelf');

describe('staff restocking (M0 week 4)', () => {
  it('starts with the owner alone, and hire adds one assistant (only one)', () => {
    const sim = createSim(content, 1);
    expect(sim.state.staff).toHaveLength(1);
    enqueue(sim, { t: 'hire' });
    enqueue(sim, { t: 'hire' });
    step(sim, 0);
    expect(sim.state.staff).toHaveLength(2);
    expect(sim.state.staff[1]!.isOwner).toBe(false);
  });

  it('a stocker walks to a low shelf and refills it from the backroom', () => {
    const sim = createSim(content, 2);
    enqueue(sim, { t: 'hire' });
    step(sim, 0);
    const shelf = shelves(sim)[0]!;
    if (shelf.kind !== 'shelf') throw new Error();
    shelf.units = 5;
    const before = sim.state.store.pools[shelf.category]!.units;
    sim.state.staff[0]!.role = 'stock';
    sim.state.staff[0]!.task = { fixtureId: -1, phase: 'fill', progress: 0 }; // busy elsewhere
    step(sim, 1);
    expect(sim.state.staff[1]!.task?.fixtureId).toBe(shelf.id);
    sim.state.staff[0]!.task = null;
    step(sim, 1500);
    expect(shelf.units).toBeGreaterThan(5);
    expect(sim.state.store.pools[shelf.category]!.units).toBeLessThan(before); // customers also buy, so compare the pool only
  });

  it('does not create or lose books', () => {
    const sim = createSim(content, 3);
    enqueue(sim, { t: 'hire' });
    const total = () => sim.state.store.fixtures.reduce((a, f) => a + (f.kind === 'till' ? 0 : f.units), 0) + Object.values(sim.state.store.pools).reduce((a, p) => a + p.units, 0) + sim.state.customers.reduce((a, c) => a + c.basket.length, 0);
    for (const f of shelves(sim)) if (f.kind === 'shelf') { sim.state.store.pools[f.category]!.units += f.units - 10; f.units = 10; }
    const start = total();
    step(sim, 1500);
    expect(total()).toBe(start - sim.state.dayStats.unitsSold);
  });

  it('the owner on the till role only restocks while nobody queues', () => {
    const sim = createSim(content, 4);
    const shelf = shelves(sim)[0]!;
    if (shelf.kind !== 'shelf') throw new Error();
    shelf.units = 0;
    const ctx = { content, nav: sim.nav };
    sim.state.store.tillQueue.push(-1); // somebody is waiting
    staffAI(sim.state, ctx);
    expect(sim.state.staff[0]!.task).toBeNull();
    sim.state.store.tillQueue.length = 0;
    staffAI(sim.state, ctx);
    expect(sim.state.staff[0]!.task?.fixtureId).toBe(shelf.id);
  });

  it('is deterministic with a hire', () => {
    const run = () => { const sim = createSim(content, 5); enqueue(sim, { t: 'hire' }); step(sim, perDay); return sim.state.cash; };
    expect(run()).toBe(run());
  });
});
