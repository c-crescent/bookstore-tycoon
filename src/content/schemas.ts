import { z } from 'zod';

const segmentIds = ['students', 'families', 'commuters', 'bookworms', 'collectors', 'tourists'] as const;
export const SegmentId = z.enum(segmentIds);
export type SegmentId = z.infer<typeof SegmentId>;

const share = z.number().min(0).max(1);
const cents = z.number().int().nonnegative();
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const perSegment = z.object(Object.fromEntries(segmentIds.map((s) => [s, share])) as Record<SegmentId, typeof share>);

export const Genre = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** A few capitals drawn on its shelves (thirty colours are too many to tell apart). */
  short: z.string().min(1).max(8),
  /** The shop level its license can be bought at. */
  level: z.number().int().positive(),
  color: hex,
  colorDark: hex,
  rrp: cents,
  cost: cents,
  segmentWeights: perSegment,
});
export type Genre = z.infer<typeof Genre>;

export const Segment = z.object({
  id: SegmentId,
  name: z.string().min(1),
  color: hex,
  tolerance: z.number().min(0).max(1),
  patienceMin: z.number().positive(),
  /** Chance this segment goes to a used-books shelf when the genre has both used and new shelves. */
  usedShare: share,
});
export type Segment = z.infer<typeof Segment>;

export const Balance = z.object({
  openHour: z.number().int().min(0).max(23),
  closeHour: z.number().int().min(1).max(24),
  hourCurve: z.array(z.number().nonnegative()),
  weekdayFactor: z.array(z.number().nonnegative()).length(7),
  wantShares: z.object({ genre: share, hit: share, browse: share }),
  /** Share of genre wants for a genre you have opened up by level but do not carry. */
  otherGenreShare: share,
  foundChance: share,
  hitFoundChance: share,
  baseBuyChance: share,
  moodFactor: z.number().positive(),
  browseBuyChance: share,
  impulsePerVisitor: z.number().nonnegative(),
  /** Impulse buys (spec §5.3): roll chance per feature table and per shelf (browsers only), and how many tiles from the walk to the till count as "passed". */
  impulse: z.object({ feature: share, shelf: share, reach: z.number().int().nonnegative() }),
  priceFalloff: z.number().positive(),
  discountSlope: z.number().nonnegative(),
  discountCap: z.number().min(1),
  staffingFactorSolo: share,
  wagePerHourCents: cents,
  rentPerWeekCents: cents,
  utilitiesPerDayCents: cents,
  startingCashCents: cents,
  /** A 0–100 score moved by sales and missed sales; arrivals scale linearly between the two footfall factors. */
  reputation: z.object({
    start: z.number().min(0).max(100),
    gainPerSale: z.number().nonnegative(),
    lossPerMissed: z.number().nonnegative(),
    footfallAtZero: z.number().positive(),
    footfallAtFull: z.number().positive(),
  }),
  till: z.object({ baseSec: z.number().nonnegative(), perItemSec: z.number().nonnegative() }),
  /** Walking speed in tiles per game minute. 0.4 ≈ 1.2 tiles per real second at 1×, readable on screen. */
  walkTilesPerMinute: z.number().positive(),
  /** Restocking: copies moved per game minute, and the fill share below which a fixture needs refilling. Not in the workbook. */
  restock: z.object({ unitsPerMinute: z.number().positive(), belowShare: share }),
  /** Hired staff: each draws a checkout and a restock speed (1 = the owner) between these, and a name. Wages scale with the average of the two. Not in the workbook. */
  staff: z.object({ speedMin: z.number().positive(), speedMax: z.number().positive(), names: z.array(z.string().min(1)).min(1) }),
  /** How long a customer stands at a shelf, in game minutes (uniform). */
  browseMinutes: z.object({ min: z.number().nonnegative(), max: z.number().nonnegative() }),
}).refine((b) => b.hourCurve.length === b.closeHour - b.openHour, { message: 'hourCurve needs one value per opening hour' });
export type Balance = z.infer<typeof Balance>;

export const Distributor = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Game minutes from ordering to delivery while the shop is open. */
  leadTimeMinutes: z.number().int().nonnegative(),
  minOrder: z.number().int().positive(),
  discountTiers: z.array(z.object({ fromUnits: z.number().int().nonnegative(), discount: share })).min(1),
});
export type Distributor = z.infer<typeof Distributor>;

/** License tiers of a genre, in the order they are bought (each needs the one before). `genre` covers new and used books. */
export const TIER_IDS = ['genre', 'hits', 'premium'] as const;
export type TierId = (typeof TIER_IDS)[number];

export const Licenses = z.object({
  /** `cost` and `minLevel` of the genre tier are unused: its price and level come from the genre (see levels.json). */
  tiers: z.array(z.object({ id: z.enum(TIER_IDS), name: z.string().min(1), description: z.string(), cost: cents, minLevel: z.number().int().positive() })).length(TIER_IDS.length),
  /** Used copies: share of the new RRP they sell at, and of the new unit cost they cost. */
  usedRrpShare: z.number().positive().max(1),
  usedCostShare: z.number().positive().max(1),
}).refine((l) => l.tiers.every((t, i) => t.id === TIER_IDS[i]), { message: `tiers must be ${TIER_IDS.join(', ')} in that order` });
export type Licenses = z.infer<typeof Licenses>;

export const FurnitureItem = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['shelf', 'feature', 'till', 'decor']),
  w: z.number().int().positive(),
  h: z.number().int().positive(),
  price: cents,
  /** Books held per tile (shelves and feature tables). */
  capacityPerTile: z.number().int().nonnegative(),
  visibility: z.number().positive().optional(),
  maxCount: z.number().int().positive().optional(),
  /** The shop level it can be bought at. */
  minLevel: z.number().int().positive().default(1),
});
export type FurnitureItem = z.infer<typeof FurnitureItem>;

export const Furniture = z.object({
  /** Share of the price refunded when furniture is sold back. */
  sellBackShare: share,
  items: z.array(FurnitureItem).min(1),
});
export type Furniture = z.infer<typeof Furniture>;

export const HitTitle = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  author: z.string().min(1),
  genre: z.string().min(1),
  /** The license tier needed to order it: `hits` for ordinary hits, `premium` for collector editions. */
  tier: z.enum(['hits', 'premium']).default('hits'),
  /** Multiplies how much a segment asks for this title (default 1). */
  segmentAffinity: z.record(SegmentId, z.number().nonnegative()).optional(),
  rrp: cents,
  cost: cents,
  hype: z.object({
    startDay: z.number().int().positive(),
    peakDay: z.number().int().positive(),
    peak: z.number().positive(),
    decayPerDay: z.number().nonnegative(),
    tail: z.number().nonnegative(),
  }),
});
export type HitTitle = z.infer<typeof HitTitle>;

/** Shop levels, from level 1 up: the sales (in dollars, 1 XP each) each needs, and what a genre license of that level costs. */
export const Levels = z.object({
  /** The level at which an assistant can be hired. */
  assistantLevel: z.number().int().positive(),
  levels: z.array(z.object({ xp: z.number().int().nonnegative(), genreLicenseCents: cents.optional() })).min(1),
}).refine((l) => l.levels[0]!.xp === 0 && l.levels.every((x, i) => i === 0 || x.xp > l.levels[i - 1]!.xp), { message: 'level 1 needs 0 xp, and each level more than the one before' });
export type Levels = z.infer<typeof Levels>;

/** A bay of the warehouse the player can open up. Its rows overwrite a rectangle of the layout (the old wall included). */
export const Expansion = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  cost: cents,
  /** Expansion ids that must be bought first. */
  requires: z.array(z.string()),
  /** Extra footfall as a fraction of the base rate (0.15 = +15%). */
  footfallBonus: z.number().nonnegative(),
  rentPerWeekCents: cents,
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  rows: z.array(z.string()).min(1),
}).refine((e) => e.rows.every((r) => r.length === e.rows[0]!.length), { message: 'all rows must be the same width' });
export type Expansion = z.infer<typeof Expansion>;

export const StoreLayout = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  footfallPerHour: z.number().positive(),
  segmentMix: perSegment,
  legend: z.record(z.string().length(1), z.string()),
  rows: z.array(z.string()).min(3),
  expansions: z.array(Expansion).default([]),
}).refine((s) => s.rows.every((r) => r.length === s.rows[0]!.length), { message: 'all rows must be the same width' })
  .refine((s) => s.rows.join('').split('').every((ch) => ch in s.legend), { message: 'every tile character needs a legend entry' })
  .refine((s) => s.expansions.every((e) => e.rows.join('').split('').every((ch) => ch in s.legend)), { message: 'every expansion tile character needs a legend entry' })
  .refine((s) => s.expansions.every((e) => e.x + e.rows[0]!.length <= s.rows[0]!.length && e.y + e.rows.length <= s.rows.length), { message: 'an expansion reaches outside the layout' })
  .refine((s) => s.expansions.every((e) => e.requires.every((r) => r !== e.id && s.expansions.some((x) => x.id === r))), { message: 'an expansion requires an unknown id' });
export type StoreLayout = z.infer<typeof StoreLayout>;

/** One scenario of the campaign: a city on the world map and what is played there. */
export const Scenario = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  name: z.string().min(1),
  city: z.string().min(1),
  country: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  /** Where the pin is drawn, as a shift (in map units, 1200 wide) from the true spot, so crowded cities (Europe) do not overlap. A leader line joins them. */
  pin: z.object({ dx: z.number(), dy: z.number() }).default({ dx: 0, dy: 0 }),
  /** Which side of its pin the map label goes: north, south, east or west. */
  labelSide: z.enum(['n', 's', 'e', 'w']),
  teaches: z.string().min(1),
  blurb: z.string().min(1),
  /** What earns 1, 2 and 3 stars, as shown on the briefing card. */
  stars: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  unlocks: z.array(z.string().min(1)),
  /** How the stars are earned, for the sim to check; null while the scenario is not built. Only sales goals exist so far. */
  goal: z.object({
    kind: z.literal('sales'),
    /** Judged when this many weeks of trading have closed. */
    weeks: z.number().int().positive(),
    /** Total sales (money taken at the till) for 1, 2 and 3 stars. */
    targetsCents: z.tuple([z.number().int().positive(), z.number().int().positive(), z.number().int().positive()]),
  }).nullable().default(null),
  /** The store layout file it is played in (see load.ts), or null while the scenario is not built yet ("Coming soon"). */
  store: z.string().min(1).nullable(),
  release: z.enum(['launch', 'update1', 'update2']),
  /** Part of the free web version. */
  freeWeb: z.boolean(),
});
export type Scenario = z.infer<typeof Scenario>;

export const Campaign = z.object({ scenarios: z.array(Scenario).length(10) })
  .refine((c) => new Set(c.scenarios.map((x) => x.id)).size === c.scenarios.length, { message: 'scenario ids must be unique' })
  .refine((c) => new Set(c.scenarios.map((x) => x.city)).size === c.scenarios.length, { message: 'each scenario needs its own city' })
  .refine((c) => c.scenarios.every((x) => x.store === null || x.goal !== null), { message: 'a playable scenario needs a goal' })
  .refine((c) => c.scenarios.every((x) => x.goal === null || (x.goal.targetsCents[0] < x.goal.targetsCents[1] && x.goal.targetsCents[1] < x.goal.targetsCents[2])), { message: 'star targets must rise' });
export type Campaign = z.infer<typeof Campaign>;

export interface Content {
  genres: Genre[];
  segments: Segment[];
  balance: Balance;
  distributors: Distributor[];
  hits: HitTitle[];
  furniture: Furniture;
  licenses: Licenses;
  levels: Levels;
  /** The store of the scenario being played. */
  store: StoreLayout;
  /** The scenario being played, and the whole campaign (for the world map). */
  scenario: Scenario;
  campaign: Scenario[];
  hash: string;
}
