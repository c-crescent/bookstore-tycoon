import type { SegmentId } from '../content/schemas';
import type { RngState } from './rng';

/** Money is always integer cents (M0 spec §3.1). */
export type Cents = number;
export type Tick = number;
export type CategoryId = string;
export type Speed = 0 | 1 | 2 | 4;

export type TileKind = 'wall' | 'floor' | 'entrance' | 'plant' | 'fixture';
export interface Tile { kind: TileKind; fixtureId: number | null }

export type Fixture =
  | { id: number; kind: 'shelf'; tiles: number[]; category: CategoryId; units: number; capacity: number }
  | { id: number; kind: 'feature'; tiles: number[]; hitId: number | null; units: number; capacity: number; visibility: number }
  | { id: number; kind: 'till'; tiles: number[]; staffId: number | null };

/** Pooled backroom stock for one category, at a moving average unit cost. */
export interface StockPool { units: number; avgCost: Cents }

export interface HitTitleState {
  id: number;
  key: string;
  title: string;
  author: string;
  category: CategoryId;
  rrp: Cents;
  cost: Cents;
  /** First day customers ask for it (content hype.startDay). Week 7 adds the hype curve. */
  activeFromDay: number;
  hype: { startDay: number; peakDay: number; peak: number; decayPerDay: number; tail: number };
  markup: number;
  backroom: number;
  sold: number;
}

export interface BasketLine {
  category: CategoryId;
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
  isOwner: boolean;
  role: 'till' | 'stock';
  tile: number;
  next: number;
  x: number;
  y: number;
  task: StaffTask | null;
}

export interface PendingOrder {
  id: number;
  kind: 'category' | 'hit';
  target: CategoryId | number;
  units: number;
  unitCost: Cents;
  arrivesDay: number;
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

export interface Ledger { revenue: Cents; cogs: Cents; wages: Cents; rent: Cents; utilities: Cents; purchases: Cents }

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
  store: {
    w: number;
    h: number;
    grid: Tile[];
    fixtures: Fixture[];
    entranceTiles: number[];
    pools: Record<CategoryId, StockPool>;
    hits: HitTitleState[];
    markup: Record<CategoryId, number>;
    tillQueue: number[];
  };
  customers: Customer[];
  staff: Staff[];
  orders: PendingOrder[];
  ledger: Ledger;
  dayStats: DayStats;
  history: DayStats[];
}
