import type { Scenario } from '../content/schemas';

/** What the player has achieved across the campaign. Kept apart from game saves. */
export interface Progress {
  v: 1;
  /** Best stars per scenario id (0 = played to the end without reaching 1★). */
  best: Record<string, 0 | 1 | 2 | 3>;
  /** Scenarios that count as cleared: 1★ or better, or skipped (the tutorial's skip button). */
  cleared: string[];
  /** Content unlocked by clearing scenarios (availability, not power: §14.4 of the GDD). */
  unlocks: string[];
}

export const emptyProgress = (): Progress => ({ v: 1, best: {}, cleared: [], unlocks: [] });

const union = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))];

/** True if the scenario can be played: the first always, each other once the one before it is cleared. */
export function isUnlocked(campaign: Scenario[], p: Progress, id: string): boolean {
  const i = campaign.findIndex((s) => s.id === id);
  if (i < 0) return false;
  return i === 0 || p.cleared.includes(campaign[i - 1]!.id);
}

/** The first scenario not yet cleared (where the route ends), or null when all are. */
export function nextScenario(campaign: Scenario[], p: Progress): Scenario | null {
  return campaign.find((s) => !p.cleared.includes(s.id)) ?? null;
}

/** Records a finished scenario. Keeps the best stars; 1★ or more clears it and grants its unlocks. Returns a new Progress. */
export function recordResult(campaign: Scenario[], p: Progress, id: string, stars: 0 | 1 | 2 | 3): Progress {
  const sc = campaign.find((s) => s.id === id);
  if (!sc) return p;
  const best = Math.max(p.best[id] ?? 0, stars) as 0 | 1 | 2 | 3;
  const clears = best >= 1;
  return {
    v: 1,
    best: { ...p.best, [id]: best },
    cleared: clears ? union(p.cleared, [id]) : p.cleared,
    unlocks: clears ? union(p.unlocks, sc.unlocks) : p.unlocks,
  };
}

/** The tutorial's skip button: counts the scenario as cleared with no stars, and grants its unlocks. */
export function skipScenario(campaign: Scenario[], p: Progress, id: string): Progress {
  const sc = campaign.find((s) => s.id === id);
  if (!sc) return p;
  return { v: 1, best: { ...p.best, [id]: p.best[id] ?? 0 }, cleared: union(p.cleared, [id]), unlocks: union(p.unlocks, sc.unlocks) };
}

/** Rebuilds progress from something read back from storage: unknown scenarios are dropped, bad values ignored, and a scenario only stays cleared if the one before it is. */
export function parseProgress(raw: unknown, campaign: Scenario[]): Progress {
  const out = emptyProgress();
  if (typeof raw !== 'object' || raw === null || (raw as { v?: unknown }).v !== 1) return out;
  const r = raw as { best?: unknown; cleared?: unknown; unlocks?: unknown };
  const ids = new Set(campaign.map((s) => s.id));
  if (typeof r.best === 'object' && r.best !== null && !Array.isArray(r.best)) {
    for (const [id, v] of Object.entries(r.best)) if (ids.has(id) && (v === 0 || v === 1 || v === 2 || v === 3)) out.best[id] = v;
  }
  if (Array.isArray(r.cleared)) {
    const wanted = new Set(r.cleared.filter((x): x is string => typeof x === 'string'));
    // In campaign order, so a gap (a hand-edited save) cannot clear later scenarios.
    for (const s of campaign) { if (!wanted.has(s.id)) break; out.cleared.push(s.id); }
  }
  const known = new Set(campaign.flatMap((s) => s.unlocks));
  if (Array.isArray(r.unlocks)) out.unlocks = [...new Set(r.unlocks.filter((x): x is string => typeof x === 'string' && known.has(x)))];
  return out;
}

/** What a city looks like on the world map. */
export type CityState = 'locked' | 'available' | 'soon' | 'cleared';

/**
 * Cleared; or locked (the one before is not cleared); or open but not built yet ("soon"); or open and playable.
 * `openAll` is the dev switch that treats every city as unlocked.
 */
export function cityState(campaign: Scenario[], p: Progress, id: string, openAll = false): CityState {
  const sc = campaign.find((s) => s.id === id);
  if (!sc) return 'locked';
  if (p.cleared.includes(id)) return 'cleared';
  if (!openAll && !isUnlocked(campaign, p, id)) return 'locked';
  return sc.store === null ? 'soon' : 'available';
}

/** True if the scenario can be started now: built, and open (or cleared before). */
export function canEnter(campaign: Scenario[], p: Progress, id: string, openAll = false): boolean {
  const st = cityState(campaign, p, id, openAll);
  return st === 'available' || (st === 'cleared' && (campaign.find((s) => s.id === id)?.store ?? null) !== null);
}
