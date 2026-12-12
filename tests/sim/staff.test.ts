import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { applyCommand } from '../../src/sim/commands';
import { createSim, createStarterSim, enqueue, step } from '../../src/sim';
import type { SimState } from '../../src/sim/state';
import { ticksPerDay } from '../../src/sim/time';

const content = loadContent();
const perDay = ticksPerDay(content.balance);
const shelves = (sim: ReturnType<typeof createStarterSim>) => sim.state.store.fixtures.filter((f) => f.kind === 'shelf');

describe('staff restocking (M0 week 4)', () => {
  it('starts with the owner alone, and hire adds one assistant (only one)', () => {
    const sim = createStarterSim(content, 1);
    expect(sim.state.staff).toHaveLength(1);
    enqueue(sim, { t: 'hire' });
    enqueue(sim, { t: 'hire' });
    step(sim, 0);
    expect(sim.state.staff).toHaveLength(2);
    expect(sim.state.staff[1]!.isOwner).toBe(false);
  });

  it('a stocker walks to a low shelf and refills it from the backroom', () => {
    const sim = createStarterSim(content, 2);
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
    const sim = createStarterSim(content, 3);
    enqueue(sim, { t: 'hire' });
    const total = () => sim.state.store.fixtures.reduce((a, f) => a + (f.kind === 'till' ? 0 : f.units), 0) + Object.values(sim.state.store.pools).reduce((a, p) => a + p.units, 0) + sim.state.customers.reduce((a, c) => a + c.basket.length, 0);
    for (const f of shelves(sim)) if (f.kind === 'shelf') { sim.state.store.pools[f.category]!.units += f.units - 10; f.units = 10; }
    const start = total();
    step(sim, 1500);
    expect(total()).toBe(start - sim.state.dayStats.unitsSold);
  });

  it('the owner goes to a till spot and staffs the till; switched to restock, they fill shelves', () => {
    const sim = createStarterSim(content, 4);
    const owner = sim.state.staff[0]!;
    const till = sim.state.store.fixtures.find((f) => f.kind === 'till')!;
    const spots = sim.nav.tillSpots.get(till.id)!;
    expect(spots).toHaveLength(2);
    expect(sim.nav.queueSlots.some((t) => spots.includes(t))).toBe(false);
    const shelf = shelves(sim)[0]!;
    if (shelf.kind !== 'shelf') throw new Error();
    shelf.units = 0;
    step(sim, 300);
    // On till duty: standing on a spot, not restocking.
    expect(spots).toContain(owner.tile);
    expect(owner.duty).toBe(true);
    expect(owner.task).toBeNull();
    expect(shelf.units).toBe(0);
    // Switch to restocking: off duty, and the shelves get filled.
    enqueue(sim, { t: 'assignStaff', staffId: owner.id, role: 'stock' });
    step(sim, 600);
    expect(owner.duty).toBe(false);
    expect(shelf.units).toBeGreaterThan(0);
    // And back on the till: they return to a spot.
    enqueue(sim, { t: 'assignStaff', staffId: owner.id, role: 'till' });
    step(sim, 900);
    expect(spots).toContain(owner.tile);
    expect(owner.duty).toBe(true);
  });

  it('an assistant on the till role takes the spot the owner is not using', () => {
    const sim = createStarterSim(content, 4);
    enqueue(sim, { t: 'hire' });
    step(sim, 0);
    const [owner, helper] = sim.state.staff as [SimState['staff'][number], SimState['staff'][number]];
    const till = sim.state.store.fixtures.find((f) => f.kind === 'till')!;
    const [a, b] = sim.nav.tillSpots.get(till.id)!;
    enqueue(sim, { t: 'assignStaff', staffId: helper.id, role: 'till' });
    step(sim, 600);
    expect(new Set([owner.tile, helper.tile])).toEqual(new Set([a, b]));
    expect(owner.duty && helper.duty).toBe(true);
  });

  it('hires differ in speed within the content range, and the owner is the 1.0 baseline', () => {
    const sim = createStarterSim(content, 8);
    expect(sim.state.staff[0]).toMatchObject({ checkout: 1, restock: 1 });
    enqueue(sim, { t: 'hire' });
    step(sim, 0);
    const h = sim.state.staff[1]!;
    const { speedMin, speedMax } = content.balance.staff;
    for (const v of [h.checkout, h.restock]) { expect(v).toBeGreaterThanOrEqual(speedMin); expect(v).toBeLessThanOrEqual(speedMax); }
    expect(content.balance.staff.names).toContain(h.name);
  });

  it('checkout takes longer for a bigger basket and for a slower cashier', () => {
    const ticksToPay = (items: number, speed: number) => {
      const sim = createStarterSim(content, 9);
      sim.state.staff[0]!.checkout = speed;
      step(sim, 200); // the owner reaches a till spot
      const till = sim.state.store.fixtures.find((f) => f.kind === 'till')!;
      const shelf = sim.state.store.fixtures.find((f) => f.kind === 'shelf')!;
      const slot = sim.nav.queueSlots[0]!, w = sim.state.store.w;
      const line = { category: 'fiction', stock: 'fiction', hitId: null, price: 100, cost: 50, fixtureId: shelf.id };
      sim.state.customers.push({
        id: 999, segment: 'students', tile: slot, next: -1, x: (slot % w) + 0.5, y: Math.floor(slot / w) + 0.5, phase: 'queue', goal: `f:${till.id}`, targetFixture: till.id,
        want: { kind: 'browse' }, basket: Array.from({ length: items }, () => ({ ...line })), patience: 9999, mood: 1, marker: 'waiting', phaseUntil: 0, serveLeft: 0, enteredTick: 0, queueSince: sim.state.tick,
      });
      sim.state.store.tillQueue.push(999);
      let n = 0;
      while (sim.state.store.tillQueue.includes(999) && n < 2000) { step(sim, 1); n++; }
      return n;
    };
    expect(ticksToPay(6, 1)).toBeGreaterThan(ticksToPay(1, 1));
    expect(ticksToPay(3, 0.6)).toBeGreaterThan(ticksToPay(3, 1.5));
  });

  it('an assistant strolls round the shop while restocking, at the same restock rate', () => {
    const sim = createStarterSim(content, 12);
    enqueue(sim, { t: 'hire' });
    step(sim, 0);
    const helper = sim.state.staff[1]!;
    helper.restock = 1;
    const shelf = shelves(sim)[0]!;
    if (shelf.kind !== 'shelf') throw new Error();
    shelf.units = 0;
    sim.state.store.pools[shelf.category]!.units += 100; // plenty in the backroom, so the shelf fills for a long stretch
    const walked = new Set<number>();
    let fillTicks = 0, gained = 0;
    for (let i = 0; i < 400; i++) {
      const before = shelf.units;
      const filling = helper.task?.fixtureId === shelf.id && helper.task.phase === 'fill';
      step(sim, 1);
      if (filling) { fillTicks++; walked.add(helper.tile); gained += shelf.units - before; }
    }
    expect(sim.nav.patrol.length).toBeGreaterThan(3);
    expect(walked.size).toBeGreaterThan(3); // not rooted to the shelf
    // Books still move at restock.unitsPerMinute × the assistant's speed, wherever they stand.
    const ideal = (fillTicks / 10) * content.balance.restock.unitsPerMinute;
    expect(gained).toBeGreaterThan(ideal - 1.5);
    expect(gained).toBeLessThan(ideal + 1.5);
  });

  it('offers three applicants, keeps them for the day, and hires the one you pick', () => {
    const sim = createStarterSim(content, 14);
    enqueue(sim, { t: 'rollCandidates' });
    step(sim, 0);
    const list = sim.state.candidates.map((x) => ({ ...x }));
    expect(list).toHaveLength(3);
    expect(new Set(list.map((x) => x.name)).size).toBe(3);
    const { speedMin, speedMax } = content.balance.staff;
    for (const x of list) for (const v of [x.checkout, x.restock]) { expect(v).toBeGreaterThanOrEqual(speedMin); expect(v).toBeLessThanOrEqual(speedMax); }
    // Asking again does not reroll them.
    enqueue(sim, { t: 'rollCandidates' });
    step(sim, 0);
    expect(sim.state.candidates).toEqual(list);
    // An unknown id is refused; a real one hires exactly that person and clears the list.
    expect(applyCommand(sim.state, content, { t: 'hire', candidateId: 99999 })).toMatch(/gone/);
    const pick = list[1]!;
    enqueue(sim, { t: 'hire', candidateId: pick.id });
    step(sim, 0);
    expect(sim.state.staff).toHaveLength(2);
    expect(sim.state.staff[1]).toMatchObject({ name: pick.name, checkout: pick.checkout, restock: pick.restock });
    expect(sim.state.candidates).toEqual([]);
  });

  it('names the owner and the shop, tidies them, refuses empty or long ones, and can rename later', () => {
    const sim = createSim(content, 16);
    expect(sim.state.named).toBe(false);
    expect(applyCommand(sim.state, content, { t: 'setNames', owner: '  ', store: 'X' })).toMatch(/both/);
    expect(applyCommand(sim.state, content, { t: 'setNames', owner: 'A', store: 'x'.repeat(31) })).toMatch(/at most/);
    expect(sim.state.named).toBe(false);
    expect(applyCommand(sim.state, content, { t: 'setNames', owner: '  Mira   Lane ', store: 'The Quiet Nook' })).toBeNull();
    expect(sim.state).toMatchObject({ named: true, playerName: 'Mira Lane', storeName: 'The Quiet Nook' });
    expect(sim.state.staff[0]!.name).toBe('Mira Lane');
    expect(applyCommand(sim.state, content, { t: 'setNames', owner: 'Mira', store: 'Spine & Co' })).toBeNull();
    expect(sim.state.staff[0]!.name).toBe('Mira');
    // An applicant never shares the owner's name.
    enqueue(sim, { t: 'rollCandidates' });
    step(sim, 0);
    expect(sim.state.candidates.every((x) => x.name !== 'Mira')).toBe(true);
  });

  it('a new set of applicants turns up each day', () => {
    const sim = createStarterSim(content, 15);
    enqueue(sim, { t: 'rollCandidates' });
    step(sim, 1);
    const first = sim.state.candidates.map((x) => x.id);
    step(sim, perDay);
    expect(sim.state.candidates).toEqual([]);
    enqueue(sim, { t: 'continueDay' });
    enqueue(sim, { t: 'rollCandidates' });
    step(sim, 1);
    expect(sim.state.candidates).toHaveLength(3);
    expect(sim.state.candidates.map((x) => x.id).some((id) => first.includes(id))).toBe(false);
  });

  it('is deterministic with a hire', () => {
    const run = () => { const sim = createStarterSim(content, 5); enqueue(sim, { t: 'hire' }); step(sim, perDay); return sim.state.cash; };
    expect(run()).toBe(run());
  });
});
