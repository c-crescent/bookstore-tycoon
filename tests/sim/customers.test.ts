import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createStarterSim, enqueue, flushCommands, step } from '../../src/sim';
import { TICKS_PER_HOUR, TICKS_PER_MINUTE, ticksPerDay } from '../../src/sim/time';

const content = loadContent();

describe('customers (M0 week 2)', () => {
  it('walk only on walkable tiles and stay inside the shop', () => {
    const sim = createStarterSim(content, 4);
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
    const sim = createStarterSim(content, 2);
    const seen = new Map<number, Set<string>>();
    for (let i = 0; i < 4 * TICKS_PER_HOUR; i++) {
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
    const sim = createStarterSim(content, 3);
    step(sim, ticksPerDay(content.balance));
    const day = sim.state.history[0]!;
    expect(day.departed).toBe(day.visitors);
    expect(sim.state.customers).toHaveLength(0);
    const avgMin = day.visitTicks / day.departed / TICKS_PER_MINUTE;
    expect(avgMin).toBeGreaterThan(10);
    expect(avgMin).toBeLessThan(110); // includes the walk along the street from its end to the door and back out
    expect(day.peakInStore).toBeGreaterThan(1);
  });
});

describe('the street', () => {
  it('customers appear on the street, walk in through the door, and leave back to it', () => {
    const sim = createStarterSim(content, 6);
    const { grid, w } = sim.state.store;
    const kind = (t: number) => grid[t]!.kind;
    const seen = new Map<number, { first: number; sawDoor: boolean; sawShop: boolean }>();
    for (let i = 0; i < ticksPerDay(content.balance) - 1; i += 2) {
      step(sim, 2);
      for (const cu of sim.state.customers) {
        const r = seen.get(cu.id) ?? { first: cu.tile, sawDoor: false, sawShop: false };
        if (kind(cu.tile) === 'entrance') r.sawDoor = true;
        if (kind(cu.tile) === 'floor') r.sawShop = true;
        seen.set(cu.id, r);
      }
    }
    expect(seen.size).toBeGreaterThan(30);
    for (const [id, r] of seen) {
      expect(kind(r.first), `customer ${id} started on the street`).toBe('street');
      expect(sim.state.store.streetTiles, `customer ${id} started at a spawn point`).toContain(r.first);
    }
    // Customers come from the left end, the right end and the bottom by the door.
    const sources = new Set([...seen.values()].map((r) => (r.first % w === 0 ? 'left' : r.first % w === w - 1 ? 'right' : 'bottom')));
    expect(sources).toEqual(new Set(['left', 'right', 'bottom']));
    expect([...seen.values()].filter((r) => r.sawDoor && r.sawShop).length).toBeGreaterThan(20);
    expect(sim.state.history[0]!.departed).toBe(sim.state.history[0]!.visitors);
  });

  it('is not somewhere furniture can go', () => {
    const sim = createStarterSim(content, 1);
    const { w, h } = sim.state.store;
    enqueue(sim, { t: 'place', type: 'plant', x: 3, y: h - 2 });
    expect(flushCommands(sim)).toEqual(['That is the street']);
    void w;
  });
});
