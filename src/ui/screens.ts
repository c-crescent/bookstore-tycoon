import { canEnter } from '../sim/progress';
import { CAMPAIGN } from './campaign';
import { simClient } from './simClient';
import { useGame } from './store';

/** The scenario whose game is loaded, once the player has started it (named it). */
export const liveScenario = (): string | null => {
  const snap = useGame.getState().snap;
  return snap?.named ? snap.scenario.id : null;
};

/** From the game to the world map. The game stops while you are away, and is saved so it can be continued. */
export function openMap(): void {
  const snap = useGame.getState().snap;
  if (snap && snap.speed !== 0) simClient.send({ t: 'setSpeed', speed: 0 });
  // Only a game the player has started is worth keeping: a fresh one must never overwrite a saved game.
  if (snap?.named) simClient.save();
  useGame.setState({ screen: 'map', mapSelected: null });
}

/** From the map into a scenario: carries on with the loaded game if it is that scenario's, else loads its save or starts it. */
export function enterScenario(id: string): void {
  const g = useGame.getState();
  if (!canEnter(CAMPAIGN, g.progress, id, g.devOpenAll)) return;
  const snap = useGame.getState().snap;
  if (snap?.scenario.id !== id) simClient.open(id);
  useGame.setState({ screen: 'game', mapSelected: null });
}

/** Back to the game that is loaded (the map's "Back to the shop"). */
export function enterGame(): void {
  useGame.setState({ screen: 'game', mapSelected: null });
}
