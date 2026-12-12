import type { Content } from '../content/schemas';
import type { Command } from './commands';

/** Books of each genre in the opening order. */
const STOCK_PER_GENRE = 120;

/** What the ready-made shop has to spend. It is a fixture for tests and the bot, so it does not follow the player's starting cash. */
export const STARTER_CASH_CENTS = 1_151_500;

const PLACEMENTS: { type: string; x: number; y: number; genre?: string }[] = [
  { type: 'shelf-2', x: 12, y: 6, genre: 'crime' },
  { type: 'shelf-2', x: 15, y: 6, genre: 'romance' },
  { type: 'shelf-2', x: 18, y: 6, genre: 'thriller' },
  { type: 'shelf-2', x: 21, y: 6, genre: 'crime' },
  { type: 'shelf-2', x: 12, y: 12, genre: 'romance' },
  { type: 'shelf-2', x: 14, y: 9, genre: 'thriller' },
  { type: 'feature-1', x: 17, y: 9 },
  { type: 'plant', x: 13, y: 9 },
  { type: 'plant', x: 22, y: 9 },
  { type: 'till', x: 20, y: 12 },
];

/**
 * A ready-made shop as ordinary commands: the level 1 genre licenses it shelves, furniture and
 * an opening order. Only tests and the bot use it; players always start from an empty shop.
 */
export function starterCommands(c: Content): Command[] {
  const genres = [...new Set(PLACEMENTS.flatMap((p) => (p.genre ? [p.genre] : [])))];
  const cmds: Command[] = genres.map((genre) => ({ t: 'buyLicense', genre, tier: 'genre' }));
  for (const p of PLACEMENTS) cmds.push({ t: 'place', ...p, rot: 0 });
  const dist = c.distributors[0]!;
  for (const genre of genres) cmds.push({ t: 'placeOrder', genre, units: STOCK_PER_GENRE, distributorId: dist.id });
  return cmds;
}
