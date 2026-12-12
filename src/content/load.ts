import { sha256 } from './sha256';
import { z } from 'zod';
import genres from '../../content/genres.json';
import segments from '../../content/segments.json';
import balance from '../../content/balance.json';
import distributors from '../../content/distributors.json';
import hits from '../../content/hits.m0.json';
import furniture from '../../content/furniture.json';
import licenses from '../../content/licenses.json';
import levels from '../../content/levels.json';
import campaign from '../../content/campaign.json';
import m0Shop from '../../content/stores/m0-shop.json';
import { Balance, Campaign, Genre, type Content, Distributor, Furniture, HitTitle, Levels, Licenses, Segment, StoreLayout } from './schemas';

/** Thrown with every problem found, so the error panel can list them all at once. */
export class ContentError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid content:\n${problems.join('\n')}`);
  }
}

function parse<T>(file: string, schema: z.ZodType<T>, data: unknown, problems: string[]): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    for (const issue of r.error.issues) problems.push(`${file}: ${issue.path.join('.') || '(root)'}: ${issue.message}`);
  }
  return r.data as T;
}

/** FNV-1a: a cheap fingerprint for the state hash (spec §12.3). The content hash uses SHA-256. */
export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** The store layout files scenarios can name. */
const STORES: Record<string, unknown> = { 'm0-shop': m0Shop };

/** The scenario a game starts in unless told otherwise. */
export const FIRST_SCENARIO = 'london';

/** Loads the game data for one scenario (default: the first). Throws ContentError listing every problem. */
export function loadContent(scenarioId: string = FIRST_SCENARIO): Content {
  const problems: string[] = [];
  const camp = parse('campaign.json', Campaign, campaign, problems);
  const scenario = camp?.scenarios.find((x) => x.id === scenarioId);
  if (camp && !scenario) problems.push(`campaign.json: unknown scenario "${scenarioId}"`);
  if (camp) for (const x of camp.scenarios) if (x.store !== null && !(x.store in STORES)) problems.push(`campaign.json: ${x.id}: unknown store "${x.store}"`);
  if (scenario && scenario.store === null) problems.push(`campaign.json: ${scenario.id} is not built yet`);
  const store = scenario?.store != null ? STORES[scenario.store] : m0Shop;
  const c = {
    genres: parse('genres.json', z.array(Genre), genres, problems),
    segments: parse('segments.json', z.array(Segment), segments, problems),
    balance: parse('balance.json', Balance, balance, problems),
    distributors: parse('distributors.json', z.array(Distributor), distributors, problems),
    hits: parse('hits.m0.json', z.array(HitTitle), hits, problems),
    furniture: parse('furniture.json', Furniture, furniture, problems),
    licenses: parse('licenses.json', Licenses, licenses, problems),
    levels: parse('levels.json', Levels, levels, problems),
    store: parse(`stores/${scenario?.store ?? 'm0-shop'}.json`, StoreLayout, store, problems),
  };
  if (problems.length === 0) {
    const genreIds = new Set(c.genres.map((x) => x.id));
    for (const h of c.hits) if (!genreIds.has(h.genre)) problems.push(`hits.m0.json: ${h.id}: unknown genre "${h.genre}"`);
    const top = c.levels.levels.length;
    for (const g of c.genres) if (c.levels.levels[g.level - 1]?.genreLicenseCents === undefined) problems.push(`genres.json: ${g.id}: levels.json has no level ${g.level} with a license price`);
    if (c.levels.assistantLevel > top) problems.push(`levels.json: there is no level ${c.levels.assistantLevel}`);
    for (const t of c.licenses.tiers) if (t.minLevel > top) problems.push(`licenses.json: ${t.id}: there is no level ${t.minLevel}`);
    for (const x of c.furniture.items) if (x.minLevel > top) problems.push(`furniture.json: ${x.id}: there is no level ${x.minLevel}`);
    const mix = Object.values(c.store.segmentMix).reduce((a, b) => a + b, 0);
    if (Math.abs(mix - 1) > 1e-6) problems.push(`stores/m0-shop.json: segmentMix sums to ${mix}, not 1`);
  }
  if (problems.length > 0) throw new ContentError(problems);
  const hash = sha256(JSON.stringify([genres, segments, balance, distributors, hits, furniture, licenses, levels, store]));
  return { ...c, scenario: scenario!, campaign: camp.scenarios, hash };
}
