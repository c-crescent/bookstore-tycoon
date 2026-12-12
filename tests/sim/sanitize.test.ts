import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { applyCommand } from '../../src/sim/commands';
import { createSim, saveOf } from '../../src/sim';
import { cleanName, parseSave, parseSeed } from '../../src/sim/sanitize';

const content = loadContent();
const send = (sim: ReturnType<typeof createSim>, cmd: unknown) => applyCommand(sim.state, content, cmd as never);

describe('names', () => {
  it('cleans what people type', () => {
    expect(cleanName('  Mira \t\n Lane  ')).toBe('Mira Lane');
    expect(cleanName('<b>Hi</b>')).toBe('Hi');
    expect(cleanName('Zero​Width‮RTL')).toBe('ZeroWidthRTL');
    expect(cleanName('a b　c')).toBe('a b c');
    expect(cleanName('Zé́́́́lgo')).toBe('Zé́́lgo');
    expect(cleanName('é')).toBe('é'); // normalised
    expect(cleanName('Café ☕ Books 2')).toBe('Café ☕ Books 2');
  });
  it('refuses names with nothing readable, and non-text', () => {
    for (const bad of ['', '   ', '​​', '!!!', '<>', 42, null, undefined, {}]) expect(cleanName(bad)).toBe('');
  });
  it('the sim applies the same rules and counts characters, not code units', () => {
    const sim = createSim(content, 1);
    expect(send(sim, { t: 'setNames', owner: 42, store: 'X' })).toMatch(/both/i);
    expect(send(sim, { t: 'setNames', owner: '​', store: 'X' })).toMatch(/both/i);
    expect(send(sim, { t: 'setNames', owner: 'A', store: '𝒜'.repeat(31) })).toMatch(/at most/);
    expect(send(sim, { t: 'setNames', owner: 'A', store: '𝒜'.repeat(30) })).toBeNull();
    expect(send(sim, { t: 'setNames', owner: ' <i>Ann</i> ', store: 'Shop' })).toBeNull();
    expect(sim.state).toMatchObject({ named: true, playerName: 'Ann', storeName: 'Shop' });
    // Renaming later updates the owner, and no applicant shares their name.
    expect(send(sim, { t: 'setNames', owner: 'Mira', store: 'Spine & Co' })).toBeNull();
    expect(sim.state.staff[0]!.name).toBe('Mira');
    send(sim, { t: 'rollCandidates' });
    expect(sim.state.candidates.every((x) => x.name !== 'Mira')).toBe(true);
  });
});

describe('numbers and other command fields', () => {
  it('refuses NaN, infinity and odd values instead of poisoning the state', () => {
    const sim = createSim(content, 1);
    sim.state.cash = 1_000_000;
    expect(send(sim, { t: 'setMarkup', category: 'fiction', markup: NaN })).toMatch(/number/);
    expect(send(sim, { t: 'setMarkup', category: 'fiction', markup: '0.1' })).toMatch(/number/);
    expect(send(sim, { t: 'setHitMarkup', hitId: sim.state.store.hits[0]!.id, markup: Infinity })).toMatch(/number/);
    expect(send(sim, { t: 'setSpeed', speed: 1e9 })).toMatch(/speed/);
    expect(send(sim, { t: 'setSpeed', speed: NaN })).toMatch(/speed/);
    expect(send(sim, { t: 'debug', op: 'addCash', value: NaN })).toMatch(/number/);
    expect(Object.values(sim.state.store.markup).every(Number.isFinite)).toBe(true);
    expect(Number.isFinite(sim.state.cash)).toBe(true);
    // Placement at a fractional or NaN spot is refused, not a crash.
    for (const x of [1.5, NaN, -1]) expect(send(sim, { t: 'place', type: 'plant', x, y: 9 })).not.toBeNull();
    // Huge orders are refused.
    expect(send(sim, { t: 'buyLicense', category: 'fiction', tier: 'used' })).toBeNull();
    expect(send(sim, { t: 'placeOrder', category: 'fiction', grade: 'used', units: 1e15, distributorId: 'harbour-books' })).toMatch(/at most/);
  });
});

describe('seeds and saves read from outside', () => {
  it('parses seeds strictly', () => {
    expect(parseSeed('7')).toBe(7);
    for (const bad of [null, '', 'abc', '-3', '1.5', '1e9', '99999999999', 'NaN']) expect(parseSeed(bad)).toBe(1);
  });
  it('accepts a real save and rejects damaged or hostile ones', () => {
    const sim = createSim(content, 5);
    const good = JSON.parse(JSON.stringify(saveOf(sim)));
    expect(parseSave(good)).not.toBeNull();
    const bad: unknown[] = [
      null, 'x', [], {}, { ...good, v: 2 }, { ...good, seed: 'a' }, { ...good, seed: 1.5 }, { ...good, tick: 1e12 }, { ...good, tick: -1 },
      { ...good, contentHash: 5 }, { ...good, log: 'nope' }, { ...good, log: [null] },
      { ...good, log: [{ tick: 1e12, cmd: { t: 'setSpeed', speed: 1 } }], tick: 1e12 },
      { ...good, log: [{ tick: 5, cmd: { t: 'x' } }, { tick: 2, cmd: { t: 'x' } }], tick: 9 },
      { ...good, log: [{ tick: 5, cmd: 'setSpeed' }], tick: 9 },
      { ...good, log: [{ tick: 50, cmd: { t: 'setSpeed', speed: 1 } }], tick: 10 },
    ];
    for (const b of bad) expect(parseSave(b)).toBeNull();
  });
});
