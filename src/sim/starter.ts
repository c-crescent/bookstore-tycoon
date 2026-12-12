import type { Content } from '../content/schemas';
import type { Command } from './commands';

/** Books of each category in the opening order. */
const STOCK_PER_CATEGORY = 150;

const PLACEMENTS: { type: string; x: number; y: number; category?: string }[] = [
  { type: 'shelf-3', x: 12, y: 6, category: 'fiction' },
  { type: 'shelf-3', x: 15, y: 6, category: 'nonfiction' },
  { type: 'shelf-3', x: 18, y: 6, category: 'kids' },
  { type: 'shelf-3', x: 21, y: 6, category: 'comics' },
  { type: 'shelf-3', x: 12, y: 12, category: 'fiction' },
  { type: 'feature-2', x: 16, y: 9 },
  { type: 'plant', x: 13, y: 9 },
  { type: 'plant', x: 22, y: 9 },
  { type: 'till', x: 20, y: 12 },
];

/**
 * A ready-made shop as ordinary commands: used and basic licenses for every category, furniture
 * and an opening order. Only tests and the bot use it; players always start from an empty shop.
 */
export function starterCommands(c: Content): Command[] {
  const cmds: Command[] = [];
  for (const cat of c.categories) {
    cmds.push({ t: 'buyLicense', category: cat.id, tier: 'used' }, { t: 'buyLicense', category: cat.id, tier: 'basic' });
  }
  for (const p of PLACEMENTS) cmds.push({ t: 'place', ...p, rot: 0 });
  const dist = c.distributors[0]!;
  if (STOCK_PER_CATEGORY >= dist.minOrder) for (const cat of c.categories) cmds.push({ t: 'placeOrder', category: cat.id, units: STOCK_PER_CATEGORY, distributorId: dist.id });
  return cmds;
}
