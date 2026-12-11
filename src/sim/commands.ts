import type { Content } from '../content/schemas';
import { discountedUnitCost } from './formulas';
import { newStaff } from './init';
import type { CategoryId, SimState, Speed } from './state';

/** Everything the player (or a bot) can do. The UI never edits state directly. */
export type Command =
  | { t: 'setSpeed'; speed: Speed }
  | { t: 'setMarkup'; category: CategoryId; markup: number }
  | { t: 'placeOrder'; category: CategoryId; units: number; distributorId: string }
  | { t: 'orderHit'; hitId: number; units: number }
  | { t: 'setHitMarkup'; hitId: number; markup: number }
  | { t: 'hire' }
  | { t: 'assignStaff'; staffId: number; role: 'till' | 'stock' }
  | { t: 'continueDay' }
  | { t: 'debug'; op: 'addCash' | 'stepTicks'; value: number };

export const MARKUP_MIN = -0.3;
export const MARKUP_MAX = 0.5;

/** Returns an error message if the command was refused, otherwise null. */
export function applyCommand(s: SimState, c: Content, cmd: Command): string | null {
  switch (cmd.t) {
    case 'setSpeed':
      s.speed = cmd.speed;
      return null;
    case 'setMarkup': {
      if (!(cmd.category in s.store.markup)) return `Unknown category ${cmd.category}`;
      s.store.markup[cmd.category] = Math.min(MARKUP_MAX, Math.max(MARKUP_MIN, cmd.markup));
      return null;
    }
    case 'placeOrder': {
      const cat = c.categories.find((x) => x.id === cmd.category);
      const dist = c.distributors.find((x) => x.id === cmd.distributorId);
      if (!cat || !dist) return 'Unknown category or distributor';
      if (!Number.isInteger(cmd.units) || cmd.units < dist.minOrder) return `Minimum order is ${dist.minOrder}`;
      const unitCost = discountedUnitCost(cat.cost, cmd.units, dist.discountTiers);
      const total = unitCost * cmd.units;
      if (total > s.cash) return 'Not enough cash';
      s.cash -= total;
      s.ledger.purchases += total;
      s.orders.push({ id: s.nextId++, kind: 'category', target: cat.id, units: cmd.units, unitCost, arrivesDay: s.day + Math.max(1, dist.leadTimeDays) });
      return null;
    }
    case 'orderHit': {
      const hit = s.store.hits.find((h) => h.id === cmd.hitId);
      if (!hit) return 'Unknown title';
      if (!Number.isInteger(cmd.units) || cmd.units <= 0) return 'Order at least one copy';
      const total = hit.cost * cmd.units;
      if (total > s.cash) return 'Not enough cash';
      s.cash -= total;
      s.ledger.purchases += total;
      s.orders.push({ id: s.nextId++, kind: 'hit', target: hit.id, units: cmd.units, unitCost: hit.cost, arrivesDay: s.day + 1 });
      return null;
    }
    case 'setHitMarkup': {
      const hit = s.store.hits.find((h) => h.id === cmd.hitId);
      if (!hit) return 'Unknown title';
      hit.markup = Math.min(MARKUP_MAX, Math.max(MARKUP_MIN, cmd.markup));
      return null;
    }
    case 'hire': {
      if (s.staff.length >= 2) return 'M0 allows one hire';
      s.staff.push(newStaff(s.nextId++, false, 'stock', s.store.entranceTiles[0] ?? 0, s.store.w));
      return null;
    }
    case 'assignStaff': {
      const st = s.staff.find((x) => x.id === cmd.staffId);
      if (!st) return 'Unknown staff member';
      st.role = cmd.role;
      return null;
    }
    case 'continueDay':
      s.awaitingContinue = false;
      return null;
    case 'debug':
      // stepTicks is run by the worker (it needs the sim); it is logged here so a repro replays it.
      if (cmd.op === 'addCash') s.cash += Math.round(cmd.value);
      return null;
  }
}
