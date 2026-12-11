import { sha256 } from './sha256';
import { z } from 'zod';
import categories from '../../content/categories.json';
import segments from '../../content/segments.json';
import balance from '../../content/balance.json';
import distributors from '../../content/distributors.json';
import hits from '../../content/hits.m0.json';
import store from '../../content/stores/m0-shop.json';
import { Balance, Category, type Content, Distributor, HitTitle, Segment, StoreLayout } from './schemas';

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

export function loadContent(): Content {
  const problems: string[] = [];
  const c = {
    categories: parse('categories.json', z.array(Category), categories, problems),
    segments: parse('segments.json', z.array(Segment), segments, problems),
    balance: parse('balance.json', Balance, balance, problems),
    distributors: parse('distributors.json', z.array(Distributor), distributors, problems),
    hits: parse('hits.m0.json', z.array(HitTitle), hits, problems),
    store: parse('stores/m0-shop.json', StoreLayout, store, problems),
  };
  if (problems.length === 0) {
    const catIds = new Set(c.categories.map((x) => x.id));
    for (const h of c.hits) if (!catIds.has(h.category)) problems.push(`hits.m0.json: ${h.id}: unknown category "${h.category}"`);
    for (const v of Object.values(c.store.legend)) {
      const [kind, cat] = v.split(':');
      if (kind === 'shelf' && (!cat || !catIds.has(cat))) problems.push(`stores/m0-shop.json: legend "${v}": unknown category`);
    }
    const mix = Object.values(c.store.segmentMix).reduce((a, b) => a + b, 0);
    if (Math.abs(mix - 1) > 1e-6) problems.push(`stores/m0-shop.json: segmentMix sums to ${mix}, not 1`);
  }
  if (problems.length > 0) throw new ContentError(problems);
  const hash = sha256(JSON.stringify([categories, segments, balance, distributors, hits, store]));
  return { ...c, hash };
}
