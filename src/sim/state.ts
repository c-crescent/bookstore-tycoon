import type { SegmentId } from '../content/schemas';
import type { RngState } from './rng';

/** Money is always integer cents (M0 spec §3.1). */
export type Cents = number;
export type Tick = number;
export type CategoryId = string;
export type Speed = 0 | 0.5 | 1 | 2 | 4;

/** `locked` is warehouse space the player has not opened up yet: nobody can walk there. `street` is outside: customers arrive from it and leave back to it. */
export type TileKind = 'wall' | 'floor' | 'entrance' | 'plant' | 'fixture' | 'locked' | 'street';
export interface Tile { kind: TileKind; fixtureId: number | null }

/** New books, or second-hand ones (the `used` license). */
export type Grade = 'new' | 'used';

/** Every placed piece has its catalogue `type`, and `rot` 1 when turned a quarter (w and h swapped). */
interface Placed { id: number; type: string; rot: 0 | 1; tiles: number[] }
export type Fixture =
  | (Placed & { kind: 'shelf'; category: CategoryId; grade: Grade; units: number; capacity: number })
  | (Placed & { kind: 'feature'; hitId: number | null; units: number; capacity: number; visibility: number })
  | (Placed & { kind: 'till'; staffId: number | null });

/** Furniture that only decorates and blocks the way (a plant): its tiles are `plant` tiles. */
export type Decor = Placed;

/** Pooled storage stock for one category, at a moving average unit cost. */
export interface StockPool { units: number; avgCost: Cents }

export interface HitTitleState {
  id: number;
  key: string;
  title: string;
  author: string;
  category: CategoryId;
  rrp: Cents;
  cost: Cents;
  /** The license tier needed to order it, and how much each segment asks for it (1 if absent). */
  tier: 'hits' | 'premium';
  affinity: Partial<Record<string, number>>;
  /** First day customers ask for it (content hype.startDay). Week 7 adds the hype curve. */
  activeFromDay: number;
  hype: { startDay: number; peakDay: number; peak: number; decayPerDay: number; tail: number };
  markup: number;
  storage: number;
  sold: number;
}

export interface BasketLine {
  category: CategoryId;
  /** The stock line the copy came from (see lines.ts), so it goes back to the right storage pool. */
  stock: string;
  hitId: number | null;
  price: Cents;
  cost: Cents;
  /** Where the copy was taken from, so it can go back if the customer gives up. */
  fixtureId: number;
}

export type Want =
  | { kind: 'category'; category: CategoryId }
  | { kind: 'hit'; hitId: number }
  | { kind: 'browse' };

export type LostReason = 'out_of_stock' | 'too_pricey' | 'not_stocked' | 'queue';
export const LOST_REASONS: readonly LostReason[] = ['out_of_stock', 'too_pricey', 'not_stocked', 'queue'];

export interface Customer {
  id: number;
  segment: SegmentId;
  /** The tile the customer is on, or leaving. */
  tile: number;
  /** The tile being walked to, or -1 when standing still. */
  next: number;
  /** Position in tile units (tile centre = index + 0.5), for smooth drawing. */
  x: number;
  y: number;
  phase: 'enter' | 'seek' | 'browse' | 'decide' | 'impulse' | 'queue' | 'pay' | 'leave';
  /** Flow field being followed (see nav.ts): "f:<fixtureId>" or "exit". */
  goal: string;
  /** The fixture the customer is heading to or browsing, if any. */
  targetFixture: number | null;
  want: Want;
  basket: BasketLine[];
  /** Ticks of queueing left before the customer gives up. */
  patience: number;
  mood: number;
  marker: 'none' | 'browse' | 'happy' | 'unmet' | 'waiting';
  phaseUntil: Tick;
  /** Seconds of checkout work left on the basket (phase `pay`). */
  serveLeft: number;
  enteredTick: Tick;
  queueSince: Tick;
}

export interface StaffTask {
  fixtureId: number;
  phase: 'walk' | 'fill';
  /** Copies moved so far, as a fraction (a copy moves each time it reaches 1). */
  progress: number;
}

export interface Staff {
  id: number;
  name: string;
  /** How fast they ring up a basket and how fast they move books to a shelf, as multiples of the owner (1). */
  checkout: number;
  restock: number;
  isOwner: boolean;
  role: 'till' | 'stock';
  tile: number;
  next: number;
  x: number;
  y: number;
  task: StaffTask | null;
  /** A tile the member was sent to (or a till spot to work at), or null. */
  dest: number | null;
  /** Which stop of the shop's patrol loop (nav.patrol) they are heading for while restocking. Only for show: it never changes how fast books move. */
  loop: number;
  /** Standing at a till spot on till duty: the till is staffed. Set by staffAI. */
  duty: boolean;
}

/** Someone who has applied for the assistant job: they are hired as they are. */
export interface StaffCandidate { id: number; name: string; checkout: number; restock: number }

export interface PendingOrder {
  id: number;
  kind: 'category' | 'hit';
  target: CategoryId | number;
  units: number;
  unitCost: Cents;
  /** The sim tick it is delivered at. */
  arrivesTick: Tick;
}

export interface DayStats {
  day: number;
  visitors: number;
  visitorsBySegment: Record<string, number>;
  visitorsByHour: number[];
  /** Customers who walked out (visit finished). */
  departed: number;
  /** Total ticks spent in the shop by customers who departed. */
  visitTicks: number;
  /** Most customers in the shop at once. */
  peakInStore: number;
  /** Customers who paid at the till, and ticks they spent queueing. */
  served: number;
  queueTicks: number;
  unitsByCategory: Record<CategoryId, number>;
  buyers: number;
  unitsSold: number;
  /** Copies added to baskets as impulse buys (a subset of the copies taken). */
  impulseUnits: number;
  revenue: Cents;
  cogs: Cents;
  wages: Cents;
  rent: Cents;
  utilities: Cents;
  lost: Record<LostReason, Record<CategoryId, number>>;
}

export interface Ledger { revenue: Cents; cogs: Cents; wages: Cents; rent: Cents; utilities: Cents; purchases: Cents; expansions: Cents; furniture: Cents; licenses: Cents }

/** How a scenario ended up: judged once, when its goal's time is up. 0 stars means the goal was missed. */
export interface ScenarioResult { stars: 0 | 1 | 2 | 3; profit: Cents; day: number }

export interface SimState {
  version: 1;
  seed: number;
  contentHash: string;
  rng: RngState;
  /** Ticks since the start of the current day (0 = opening time). */
  tickOfDay: Tick;
  /** Total ticks simulated, across days. */
  tick: Tick;
  day: number;
  speed: Speed;
  /** True after closing time until the player dismisses the day report. */
  awaitingContinue: boolean;
  nextId: number;
  cash: Cents;
  reputation: number;
  /** Licenses owned per category: how many tiers are bought (0–4, see TIER_IDS). */
  licenses: Record<CategoryId, number>;
  store: {
    w: number;
    h: number;
    grid: Tile[];
    fixtures: Fixture[];
    decor: Decor[];
    entranceTiles: number[];
    /** Where customers appear and disappear: the street tiles at its left and right ends, and the bottom row beside the door. */
    streetTiles: number[];
    /** Ids of the expansions bought, in order. */
    expansions: string[];
    /** Storage stock by stock line id (`fiction`, `fiction:used`). */
    pools: Record<string, StockPool>;
    hits: HitTitleState[];
    markup: Record<string, number>;
    tillQueue: number[];
  };
  customers: Customer[];
  staff: Staff[];
  /** The player's name and the shop's (set when a game starts, changeable any time). `named` is false until the player has chosen. */
  playerName: string;
  storeName: string;
  named: boolean;
  /** Today's applicants (empty until the player looks; cleared at closing time and when one is hired). */
  candidates: StaffCandidate[];
  orders: PendingOrder[];
  ledger: Ledger;
  dayStats: DayStats;
  history: DayStats[];
  /** Set once, when the scenario's goal is judged. The game can carry on afterwards, but the result stays. */
  result: ScenarioResult | null;
}
