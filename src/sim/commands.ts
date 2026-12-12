import type { Content, TierId } from '../content/schemas';
import { TIER_IDS } from '../content/schemas';
import { moveFurniture, openBlockers, placeFurniture, sellFurniture, setShelf, type PlaceArgs } from './build';
import { discountedUnitCost } from './formulas';
import { newStaff } from './init';
import { buildNav, fieldToTile } from './nav';
import { CANDIDATES_PER_DAY, rollCandidate } from './hiring';
import { MARKUP_MAX, MARKUP_MIN } from './limits';
import { gradeTier, hasTier, lineCost, lineId, tierLevel } from './lines';
import { starterCommands } from './starter';
import { applyExpansion, expansionBlock } from './store';
import type { CategoryId, Grade, SimState, Speed } from './state';
import { deliveries } from './systems/deliveries';

/** Everything the player (or a bot) can do. The UI never edits state directly. */
export type Command =
  | { t: 'setSpeed'; speed: Speed }
  | { t: 'setMarkup'; category: CategoryId; markup: number; grade?: Grade }
  | { t: 'placeOrder'; category: CategoryId; units: number; distributorId: string; grade?: Grade }
  | { t: 'buyLicense'; category: CategoryId; tier: TierId }
  | { t: 'place'; type: string; x: number; y: number; rot?: 0 | 1; category?: CategoryId; grade?: Grade }
  | { t: 'move'; id: number; x: number; y: number; rot: 0 | 1 }
  | { t: 'sell'; id: number }
  | { t: 'setShelf'; id: number; category: CategoryId; grade: Grade }
  /** Buys the suggested layout (the old pre-built shop): licenses, furniture and opening stock. */
  | { t: 'starterShop' }
  | { t: 'orderHit'; hitId: number; units: number }
  | { t: 'setHitMarkup'; hitId: number; markup: number }
  /** Brings up today's applicants (the same three until the day ends). */
  | { t: 'rollCandidates' }
  /** Hires one of today's applicants; with no id, a random one (bots and tests). */
  | { t: 'hire'; candidateId?: number }
  | { t: 'assignStaff'; staffId: number; role: 'till' | 'stock' }
  /** Sends a staff member to a free floor tile. A till's work spot puts them on till duty; anywhere else they restock. */
  | { t: 'moveStaff'; staffId: number; x: number; y: number }
  | { t: 'expand'; id: string }
  | { t: 'continueDay' }
  | { t: 'debug'; op: 'addCash' | 'stepTicks'; value: number };

export { MARKUP_MAX, MARKUP_MIN };

/** Returns an error message if the command was refused, otherwise null. */
export function applyCommand(s: SimState, c: Content, cmd: Command): string | null {
  switch (cmd.t) {
    case 'setSpeed':
      s.speed = cmd.speed;
      return null;
    case 'setMarkup': {
      const line = lineId(cmd.category, cmd.grade ?? 'new');
      if (!(line in s.store.markup)) return `Unknown category ${cmd.category}`;
      s.store.markup[line] = Math.min(MARKUP_MAX, Math.max(MARKUP_MIN, cmd.markup));
      return null;
    }
    case 'placeOrder': {
      const cat = c.categories.find((x) => x.id === cmd.category);
      const dist = c.distributors.find((x) => x.id === cmd.distributorId);
      if (!cat || !dist) return 'Unknown category or distributor';
      const grade = cmd.grade ?? 'new';
      if (!hasTier(s, cat.id, gradeTier(grade))) return `You need the ${cat.name} ${grade === 'used' ? 'used books' : 'basic'} license first`;
      if (!Number.isInteger(cmd.units) || cmd.units < dist.minOrder) return `Minimum order is ${dist.minOrder}`;
      const unitCost = discountedUnitCost(lineCost(c, cat.id, grade), cmd.units, dist.discountTiers);
      const total = unitCost * cmd.units;
      if (total > s.cash) return 'Not enough cash';
      s.cash -= total;
      s.ledger.purchases += total;
      // Before the shop has ever opened, the opening order is delivered the moment it opens.
      const arrives = s.tick === 0 ? s.day : s.day + Math.max(1, dist.leadTimeDays);
      s.orders.push({ id: s.nextId++, kind: 'category', target: lineId(cat.id, grade), units: cmd.units, unitCost, arrivesDay: arrives });
      return null;
    }
    case 'orderHit': {
      const hit = s.store.hits.find((h) => h.id === cmd.hitId);
      if (!hit) return 'Unknown title';
      if (!hasTier(s, hit.category, hit.tier)) return `You need the ${c.categories.find((x) => x.id === hit.category)?.name} ${hit.tier} license first`;
      if (!Number.isInteger(cmd.units) || cmd.units <= 0) return 'Order at least one copy';
      const total = hit.cost * cmd.units;
      if (total > s.cash) return 'Not enough cash';
      s.cash -= total;
      s.ledger.purchases += total;
      s.orders.push({ id: s.nextId++, kind: 'hit', target: hit.id, units: cmd.units, unitCost: hit.cost, arrivesDay: s.tick === 0 ? s.day : s.day + 1 });
      return null;
    }
    case 'setHitMarkup': {
      const hit = s.store.hits.find((h) => h.id === cmd.hitId);
      if (!hit) return 'Unknown title';
      hit.markup = Math.min(MARKUP_MAX, Math.max(MARKUP_MIN, cmd.markup));
      return null;
    }
    case 'rollCandidates': {
      if (s.staff.length >= 2) return 'M0 allows one hire';
      while (s.candidates.length < CANDIDATES_PER_DAY) s.candidates.push(rollCandidate(s, c));
      return null;
    }
    case 'hire': {
      if (s.staff.length >= 2) return 'M0 allows one hire';
      const who = cmd.candidateId === undefined ? rollCandidate(s, c) : s.candidates.find((x) => x.id === cmd.candidateId);
      if (!who) return 'That applicant has gone: pick one from today\'s list';
      s.staff.push(newStaff(s.nextId++, false, 'stock', s.store.entranceTiles[0] ?? 0, s.store.w, { name: who.name, checkout: who.checkout, restock: who.restock }));
      s.candidates = [];
      return null;
    }
    case 'assignStaff': {
      const st = s.staff.find((x) => x.id === cmd.staffId);
      if (!st) return 'Unknown staff member';
      st.role = cmd.role;
      st.task = null;
      st.dest = null;
      return null;
    }
    case 'moveStaff': {
      const st = s.staff.find((x) => x.id === cmd.staffId);
      if (!st) return 'Unknown staff member';
      const { w, h } = s.store;
      if (!Number.isInteger(cmd.x) || !Number.isInteger(cmd.y) || cmd.x < 0 || cmd.y < 0 || cmd.x >= w || cmd.y >= h) return 'That is outside the shop';
      const tile = cmd.y * w + cmd.x;
      if (s.store.grid[tile]!.kind !== 'floor') return 'Pick a free spot on the shop floor';
      const nav = buildNav(s.store);
      if (fieldToTile(nav, tile)[st.tile]! < 0) return 'There is no way to get there';
      const spot = [...nav.tillSpots.values()].some((t) => t.includes(tile));
      if (spot && s.staff.some((o) => o !== st && o.role === 'till' && (o.dest === tile || o.tile === tile))) return 'Someone is already working that spot';
      st.dest = tile;
      st.task = null;
      st.role = spot ? 'till' : 'stock';
      return null;
    }
    case 'expand': {
      const exp = c.store.expansions.find((e) => e.id === cmd.id);
      if (!exp) return 'Unknown expansion';
      const block = expansionBlock(s, exp);
      if (block) return block;
      s.cash -= exp.cost;
      s.ledger.expansions += exp.cost;
      applyExpansion(s.store, c, exp);
      return null;
    }
    case 'buyLicense': {
      const cat = c.categories.find((x) => x.id === cmd.category);
      if (!cat) return 'Unknown category';
      const level = s.licenses[cat.id] ?? 0;
      const want = tierLevel(cmd.tier);
      if (want <= level) return 'You already have that license';
      if (want > level + 1) return `You need the ${TIER_IDS[level]} license first`;
      const cost = c.licenses.tiers[want - 1]!.cost;
      if (cost > s.cash) return 'Not enough cash';
      s.cash -= cost;
      s.ledger.licenses += cost;
      s.licenses[cat.id] = want;
      return null;
    }
    case 'place': return placeFurniture(s, c, { type: cmd.type, x: cmd.x, y: cmd.y, rot: cmd.rot ?? 0, category: cmd.category, grade: cmd.grade } satisfies PlaceArgs);
    case 'move': return moveFurniture(s, c, cmd.id, cmd.x, cmd.y, cmd.rot);
    case 'sell': return sellFurniture(s, c, cmd.id);
    case 'setShelf': return setShelf(s, c, cmd.id, cmd.category, cmd.grade);
    case 'starterShop': {
      for (const sub of starterCommands(c)) {
        const err = applyCommand(s, c, sub);
        if (err) return err;
      }
      return null;
    }
    case 'continueDay': {
      if (!s.awaitingContinue) return null;
      const blockers = openBlockers(s);
      if (blockers.length > 0) return blockers.join(' ');
      if (s.tick === 0) {
        // The first morning: the opening order arrives and the owner fills the shelves before the doors open.
        deliveries(s);
        fillShelves(s);
      }
      s.awaitingContinue = false;
      return null;
    }
    case 'debug':
      // stepTicks is run by the worker (it needs the sim); it is logged here so a repro replays it.
      if (cmd.op === 'addCash') s.cash += Math.round(cmd.value);
      return null;
  }
}

/** Fills every shelf from its backroom pool (the first morning only). */
function fillShelves(s: SimState): void {
  for (const f of s.store.fixtures) {
    if (f.kind !== 'shelf') continue;
    const pool = s.store.pools[lineId(f.category, f.grade)];
    if (!pool) continue;
    const n = Math.min(f.capacity - f.units, pool.units);
    f.units += n;
    pool.units -= n;
  }
}
