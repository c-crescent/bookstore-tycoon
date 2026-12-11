import { z } from 'zod';

const segmentIds = ['students', 'families', 'commuters', 'bookworms', 'collectors', 'tourists'] as const;
export const SegmentId = z.enum(segmentIds);
export type SegmentId = z.infer<typeof SegmentId>;

const share = z.number().min(0).max(1);
const cents = z.number().int().nonnegative();
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const perSegment = z.object(Object.fromEntries(segmentIds.map((s) => [s, share])) as Record<SegmentId, typeof share>);

export const Category = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: hex,
  colorDark: hex,
  rrp: cents,
  cost: cents,
  shelfCapacity: z.number().int().positive(),
  segmentWeights: perSegment,
});
export type Category = z.infer<typeof Category>;

export const Segment = z.object({
  id: SegmentId,
  name: z.string().min(1),
  color: hex,
  tolerance: z.number().min(0).max(1),
  patienceMin: z.number().positive(),
});
export type Segment = z.infer<typeof Segment>;

export const Balance = z.object({
  openHour: z.number().int().min(0).max(23),
  closeHour: z.number().int().min(1).max(24),
  hourCurve: z.array(z.number().nonnegative()),
  weekdayFactor: z.array(z.number().nonnegative()).length(7),
  wantShares: z.object({ category: share, hit: share, browse: share }),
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
  reputation: z.object({ start: z.number().positive(), gainPerDay: z.number(), cap: z.number().positive() }),
  till: z.object({ baseSec: z.number().nonnegative(), perItemSec: z.number().nonnegative() }),
  /** Walking speed in tiles per game minute. 0.4 ≈ 2.4 tiles per real second at 1×, readable on screen. */
  walkTilesPerMinute: z.number().positive(),
  /** Restocking: copies moved per game minute, and the fill share below which a fixture needs refilling. Not in the workbook. */
  restock: z.object({ unitsPerMinute: z.number().positive(), belowShare: share }),
  /** How long a customer stands at a shelf, in game minutes (uniform). */
  browseMinutes: z.object({ min: z.number().nonnegative(), max: z.number().nonnegative() }),
}).refine((b) => b.hourCurve.length === b.closeHour - b.openHour, { message: 'hourCurve needs one value per opening hour' });
export type Balance = z.infer<typeof Balance>;

export const Distributor = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  leadTimeDays: z.number().int().nonnegative(),
  minOrder: z.number().int().positive(),
  discountTiers: z.array(z.object({ fromUnits: z.number().int().nonnegative(), discount: share })).min(1),
});
export type Distributor = z.infer<typeof Distributor>;

export const HitTitle = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  author: z.string().min(1),
  category: z.string().min(1),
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

export const StoreLayout = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  footfallPerHour: z.number().positive(),
  segmentMix: perSegment,
  legend: z.record(z.string().length(1), z.string()),
  rows: z.array(z.string()).min(3),
  feature: z.object({ capacity: z.number().int().positive(), visibility: z.number().positive() }),
  openingStockPerCategory: z.number().int().nonnegative(),
}).refine((s) => s.rows.every((r) => r.length === s.rows[0]!.length), { message: 'all rows must be the same width' })
  .refine((s) => s.rows.join('').split('').every((ch) => ch in s.legend), { message: 'every tile character needs a legend entry' });
export type StoreLayout = z.infer<typeof StoreLayout>;

export interface Content {
  categories: Category[];
  segments: Segment[];
  balance: Balance;
  distributors: Distributor[];
  hits: HitTitle[];
  store: StoreLayout;
  hash: string;
}
