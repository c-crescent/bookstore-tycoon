import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createStarterSim, enqueue, flushCommands, hashState, replaySave, saveOf, step } from '../../src/sim';
import { dayProfit, evaluateGoal, starsFor, totalProfit } from '../../src/sim/goals';
import { canEnter, cityState, emptyProgress, isUnlocked, nextScenario, parseProgress, recordResult, skipScenario } from '../../src/sim/progress';
import { ticksPerDay } from '../../src/sim/time';
import { uiSnapshot } from '../../src/sim/snapshot';
import type { DayStats } from '../../src/sim/state';

const content = loadContent();
const goal = content.scenario.goal!;

const fakeDay = (profit: number): DayStats => ({ ...createStarterSim(content, 1).state.dayStats, revenue: profit, cogs: 0, wages: 0, rent: 0, utilities: 0 });

describe('London goal: profit in four weeks', () => {
  it('is $3,000 / $4,500 / $6,500 over 4 weeks', () => {
    expect(goal).toEqual({ kind: 'profit', weeks: 4, targetsCents: [300000, 450000, 650000] });
  });

  it('counts stars by targets reached, including exactly on a target', () => {
    const t = goal.targetsCents;
    expect([-5, 0, 299999].map((p) => starsFor(p, t))).toEqual([0, 0, 0]);
    expect([300000, 449999, 450000, 649999, 650000, 9e9].map((p) => starsFor(p, t))).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it('is judged once the 28th day closes, not before, and never again', () => {
    const sim = createStarterSim(content, 5);
    const days = (n: number) => { for (let i = 0; i < n; i++) { step(sim, ticksPerDay(content.balance)); enqueue(sim, { t: 'continueDay' }); flushCommands(sim); } };
    days(27);
    expect(sim.state.history).toHaveLength(27);
    expect(sim.state.result).toBeNull();
    step(sim, ticksPerDay(content.balance));
    expect(sim.state.history).toHaveLength(28);
    const r = sim.state.result!;
    expect(r).not.toBeNull();
    expect(r.profit).toBe(totalProfit(sim.state));
    expect(r.stars).toBe(starsFor(r.profit, goal.targetsCents));
    expect(r.day).toBe(28);
    // Playing on does not change the verdict.
    enqueue(sim, { t: 'continueDay' }); flushCommands(sim);
    days(3);
    expect(sim.state.result).toEqual(r);
    // The snapshot shows progress and the result.
    const snap = uiSnapshot(sim.state, content);
    expect(snap.goal).toMatchObject({ weeks: 4, daysTotal: 28, daysDone: 31 });
    expect(snap.result).toEqual(r);
  });

  it('judges from the history, so a rich shop gets 3 stars and a broke one none', () => {
    const rich = createStarterSim(content, 6);
    rich.state.history = Array.from({ length: 28 }, () => fakeDay(25000));
    expect(dayProfit(rich.state.history[0]!)).toBe(25000);
    expect(evaluateGoal(rich.state, content)).toMatchObject({ stars: 3, profit: 700000 });
    const poor = createStarterSim(content, 6);
    poor.state.history = Array.from({ length: 28 }, () => fakeDay(1000));
    expect(evaluateGoal(poor.state, content)).toMatchObject({ stars: 0 });
  });

  it('replays to the same result from a save', () => {
    const sim = createStarterSim(content, 7);
    for (let i = 0; i < 28; i++) { step(sim, ticksPerDay(content.balance)); enqueue(sim, { t: 'continueDay' }); flushCommands(sim); }
    expect(sim.state.result).not.toBeNull();
    const again = replaySave(content, JSON.parse(JSON.stringify(saveOf(sim))));
    expect(hashState(again.state)).toBe(hashState(sim.state));
    expect(again.state.result).toEqual(sim.state.result);
  });
});

describe('campaign progress', () => {
  const camp = content.campaign;

  it('starts with only the first scenario open and unlocks them in order', () => {
    let p = emptyProgress();
    expect(camp.map((s) => isUnlocked(camp, p, s.id))).toEqual([true, ...Array(9).fill(false)]);
    expect(nextScenario(camp, p)?.id).toBe('london');
    p = recordResult(camp, p, 'london', 0);
    expect(isUnlocked(camp, p, 'paris')).toBe(false); // missed the goal: still locked
    expect(p.best.london).toBe(0);
    p = recordResult(camp, p, 'london', 2);
    expect(isUnlocked(camp, p, 'paris')).toBe(true);
    expect(isUnlocked(camp, p, 'new-york')).toBe(false);
    expect(nextScenario(camp, p)?.id).toBe('paris');
    p = recordResult(camp, p, 'paris', 1);
    expect(p.unlocks).toContain('Recruitment agency');
    expect(isUnlocked(camp, p, 'new-york')).toBe(true);
  });

  it('keeps the best stars and never loses a clear', () => {
    let p = recordResult(camp, emptyProgress(), 'london', 3);
    p = recordResult(camp, p, 'london', 1);
    p = recordResult(camp, p, 'london', 0);
    expect(p.best.london).toBe(3);
    expect(p.cleared).toEqual(['london']);
  });

  it('skipping clears a scenario with no stars and grants its unlocks', () => {
    const p = skipScenario(camp, emptyProgress(), 'london');
    expect(p.cleared).toEqual(['london']);
    expect(p.best.london).toBe(0);
    expect(isUnlocked(camp, p, 'paris')).toBe(true);
    expect(recordResult(camp, p, 'nowhere', 3)).toBe(p);
  });

  it('reads stored progress defensively', () => {
    const good = recordResult(camp, recordResult(camp, emptyProgress(), 'london', 2), 'paris', 3);
    expect(parseProgress(JSON.parse(JSON.stringify(good)), camp)).toEqual(good);
    for (const bad of [null, 'x', 7, [], {}, { v: 2 }]) expect(parseProgress(bad, camp)).toEqual(emptyProgress());
    // Unknown ids, bad stars, junk unlocks are dropped; a gap cannot clear later scenarios.
    const hostile = parseProgress({ v: 1, best: { london: 9, paris: 2, atlantis: 3, __proto__: 1 }, cleared: ['rome', 'london', 7], unlocks: ['Hacked', 'Recruitment agency', 4] }, camp);
    expect(hostile.best).toEqual({ paris: 2 });
    expect(hostile.cleared).toEqual(['london']); // rome is listed but paris..tokyo are not, so it is dropped
    expect(hostile.unlocks).toEqual(['Recruitment agency']);
    expect(parseProgress({ v: 1, cleared: ['london', 'berlin'] }, camp).cleared).toEqual(['london']);
  });
});

describe('what the world map shows for each city', () => {
  const camp = content.campaign;
  const state = (p: ReturnType<typeof emptyProgress>, id: string, openAll = false) => cityState(camp, p, id, openAll);

  it('starts with London ready and everything after it locked', () => {
    const p = emptyProgress();
    expect(camp.map((s) => state(p, s.id))).toEqual(['available', ...Array(9).fill('locked')]);
  });

  it('opens the next city when one is cleared; unbuilt cities are "soon", not playable', () => {
    const p = recordResult(camp, emptyProgress(), 'london', 1);
    expect(state(p, 'london')).toBe('cleared');
    expect(state(p, 'paris')).toBe('soon');
    expect(state(p, 'new-york')).toBe('locked');
    expect(canEnter(camp, p, 'london')).toBe(true);
    expect(canEnter(camp, p, 'paris')).toBe(false);
    expect(canEnter(camp, p, 'new-york')).toBe(false);
    expect(canEnter(camp, p, 'atlantis')).toBe(false);
  });

  it('the dev switch opens every city but still cannot enter unbuilt ones', () => {
    const p = emptyProgress();
    expect(camp.map((s) => state(p, s.id, true))).toEqual(['available', ...Array(9).fill('soon')]);
    expect(camp.some((s) => canEnter(camp, p, s.id, true) && s.store === null)).toBe(false);
    expect(canEnter(camp, p, 'london', true)).toBe(true);
  });

  it('skipping the tutorial clears London without stars', () => {
    const p = skipScenario(camp, emptyProgress(), 'london');
    expect(state(p, 'london')).toBe('cleared');
    expect(state(p, 'paris')).toBe('soon');
  });
});
