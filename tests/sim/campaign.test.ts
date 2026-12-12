import { describe, expect, it } from 'vitest';
import { ContentError, FIRST_SCENARIO, loadContent } from '../../src/content/load';
import { createSim, replaySave, saveOf, step } from '../../src/sim';
import { parseSave } from '../../src/sim/sanitize';

describe('campaign', () => {
  const c = loadContent();

  it('has ten scenarios in order, one city each, with sane coordinates', () => {
    expect(c.campaign.map((x) => x.city)).toEqual(['London', 'Paris', 'New York', 'Berlin', 'Istanbul', 'Sydney', 'Tokyo', 'Rome', 'Dubai', 'Hong Kong']);
    expect(new Set(c.campaign.map((x) => x.id)).size).toBe(10);
    for (const s of c.campaign) {
      expect(Math.abs(s.lat), s.id).toBeLessThanOrEqual(90);
      expect(Math.abs(s.lon), s.id).toBeLessThanOrEqual(180);
      expect(s.stars, s.id).toHaveLength(3);
    }
  });

  it('follows the release plan: 8 at launch, then one update each; only the first three are in the free version', () => {
    expect(c.campaign.map((x) => x.release)).toEqual([...Array(8).fill('launch'), 'update1', 'update2']);
    expect(c.campaign.filter((x) => x.freeWeb).map((x) => x.id)).toEqual(['london', 'paris', 'new-york']);
  });

  it('plays London now; the rest are not built, and asking for one says so', () => {
    expect(c.scenario.id).toBe(FIRST_SCENARIO);
    expect(c.campaign.filter((x) => x.store !== null).map((x) => x.id)).toEqual(['london']);
    expect(() => loadContent('paris')).toThrow(ContentError);
    expect(() => loadContent('paris')).toThrow(/not built yet/);
    expect(() => loadContent('atlantis')).toThrow(/unknown scenario/);
  });

  it('saves remember their scenario, and an old save without one still reads', () => {
    const sim = createSim(c, 3);
    step(sim, 10);
    const save = JSON.parse(JSON.stringify(saveOf(sim)));
    expect(save.scenario).toBe('london');
    expect(parseSave(save)).not.toBeNull();
    const old = { ...save };
    delete old.scenario;
    expect(parseSave(old)).not.toBeNull();
    expect(parseSave({ ...save, scenario: 'Bad Name!' })).toBeNull();
    expect(replaySave(c, old).state.tick).toBe(sim.state.tick);
  });
});
