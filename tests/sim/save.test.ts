import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/load';
import { createSim, enqueue, flushCommands, hashState, replaySave, saveOf, step } from '../../src/sim';
import { starterCommands } from '../../src/sim/starter';
import { ticksPerDay } from '../../src/sim/time';

const content = loadContent();

describe('saved games', () => {
  it('replaying a save rebuilds exactly the same game', () => {
    const sim = createSim(content, 21);
    for (const cmd of starterCommands(content)) enqueue(sim, cmd);
    enqueue(sim, { t: 'debug', op: 'addXp', value: content.levels.levels[content.levels.assistantLevel - 1]!.xp });
    enqueue(sim, { t: 'continueDay' });
    flushCommands(sim);
    // Play like the worker: batches of ticks with commands landing between them.
    step(sim, 700);
    enqueue(sim, { t: 'setMarkup', genre: 'crime', markup: 0.2 });
    enqueue(sim, { t: 'rollCandidates' });
    flushCommands(sim);
    step(sim, 400);
    enqueue(sim, { t: 'hire', candidateId: sim.state.candidates[0]!.id });
    flushCommands(sim);
    step(sim, ticksPerDay(content.balance)); // runs into the day end and stops there
    expect(sim.state.awaitingContinue).toBe(true);
    enqueue(sim, { t: 'continueDay' });
    flushCommands(sim);
    step(sim, 333);

    const save = JSON.parse(JSON.stringify(saveOf(sim)));
    const again = replaySave(content, save);
    expect(again.state.tick).toBe(sim.state.tick);
    expect(hashState(again.state)).toBe(hashState(sim.state));
    // And the two carry on identically.
    step(sim, 500);
    step(again, 500);
    expect(hashState(again.state)).toBe(hashState(sim.state));
  });
});
