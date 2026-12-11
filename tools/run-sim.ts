/**
 * Headless runner (M0 spec §10):
 *   npm run sim -- --seed 1 --days 28 --csv out.csv
 * Prints one line per day; --csv also writes the rows to a file.
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadContent } from '../src/content/load';
import { createSim, enqueue, hashState, step } from '../src/sim';
import { TICKS_PER_MINUTE, ticksPerDay, weekday } from '../src/sim/time';

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '1' },
    days: { type: 'string', default: '28' },
    csv: { type: 'string' },
  },
});

const content = loadContent();
const sim = createSim(content, Number(values.seed));
const days = Number(values.days);
const perDay = ticksPerDay(content.balance);

const b = content.balance;
const hourCols = Array.from({ length: b.closeHour - b.openHour }, (_, i) => `h${String(b.openHour + i).padStart(2, '0')}`);
const header = ['day', 'weekday', 'visitors', 'peak', 'avgVisitMin', 'buyers', 'units', 'revenue', 'cogs', 'wages', 'rent', 'utilities', 'profit', 'cash'];
const rows: (string | number)[][] = [];
const hourly: number[][] = [];
const $ = (cents: number) => (cents / 100).toFixed(2);

for (let d = 0; d < days; d++) {
  step(sim, perDay);
  const st = sim.state.history[sim.state.history.length - 1]!;
  const profit = st.revenue - st.cogs - st.wages - st.rent - st.utilities;
  const avgVisit = st.departed ? (st.visitTicks / st.departed / TICKS_PER_MINUTE).toFixed(1) : '0';
  hourly.push(st.visitorsByHour);
  rows.push([st.day, weekday(st.day), st.visitors, st.peakInStore, avgVisit, st.buyers, st.unitsSold, $(st.revenue), $(st.cogs), $(st.wages), $(st.rent), $(st.utilities), $(profit), $(sim.state.cash)]);
  enqueue(sim, { t: 'continueDay' });
}

console.log(`seed ${values.seed} · content ${content.hash} · ${days} days`);
console.log(header.join('\t'));
for (const r of rows) console.log(r.join('\t'));
const avgByHour = hourCols.map((_, i) => (hourly.reduce((a, h) => a + (h[i] ?? 0), 0) / Math.max(1, hourly.length)).toFixed(1));
console.log(`\nvisitors per hour, average over ${hourly.length} days`);
console.log(hourCols.join('\t'));
console.log(avgByHour.join('\t'));
console.log(`final state hash ${hashState(sim.state)}`);

if (values.csv) {
  const csv = [[...header, ...hourCols], ...rows.map((r, i) => [...r, ...hourly[i]!])];
  writeFileSync(values.csv, csv.map((r) => r.join(',')).join('\n') + '\n');
  console.log(`wrote ${values.csv}`);
}
