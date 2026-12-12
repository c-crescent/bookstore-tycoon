import { TICKS_PER_MINUTE } from './time';
import type { Content, TierId } from '../content/schemas';
import { TIER_IDS } from '../content/schemas';
import { moveFurniture, openBlockers, placeFurniture, sellFurniture, setShelf, setTable, type PlaceArgs } from './build';
import { discountedUnitCost } from './formulas';
import { newStaff } from './init';
import { CANDIDATES_PER_DAY, rollCandidate } from './hiring';
import { MARKUP_MAX, MARKUP_MIN, NAME_MAX, ORDER_MAX } from './limits';
import { cleanName, nameLength } from './sanitize';
import { hasTier, lineCost, lineId, tierLevel, lineLicensed } from './lines';
import { shopLevel } from './level';
import { applyExpansion, expansionBlock } from './store';
import type { GenreId, Grade, SimState, Speed, Rot } from './state';
import { deliveries } from './systems/deliveries';

/** Everything the player (or a bot) can do. The UI never edits state directly. */
export type Command =
  | { t: 'setSpeed'; speed: Speed }
  | { t: 'setMarkup'; genre: GenreId; markup: number; grade?: Grade }
  | { t: 'placeOrder'; genre: GenreId; units: number; distributorId: string; grade?: Grade }
  | { t: 'buyLicense'; genre: GenreId; tier: TierId }
  | { t: 'place'; type: string; x: number; y: number; rot?: Rot; genre?: GenreId | null; grade?: Grade }
  | { t: 'move'; id: number; x: number; y: number; rot: Rot }
  | { t: 'sell'; id: number }
  | { t: 'setShelf'; id: number; genre: GenreId; grade: Grade }
  /** Chooses the hit a feature table shows; null lets the staff pick. */
  | { t: 'setTable'; id: number; hitId: number | null }
  | { t: 'orderHit'; hitId: number; units: number }
  | { t: 'setHitMarkup'; hitId: number; markup: number }
  /** Brings up today's applicants (the same three until the day ends). */
  | { t: 'rollCandidates' }
  /** Hires one of today's applicants; with no id, a random one (bots and tests). */
  | { t: 'hire'; candidateId?: number }
  | { t: 'assignStaff'; staffId: number; role: 'till' | 'stock' }
  | { t: 'expand'; id: string }
  | { t: 'setNames'; owner: string; store: string }
  | { t: 'continueDay' }
  | { t: 'debug'; op: 'addCash' | 'addXp' | 'stepTicks'; value: number };

export { MARKUP_MAX, MARKUP_MIN };

/** Returns an error message if the command was refused, otherwise null. */
export function applyCommand(s: SimState, c: Content, cmd: Command): string | null {
  switch (cmd.t) {
    case 'setSpeed':
      if (![0, 0.5, 1, 2, 4].includes(cmd.speed)) return 'That is not a game speed';
      s.speed = cmd.speed;
      return null;
    case 'setNames': {
      const owner = cleanName(cmd.owner), store = cleanName(cmd.store);
      if (!owner || !store) return 'Give both a name (with at least one letter or number)';
      if (nameLength(owner) > NAME_MAX || nameLength(store) > NAME_MAX) return `Names can be at most ${NAME_MAX} characters`;
      s.playerName = owner;
      s.storeName = store;
      s.named = true;
      const me = s.staff.find((x) => x.isOwner);
      if (me) me.name = owner;
      return null;
    }
    case 'setMarkup': {
      const line = lineId(cmd.genre, cmd.grade ?? 'new');
      if (!(line in s.store.markup)) return `Unknown genre ${cmd.genre}`;
      if (typeof cmd.markup !== 'number' || !Number.isFinite(cmd.markup)) return 'Markup must be a number';
      s.store.markup[line] = Math.min(MARKUP_MAX, Math.max(MARKUP_MIN, cmd.markup));
      return null;
    }
    case 'placeOrder': {
      const cat = c.genres.find((x) => x.id === cmd.genre);
      const dist = c.distributors.find((x) => x.id === cmd.distributorId);
      if (!cat || !dist) return 'Unknown genre or distributor';
      const grade = cmd.grade ?? 'new';
      if (!hasTier(s, cat.id, 'genre')) return `You need the ${cat.name} license first`;
      if (!Number.isInteger(cmd.units) || cmd.units < dist.minOrder) return `Minimum order is ${dist.minOrder}`;
      if (cmd.units > ORDER_MAX) return `One order can be at most ${ORDER_MAX} copies`;
      // The bulk discount goes by everything ordered today, across all genres.
      const unitCost = discountedUnitCost(lineCost(c, cat.id, grade), s.orderedToday + cmd.units, dist.discountTiers);
      const total = unitCost * cmd.units;
      if (total > s.cash) return 'Not enough cash';
      s.cash -= total;
      s.ledger.purchases += total;
      s.dayStats.purchases += total;
      s.orderedToday += cmd.units;
      s.orders.push({ id: s.nextId++, kind: 'genre', target: lineId(cat.id, grade), units: cmd.units, unitCost, arrivesTick: arrivalTick(s, c) });
      return null;
    }
    case 'orderHit': {
      const hit = s.store.hits.find((h) => h.id === cmd.hitId);
      if (!hit) return 'Unknown title';
      if (!hasTier(s, hit.genre, hit.tier)) return `You need the ${c.genres.find((x) => x.id === hit.genre)?.name} ${hit.tier} license first`;
      if (!Number.isInteger(cmd.units) || cmd.units <= 0) return 'Order at least one copy';
      if (cmd.units > ORDER_MAX) return `One order can be at most ${ORDER_MAX} copies`;
      const total = hit.cost * cmd.units;
      if (total > s.cash) return 'Not enough cash';
      s.cash -= total;
      s.ledger.purchases += total;
      s.dayStats.purchases += total;
      s.orders.push({ id: s.nextId++, kind: 'hit', target: hit.id, units: cmd.units, unitCost: hit.cost, arrivesTick: arrivalTick(s, c) });
      return null;
    }
    case 'setHitMarkup': {
      const hit = s.store.hits.find((h) => h.id === cmd.hitId);
      if (!hit) return 'Unknown title';
      if (typeof cmd.markup !== 'number' || !Number.isFinite(cmd.markup)) return 'Markup must be a number';
      hit.markup = Math.min(MARKUP_MAX, Math.max(MARKUP_MIN, cmd.markup));
      return null;
    }
    case 'rollCandidates': {
      if (s.staff.length >= 2) return 'M0 allows one hire';
      if (shopLevel(s, c) < c.levels.assistantLevel) return `Reach shop level ${c.levels.assistantLevel} first`;
      while (s.candidates.length < CANDIDATES_PER_DAY) s.candidates.push(rollCandidate(s, c));
      return null;
    }
    case 'hire': {
      if (s.staff.length >= 2) return 'M0 allows one hire';
      if (shopLevel(s, c) < c.levels.assistantLevel) return `Reach shop level ${c.levels.assistantLevel} first`;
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
    case 'expand': {
      const exp = c.store.expansions.find((e) => e.id === cmd.id);
      if (!exp) return 'Unknown expansion';
      const block = expansionBlock(s, exp);
      if (block) return block;
      s.cash -= exp.cost;
      s.ledger.expansions += exp.cost;
      s.dayStats.expansions += exp.cost;
      applyExpansion(s.store, c, exp);
      return null;
    }
    case 'buyLicense': {
      const cat = c.genres.find((x) => x.id === cmd.genre);
      if (!cat) return 'Unknown genre';
      const level = s.licenses[cat.id] ?? 0;
      const want = tierLevel(cmd.tier);
      if (want <= level) return 'You already have that license';
      if (want > level + 1) return `You need the ${TIER_IDS[level]} license first`;
      const tier = c.licenses.tiers[want - 1]!;
      if (cmd.tier !== 'genre' && !s.store.hits.some((h) => h.genre === cat.id && h.tier === cmd.tier)) return `There is no ${tier.name} title for ${cat.name}`;
      const needs = want === 1 ? cat.level : tier.minLevel;
      if (shopLevel(s, c) < needs) return `Reach shop level ${needs} first`;
      const cost = want === 1 ? c.levels.levels[cat.level - 1]!.genreLicenseCents! : tier.cost;
      if (cost > s.cash) return 'Not enough cash';
      s.cash -= cost;
      s.ledger.licenses += cost;
      s.dayStats.licenses += cost;
      s.licenses[cat.id] = want;
      return null;
    }
    case 'place': return placeFurniture(s, c, { type: cmd.type, x: cmd.x, y: cmd.y, rot: cmd.rot ?? 0, genre: cmd.genre, grade: cmd.grade } satisfies PlaceArgs);
    case 'move': return moveFurniture(s, c, cmd.id, cmd.x, cmd.y, cmd.rot);
    case 'sell': return sellFurniture(s, c, cmd.id);
    case 'setShelf': return setShelf(s, c, cmd.id, cmd.genre, cmd.grade);
    case 'setTable': return setTable(s, cmd.id, cmd.hitId);
    case 'continueDay': {
      if (!s.awaitingContinue) return null;
      const blockers = openBlockers(s);
      if (blockers.length > 0) return blockers.join(' ');
      // Before the doors open: anything waiting is taken in, and shelves are filled from storage.
      deliveries(s);
      fillShelves(s);
      s.awaitingContinue = false;
      return null;
    }
    case 'debug':
      // stepTicks is run by the worker (it needs the sim); it is logged here so a repro replays it.
      if (cmd.op === 'addCash') { if (!Number.isFinite(cmd.value)) return 'Not a number'; s.cash += Math.round(cmd.value); }
      if (cmd.op === 'addXp') { if (!Number.isFinite(cmd.value) || cmd.value < 0) return 'Not a number'; s.store.salesCents += Math.round(cmd.value) * 100; }
      return null;
  }
}

/** When an order placed now is delivered: after a short delay, or as the shop opens if it is closed. */
function arrivalTick(s: SimState, c: Content): number {
  // M0 has one distributor, which hit titles come from too.
  return s.awaitingContinue ? s.tick : s.tick + c.distributors[0]!.leadTimeMinutes * TICKS_PER_MINUTE;
}

/** Tops up every licensed shelf from its storage pool, emptiest first so a short pool goes where it is needed most. */
function fillShelves(s: SimState): void {
  const shelves = s.store.fixtures.flatMap((f) => (f.kind === 'shelf' ? [f] : []));
  for (const f of shelves.sort((a, b) => a.units / a.capacity - b.units / b.capacity || a.id - b.id)) {
    if (f.genre === null || !lineLicensed(s, f.genre)) continue;
    const pool = s.store.pools[lineId(f.genre, f.grade)];
    if (!pool) continue;
    const n = Math.min(f.capacity - f.units, pool.units);
    f.units += n;
    pool.units -= n;
  }
}
