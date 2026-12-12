/**
 * Headless runner (M0 spec §10):
 *   npm run sim -- --seed 1 --days 28 --csv out.csv [--policy average|none] [--markup 0.1]
 *   npm run sim -- --seeds 20     summary averaged over seeds 1..20, to compare with the workbook
 * Prints one line per day; --csv also writes the rows (plus a column per hour) to a file.
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadContent } from '../src/content/load';
import { createStarterSim, enqueue, hashState, step } from '../src/sim';
import { LOST_REASONS, type DayStats } from '../src/sim/state';
import { TICKS_PER_MINUTE, ticksPerDay, weekday } from '../src/sim/time';
import { botDayEnd, botSetup, botTick, type Policy } from './bot';

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '1' },
    seeds: { type: 'string' },
    days: { type: 'string', default: '28' },
    csv: { type: 'string' },
    policy: { type: 'string', default: 'average' },
    markup: { type: 'string', default: '0' },
    hire: { type: 'string', default: '5' },
  },
});

const policy = values.policy as Policy;
if (policy !== 'average' && policy !== 'none') throw new Error(`unknown --policy ${values.policy}`);
const markup = Number(values.markup);
const content = loadContent();
const b = content.balance;
const days = Number(values.days);
const perDay = ticksPerDay(b);

function runSeed(seed: number) {
  const sim = createStarterSim(content, seed);
  for (const cmd of botSetup(content, markup)) enqueue(sim, cmd);
  for (let d = 0; d < days; d++) {
    // The bot looks round every ten game minutes, to switch jobs while it works alone.
    for (let t = 0; t < perDay; t += 10 * TICKS_PER_MINUTE) {
      for (const cmd of botTick(sim.state, content)) enqueue(sim, cmd);
      step(sim, Math.min(10 * TICKS_PER_MINUTE, perDay - t));
    }
    const st = sim.state.history[sim.state.history.length - 1]!;
    for (const cmd of botDayEnd(policy, sim.state, content, st, Number(values.hire))) enqueue(sim, cmd);
    enqueue(sim, { t: 'continueDay' });
  }
  step(sim, 0); // apply the last day's commands
  return sim;
}

const lostTotal = (d: DayStats) => LOST_REASONS.reduce((a, r) => a + Object.values(d.lost[r]).reduce((x, y) => x + y, 0), 0);
const profitOf = (d: DayStats) => d.revenue - d.cogs - d.wages - d.rent - d.utilities;
const $ = (cents: number) => (cents / 100).toFixed(2);

if (values.seeds) {
  const n = Number(values.seeds);
  const t = { impulse: 0, hits: 0, visitors: 0, units: 0, revenue: 0, cogs: 0, costs: 0, lost: 0 };
  for (let seed = 1; seed <= n; seed++) {
    for (const d of runSeed(seed).state.history) {
      t.visitors += d.visitors; t.impulse += d.impulseUnits; t.units += d.unitsSold; t.revenue += d.revenue; t.cogs += d.cogs;
      t.costs += d.wages + d.rent + d.utilities;
      t.lost += lostTotal(d);
    }
  }
  const avg = (x: number) => x / n;
  console.log(`${n} seeds · ${days} days · policy ${policy} · markup ${markup} · content ${content.hash.slice(0, 8)}`);
  console.log(`visitors ${avg(t.visitors).toFixed(0)} · books ${avg(t.units).toFixed(0)} (${(t.units / t.visitors).toFixed(3)} per visitor, impulse ${(t.impulse / t.visitors).toFixed(3)}) · lost sales ${avg(t.lost).toFixed(0)}`);
  console.log(`revenue $${$(avg(t.revenue))} · cost of books $${$(avg(t.cogs))} · running costs $${$(avg(t.costs))} · profit $${$(avg(t.revenue - t.cogs - t.costs))}`);
  process.exit(0);
}

const sim = runSeed(Number(values.seed));
const hourCols = Array.from({ length: b.closeHour - b.openHour }, (_, i) => `h${String(b.openHour + i).padStart(2, '0')}`);
const header = ['day', 'weekday', 'visitors', 'peak', 'avgVisitMin', 'buyers', 'units', 'unitsPerVisitor', 'avgWaitMin', 'revenue', 'cogs', 'wages', 'rent', 'utilities', 'profit', ...LOST_REASONS.map((r) => `lost_${r}`)];
const rows: (string | number)[][] = [];
const hourly: number[][] = [];

for (const st of sim.state.history) {
  const avgVisit = st.departed ? (st.visitTicks / st.departed / TICKS_PER_MINUTE).toFixed(1) : '0';
  const avgWait = st.served ? (st.queueTicks / st.served / TICKS_PER_MINUTE).toFixed(1) : '0';
  hourly.push(st.visitorsByHour);
  rows.push([
    st.day, weekday(st.day), st.visitors, st.peakInStore, avgVisit, st.buyers, st.unitsSold,
    (st.unitsSold / Math.max(1, st.visitors)).toFixed(2), avgWait,
    $(st.revenue), $(st.cogs), $(st.wages), $(st.rent), $(st.utilities), $(profitOf(st)),
    ...LOST_REASONS.map((r) => Object.values(st.lost[r]).reduce((a, n) => a + n, 0)),
  ]);
}

console.log(`seed ${values.seed} · policy ${policy} · markup ${markup} · content ${content.hash.slice(0, 8)} · ${days} days`);
console.log(header.join('\t'));
for (const r of rows) console.log(r.join('\t'));
const total = sim.state.history.reduce((a, d) => a + profitOf(d), 0);
console.log(`\nprofit over ${days} days $${$(total)} · cash $${$(sim.state.cash)}`);

const avgByHour = hourCols.map((_, i) => (hourly.reduce((a, h) => a + (h[i] ?? 0), 0) / Math.max(1, hourly.length)).toFixed(1));
console.log(`visitors per hour, average over ${hourly.length} days`);
console.log(hourCols.join('\t'));
console.log(avgByHour.join('\t'));
console.log(`final state hash ${hashState(sim.state)}`);

if (values.csv) {
  const csv = [[...header, ...hourCols], ...rows.map((r, i) => [...r, ...hourly[i]!])];
  writeFileSync(values.csv, csv.map((r) => r.join(',')).join('\n') + '\n');
  console.log(`wrote ${values.csv}`);
}
