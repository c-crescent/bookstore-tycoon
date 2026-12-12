import type { Content } from '../content/schemas';
import { discountedUnitCost } from './formulas';
import type { Command } from './commands';

/**
 * The old pre-built shop as commands: used and basic licenses for every category, the
 * furniture in `store.starter` and an opening order. It is the "suggested layout" button,
 * and what tests and the bot start from (they then send `continueDay`).
 */
export function starterCommands(c: Content): Command[] {
  const cmds: Command[] = [];
  for (const cat of c.categories) {
    cmds.push({ t: 'buyLicense', category: cat.id, tier: 'used' }, { t: 'buyLicense', category: cat.id, tier: 'basic' });
  }
  for (const p of c.store.starter.placements) cmds.push({ t: 'place', type: p.type, x: p.x, y: p.y, rot: p.rot, category: p.category });
  const dist = c.distributors[0]!;
  const units = c.store.starter.stockPerCategory;
  if (units >= dist.minOrder) for (const cat of c.categories) cmds.push({ t: 'placeOrder', category: cat.id, units, distributorId: dist.id });
  return cmds;
}

/** What the suggested layout costs: furniture, licenses and stock. */
export function starterCost(c: Content): number {
  const dist = c.distributors[0]!;
  const furniture = c.store.starter.placements.reduce((a, p) => a + (c.furniture.items.find((x) => x.id === p.type)?.price ?? 0), 0);
  const licenses = c.categories.length * (c.licenses.tiers[0]!.cost + c.licenses.tiers[1]!.cost);
  const stock = c.categories.reduce((a, cat) => a + discountedUnitCost(cat.cost, c.store.starter.stockPerCategory, dist.discountTiers) * c.store.starter.stockPerCategory, 0);
  return furniture + licenses + stock;
}
