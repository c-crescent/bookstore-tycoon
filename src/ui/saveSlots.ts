import type { SaveGame } from '../sim';
import { parseSave } from '../sim/sanitize';

/** The bit of `localStorage` the slots use, so tests can give them a plain object. */
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

const PREFIX = 'bookstore-tycoon.save';
/** Before scenarios had their own slots there was one save, and it was London's. */
const LEGACY_KEY = PREFIX;
export const LEGACY_SCENARIO = 'london';

export const slotKey = (scenario: string): string => `${PREFIX}.${scenario}`;

/** The saved game for a scenario, or null if there is none, it is unreadable, or it belongs to another scenario. */
export function readSlot(store: Store, scenario: string): SaveGame | null {
  try {
    const raw = store.getItem(slotKey(scenario)) ?? (scenario === LEGACY_SCENARIO ? store.getItem(LEGACY_KEY) : null);
    const save = raw ? parseSave(JSON.parse(raw)) : null;
    return save && (save.scenario ?? LEGACY_SCENARIO) === scenario ? save : null;
  } catch { return null; }
}

/** Keeps a save in its scenario's slot (and retires the old single save once London has its own). */
export function writeSlot(store: Store, save: SaveGame): void {
  const scenario = save.scenario ?? LEGACY_SCENARIO;
  store.setItem(slotKey(scenario), JSON.stringify(save));
  if (scenario === LEGACY_SCENARIO) store.removeItem(LEGACY_KEY);
}

export function clearSlot(store: Store, scenario: string): void {
  store.removeItem(slotKey(scenario));
  if (scenario === LEGACY_SCENARIO) store.removeItem(LEGACY_KEY);
}
