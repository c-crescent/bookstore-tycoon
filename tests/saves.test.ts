import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/content/load';
import { createSim, saveOf, step } from '../src/sim';
import { parseProfile } from '../src/ui/profile';
import { clearSlot, readSlot, slotKey, writeSlot, type Store } from '../src/ui/saveSlots';

const content = loadContent();
const memory = (): Store & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};
const aSave = (seed = 1, ticks = 20) => { const sim = createSim(content, seed); step(sim, ticks); return JSON.parse(JSON.stringify(saveOf(sim))); };

describe('save slots', () => {
  it('keeps each scenario in its own slot', () => {
    const store = memory();
    writeSlot(store, aSave());
    expect(slotKey('london')).toBe('bookstore-tycoon.save.london');
    expect(readSlot(store, 'london')?.scenario).toBe('london');
    expect(readSlot(store, 'paris')).toBeNull();
    writeSlot(store, { ...aSave(2), scenario: 'paris' });
    expect(readSlot(store, 'paris')?.seed).toBe(2);
    expect(readSlot(store, 'london')?.seed).toBe(1);
    clearSlot(store, 'london');
    expect(readSlot(store, 'london')).toBeNull();
    expect(readSlot(store, 'paris')).not.toBeNull();
  });

  it('picks up the old single save as London\'s, and retires it on the next save', () => {
    const store = memory();
    const old = aSave(3);
    delete old.scenario;
    store.setItem('bookstore-tycoon.save', JSON.stringify(old));
    expect(readSlot(store, 'london')?.seed).toBe(3);
    expect(readSlot(store, 'paris')).toBeNull();
    writeSlot(store, aSave(4));
    expect(store.getItem('bookstore-tycoon.save')).toBeNull();
    expect(readSlot(store, 'london')?.seed).toBe(4);
  });

  it('ignores damaged slots and a save filed under the wrong scenario', () => {
    const store = memory();
    store.setItem(slotKey('london'), '{not json');
    expect(readSlot(store, 'london')).toBeNull();
    store.setItem(slotKey('london'), JSON.stringify({ ...aSave(), scenario: 'paris' }));
    expect(readSlot(store, 'london')).toBeNull();
    store.setItem(slotKey('london'), JSON.stringify({ ...aSave(), tick: 1e12 }));
    expect(readSlot(store, 'london')).toBeNull();
  });

  it('a throwing storage does not crash a read', () => {
    const broken: Store = { getItem: () => { throw new Error('denied'); }, setItem: () => undefined, removeItem: () => undefined };
    expect(readSlot(broken, 'london')).toBeNull();
  });
});

describe('profile', () => {
  it('reads the player name defensively', () => {
    expect(parseProfile({ v: 1, playerName: '  Mira  ' }).playerName).toBe('Mira');
    expect(parseProfile({ v: 1, playerName: '<b>Mira</b>' }).playerName).toBe('Mira');
    for (const bad of [null, 'x', 5, [], {}, { v: 2, playerName: 'A' }, { v: 1, playerName: 7 }, { v: 1, playerName: '​' }, { v: 1, playerName: 'x'.repeat(31) }]) {
      expect(parseProfile(bad).playerName, JSON.stringify(bad)).toBeNull();
    }
  });
});
