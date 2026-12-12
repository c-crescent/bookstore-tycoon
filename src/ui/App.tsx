import { OptionsMenu } from './OptionsMenu';
import { useEffect, useState } from 'react';
import { LOST_REASONS, type DayStats, type LostReason, type Speed } from '../sim/state';
import { TICKS_PER_MINUTE } from '../sim/time';
import { money, money0 } from './money';
import { dayProfit, daySpent } from '../sim/goals';
import { BuildPanel } from './BuildPanel';
import { rotateTool } from './build';
import { Floor } from './Floor';
import { LicensesPanel } from './LicensesPanel';
import { simClient } from './simClient';
import { OrderCell, PricingCells } from './StockControls';
import { WINDOW_ICONS } from './icons';
import { RUN_SPEEDS, speedForKey } from './timeKeys';
import { closeWindow, frontWindow, toggleWindow, useGame } from './store';
import { SHOWN_WINDOWS, windowForKey, type WindowId } from './windows';
import { parseSeed } from '../sim/sanitize';
import { CAMPAIGN } from './campaign';
import { Window } from './Window';
import { MapScreen } from './Metamap';
import { openMap } from './screens';
import { NamePrompt, NamesSection } from './NamePrompt';

const SPEEDS: Speed[] = [0, ...RUN_SPEEDS];

/** A globe: the world map button. */
const GLOBE_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" style={{ display: 'block' }}>
    <circle cx="10" cy="10" r="7" /><path d="M3 10h14M10 3c2.4 2 3.4 4.4 3.4 7s-1 5-3.4 7c-2.4-2-3.4-4.4-3.4-7s1-5 3.4-7Z" />
  </svg>
);

function TopBar() {
  const snap = useGame((s) => s.snap);
  const windows = useGame((s) => s.windows);
  // The speed Play goes back to: whatever it was before the pause.
  const lastSpeed = useGame((s) => s.lastSpeed);
  if (!snap) return null;
  const paused = snap.speed === 0;
  const tillCovered = snap.staff.some((x) => x.role === 'till');
  const newHit = snap.hits.some((h) => h.licensed && h.active && h.storage + h.onTable === 0);
  const badge = (id: WindowId) => (id === 'staff' && !tillCovered ? 'Nobody is on the till' : id === 'hits' && newHit ? 'A hit title is out and you hold no copies' : null);
  return (
    <header className="topbar">
      <div className="topleft">
        <strong className="storename" title={`${snap.storeName}, run by ${snap.playerName}`}>{snap.storeName}</strong>
        <strong>Day {snap.day} · {snap.weekday} · {snap.clock}</strong>
        <span>Cash {money0(snap.cash)}</span>
        <span title={snap.shop.xpNext === null ? `${snap.shop.xp} XP: the top level` : `${snap.shop.xp} of ${snap.shop.xpNext} XP (1 XP per $1 of sales)`}>
          Level {snap.shop.level}{' '}
          <progress className="xpbar" aria-label="XP to the next level" max={snap.shop.xpNext === null ? 1 : snap.shop.xpNext - snap.shop.xpFrom} value={snap.shop.xpNext === null ? 1 : snap.shop.xp - snap.shop.xpFrom} />
        </span>
        <span title={`Reputation ${snap.reputation.toFixed(1)} of 100. Sales raise it and missed sales lower it. Foot traffic: ${snap.reputationTraffic < 0 ? '−' : '+'}${Math.abs(Math.round(snap.reputationTraffic * 100))}% compared with a new shop.`}><span className="wide">Reputation </span>★ {Math.round(snap.reputation)}</span>
      </div>
      <span className="speeds">
        {SPEEDS.map((sp) => sp === 0 ? (
          // One button for both: it shows the action it will do (Pause while running, Play while paused).
          <button key={sp} aria-label={paused ? 'Play' : 'Pause'} aria-keyshortcuts="Space 2" title={paused ? `Play (${lastSpeed}×) (Space or 2)` : 'Pause (Space or 2)'} aria-pressed={paused} onClick={() => simClient.send({ t: 'setSpeed', speed: paused ? lastSpeed : 0 })}>
            {paused ? <PlayIcon /> : <PauseIcon />}
          </button>
        ) : (
          <button key={sp} aria-label={`${sp}× speed`} title={`${sp}× speed (1 slower, 3 faster)`} aria-pressed={snap.speed === sp} onClick={() => simClient.send({ t: 'setSpeed', speed: sp })}>
            {`${sp}×`}
          </button>
        ))}
      </span>
      <div className="topright">
        <button className="winbtn" aria-label="World map" aria-keyshortcuts="m" title="World map (M)" onClick={openMap}>{GLOBE_ICON}</button>
        <span className="winicons">
          {SHOWN_WINDOWS.map((w) => {
            const note = badge(w.id);
            return (
              <button key={w.id} className="winbtn" aria-label={w.title} aria-pressed={windows[w.id].open} aria-keyshortcuts={w.key}
                title={`${w.title} (${w.key === '`' ? '`' : w.key.toUpperCase()})${note ? ` · ${note}` : ''}`} onClick={() => toggleWindow(w.id)}>
                {WINDOW_ICONS[w.id]}
                {note && <i className="dot" aria-hidden="true" />}
              </button>
            );
          })}
        </span>
        <OptionsMenu />
      </div>
    </header>
  );
}

function StorePanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  return (
    <section className="panel">
      <NamesSection />
      <p>
        Open floor {snap.floorTiles} tiles · Footfall {snap.footfallBonus > 0 ? `+${Math.round(snap.footfallBonus * 100)}%` : 'as at the start'}
      </p>
      <p className="muted">You rent a small corner of a big warehouse. Open up more of it to fit more shelves, feature tables and customers. New shelves start empty, and each bay adds to the weekly rent.</p>
      <table className="t-store">
        <thead><tr><th>Upgrade</th><th>Cost</th><th>Footfall</th><th>Rent / week</th><th /></tr></thead>
        <tbody>
          {snap.expansions.map((e) => (
            <tr key={e.id}>
              <td><strong>{e.name}</strong><br /><span className="muted">{e.description}</span></td>
              <td>{money0(e.cost)}</td>
              <td>+{Math.round(e.footfallBonus * 100)}%</td>
              <td>+{money0(e.rentPerWeek)}</td>
              <td>
                {e.owned ? <span className="muted">Open</span> : (
                  <button disabled={e.block !== null} title={e.block ?? undefined} onClick={() => simClient.send({ t: 'expand', id: e.id })}>Open it</button>
                )}
                {!e.owned && e.block && <div className="warn">{e.block}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function StockPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const lines = snap.lines.filter((l) => l.licensed);
  return (
    <section className="panel">
      {lines.length === 0 ? (
        <p className="warn">You have no licenses yet, so there is nothing you may sell. Buy one in the Licenses tab.</p>
      ) : (
        <table className="t-stock">
          <thead><tr><th>Line</th><th>Shelf</th><th>Storage</th><th>Avg cost</th><th>Markup</th><th>Price</th><th>Order</th></tr></thead>
          <tbody>
            {lines.map((c) => (
              <tr key={c.id}>
                <td><span className="swatch" style={{ background: c.color }} />{c.name}</td>
                <td>{c.shelf}/{c.capacity}</td>
                <td>{c.storage}</td>
                <td>{money(c.avgCost)}</td>
                <PricingCells name={c.name} markup={c.markup} price={c.price} rrp={c.rrp} onMarkup={(m) => simClient.send({ t: 'setMarkup', genre: c.genre, grade: c.grade, markup: m })}
                  syncTitle="Use this markup on all stock" onSync={(m) => lines.forEach((l) => simClient.send({ t: 'setMarkup', genre: l.genre, grade: l.grade, markup: m }))} />
                <td><OrderCell name={c.name} unitCost={c.unitCost} min={snap.minOrder} onOrder={(n) => simClient.send({ t: 'placeOrder', genre: c.genre, grade: c.grade, units: n, distributorId: 'harbour-books' })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted">
        Ordered today: {snap.orderedToday} copies. Bulk discounts count everything ordered in a day:
        {' '}{snap.discountTiers.filter((t) => t.discount > 0).map((t) => `${Math.round(t.discount * 100)}% from ${t.fromUnits}`).join(', ')}.
      </p>
      {snap.orders.length > 0 && (
        <p className="muted">On order: {snap.orders.map((o) => `${o.units} ${o.label} (${o.arrives})`).join(', ')}</p>
      )}
      <p className="muted">Books on a shelf come from storage. A shelf only gets stocked if it holds a line you have a license for. Orders placed before the first opening arrive as the shop opens.</p>
    </section>
  );
}

function StaffPanel() {
  const snap = useGame((s) => s.snap);
  const [hiring, setHiring] = useState(false);
  if (!snap) return null;
  const tillCovered = snap.staff.some((x) => x.role === 'till');
  return (
    <section className="panel">
      <table className="t-staff">
        <thead><tr><th>Who</th><th title="How fast they ring up a basket, as a multiple of yours">Checkout</th><th title="How fast they restock shelves, as a multiple of yours">Restock</th><th>Role</th><th>Doing</th></tr></thead>
        <tbody>
          {snap.staff.map((x) => (
            <tr key={x.id}>
              <td>{x.name}</td>
              <td className="muted">{x.checkout.toFixed(2)}×</td>
              <td className="muted">{x.restock.toFixed(2)}×</td>
              <td>
                <select value={x.role} aria-label={`${x.name} role`}
                  onChange={(e) => simClient.send({ t: 'assignStaff', staffId: x.id, role: e.target.value as 'till' | 'stock' })}>
                  <option value="till">Till</option>
                  <option value="stock">Restock</option>
                </select>
              </td>
              <td className="muted">{x.doing}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!tillCovered && <p className="warn">Nobody is on the till: customers will queue and give up.</p>}
      {snap.staff.length < 2 && snap.shop.level < snap.hireLevel && (
        <p className="muted">You can hire an assistant at shop level {snap.hireLevel}. Until then, switch yourself between Till and Restock.</p>
      )}
      {snap.canHire && !hiring && <button onClick={() => { simClient.send({ t: 'rollCandidates' }); setHiring(true); }}>Hire an assistant…</button>}
      {snap.canHire && hiring && snap.candidates.length > 0 && (
        <div className="hiring">
          <h3>Today's applicants</h3>
          <table className="t-hire">
            <thead><tr><th>Name</th><th title="How fast they ring up a basket, as a multiple of yours">Checkout</th><th title="How fast they restock shelves, as a multiple of yours">Restock</th><th>Wage / day</th><th /></tr></thead>
            <tbody>
              {snap.candidates.map((x) => (
                <tr key={x.id}>
                  <td><strong>{x.name}</strong></td>
                  <td>{x.checkout.toFixed(2)}×</td>
                  <td>{x.restock.toFixed(2)}×</td>
                  <td>{money(x.wage)}</td>
                  <td><button onClick={() => { simClient.send({ t: 'hire', candidateId: x.id }); setHiring(false); }}>Hire</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">These three applied today; a new set turns up tomorrow. Faster people cost more.</p>
          <button onClick={() => setHiring(false)}>Not now</button>
        </div>
      )}
      <p className="muted">Checkout and restock speeds are multiples of yours. A bigger basket takes longer to ring up. Faster hires cost more.</p>
    </section>
  );
}

function HitsPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const owned = snap.hits.filter((h) => snap.licenses.some((l) => l.genre === h.genre && l.level >= 1));
  if (owned.length === 0) return <section className="panel"><p className="muted">Buy a genre license to see its titles.</p></section>;
  return (
    <section className="panel">
      <table className="t-hits">
        <thead><tr><th>Title</th><th>Hype now</th><th>Table</th><th>Storage</th><th>Sold</th><th>Markup</th><th>Price</th><th>Order</th></tr></thead>
        <tbody>
          {owned.map((h) => (
            <tr key={h.id}>
              <td>
                <strong>{h.title}</strong>{h.tier === 'premium' && <span className="tag"> collector</span>}<br />
                <span className="muted">{h.author} · cost {money(h.cost)}</span>
                {!h.licensed && <><br /><span className="warn">Needs the {snap.genres.find((c) => c.id === h.genre)?.name} {h.tier} license</span></>}
              </td>
              <td>{h.active ? <><progress max={1} value={Math.min(1, h.hype)} /> {h.hype.toFixed(2)}</> : h.licensed ? `from day ${h.activeFromDay}` : '—'}</td>
              <td>{h.onTable}</td>
              <td>{h.storage}</td>
              <td>{h.sold}</td>
              <PricingCells name={h.title} markup={h.markup} price={h.price} rrp={h.rrp} onMarkup={(m) => simClient.send({ t: 'setHitMarkup', hitId: h.id, markup: m })}
                syncTitle="Use this markup on all hit titles" onSync={(m) => owned.forEach((x) => simClient.send({ t: 'setHitMarkup', hitId: x.id, markup: m }))} />
              <td><OrderCell name={h.title} unitCost={h.cost} initial={10} disabled={!h.licensed} onOrder={(n) => simClient.send({ t: 'orderHit', hitId: h.id, units: n })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">Orders arrive an hour later, or as the shop opens if it is closed. Staff put the active hit with the most copies on an empty feature table, so you need a feature table. Hits need the genre's Hits license (shop level 3); collector editions need Premium (level 6). Click a feature table to choose its title.</p>
    </section>
  );
}

const REASON_LABEL: Record<LostReason, string> = { out_of_stock: 'Out of stock', not_found: 'Couldn\'t find it', too_pricey: 'Too pricey', not_stocked: 'Not stocked', queue: 'Queue' };

function LostTable({ lost, genres }: { lost: DayStats['lost']; genres: { id: string; name: string }[] }) {
  // One row per genre that lost a sale, the worst first.
  const count = (id: string) => LOST_REASONS.reduce((a, r) => a + (lost[r][id] ?? 0), 0);
  const rows = genres.filter((c) => count(c.id) > 0).sort((a, b) => count(b.id) - count(a.id));
  const total = rows.reduce((a, c) => a + count(c.id), 0);
  return (
    <table className="t-lost">
      <thead><tr><th>Lost sales ({total})</th>{LOST_REASONS.map((r) => <th key={r}>{REASON_LABEL[r]}</th>)}</tr></thead>
      <tbody>
        {rows.map((c) => (
          <tr key={c.id}><td>{c.name}</td>{LOST_REASONS.map((r) => <td key={r}>{lost[r][c.id] || '·'}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

const STAR_FULL = '★', STAR_EMPTY = '☆';
export const starsText = (n: number) => STAR_FULL.repeat(n) + STAR_EMPTY.repeat(3 - n);

/** The scenario's goal: how much has sold so far against the three star targets, and how long is left. */
function GoalSection() {
  const snap = useGame((s) => s.snap);
  if (!snap?.goal) return null;
  const { goal, result } = snap;
  const top = goal.targetsCents[2];
  const pctOf = (c: number) => `${Math.min(100, Math.max(0, (c / top) * 100))}%`;
  const week = Math.min(goal.weeks, Math.floor(goal.daysDone / 7) + 1);
  return (
    <div className="goal">
      <p>
        <strong>{snap.scenario.name}</strong> · {result ? <>Judged: <strong>{starsText(result.stars)}</strong></> : <>Week {week} of {goal.weeks}</>}
        {' '}· Sales so far <strong>{money0(goal.sales)}</strong>
      </p>
      <div className="goalbar" role="img" aria-label={`Sales ${money0(goal.sales)} of ${money0(top)} for three stars`}>
        <i style={{ width: pctOf(goal.sales) }} />
        {goal.targetsCents.map((c, i) => <b key={c} style={{ left: pctOf(c) }} title={`${i + 1}★: ${money0(c)}`}>{i + 1}★</b>)}
      </div>
      <p className="muted">{snap.scenario.stars.map((t, i) => `${i + 1}★ ${t}`).join(' · ')}. Sales are all the money taken at the till.</p>
    </div>
  );
}

function TodayPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const t = snap.today;
  return (
    <section className="panel">
      <GoalSection />
      <p>
        Visitors {t.visitors} · Buyers {t.buyers} ({t.visitors ? Math.round((t.buyers / t.visitors) * 100) : 0}%) · Books {t.unitsSold} (impulse {t.impulseUnits}) ·
        Revenue {money0(t.revenue)} · Spent {money0(daySpent(t))} · Profit {money0(dayProfit(t))}
      </p>
      <p className="muted">
        In the shop {snap.inStore} (peak {t.peakInStore}) · In the queue {snap.queueLength} ·
        Average wait {t.served ? `${Math.round(t.queueTicks / t.served / TICKS_PER_MINUTE)} min` : '—'} ·
        Average visit {t.departed ? `${Math.round(t.visitTicks / t.departed / TICKS_PER_MINUTE)} min` : '—'}
      </p>
      <LostTable lost={t.lost} genres={snap.genres} />
      <p className="muted">Arrivals by hour: {t.visitorsByHour.join(' ')}</p>
    </section>
  );
}

/** Shown once, when the scenario's goal is judged: the stars, what each needed, and what it unlocked. */
function ResultModal() {
  const snap = useGame((s) => s.snap);
  const open = useGame((s) => s.resultOpen);
  if (!open || !snap?.result || !snap.goal) return null;
  const { result, goal, scenario } = snap;
  const unlocks = CAMPAIGN.find((s) => s.id === scenario.id)?.unlocks ?? [];
  return (
    <div className="modal" role="dialog" aria-label="Scenario result">
      <div className="card resultcard">
        <h2>{result.stars > 0 ? `${scenario.name}: cleared` : `${scenario.name}: not quite`}</h2>
        <p className="bigstars" aria-label={`${result.stars} of 3 stars`}>{starsText(result.stars)}</p>
        <p>Your sales over {goal.weeks} weeks: <strong>{money0(result.sales)}</strong></p>
        <ul className="targets">
          {goal.targetsCents.map((c, i) => (
            <li key={c} className={result.sales >= c ? 'met' : ''}>{result.sales >= c ? '✓' : '✗'} {i + 1}★ · {money0(c)}</li>
          ))}
        </ul>
        {result.stars === 0 && <p className="muted">One star needs {money0(goal.targetsCents[0])}. Try a different mix of stock, prices and staff.</p>}
        {result.stars > 0 && unlocks.length > 0 && <p>Unlocked: {unlocks.join(', ')}</p>}
        <p className="muted">{result.stars > 0 ? 'The next city is open on the world map.' : 'You can play on, start again or head back to the map.'}</p>
        <p className="namebtns">
          <button onClick={() => { useGame.setState({ resultOpen: false }); simClient.restart(scenario.id); }}>Play again</button>
          <button onClick={() => { useGame.setState({ resultOpen: false }); openMap(); }}>World map</button>
          <button className="primary" autoFocus onClick={() => useGame.setState({ resultOpen: false })}>Keep playing</button>
        </p>
      </div>
    </div>
  );
}

function OpenButton({ label }: { label: string }) {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const blocked = snap.openBlockers.length > 0;
  return (
    <span className="openbtn">
      <button className="primary" autoFocus={!blocked} disabled={blocked} onClick={() => {
        simClient.send({ t: 'continueDay' });
        // Opening closes the Build window, which would keep the game paused.
        closeWindow('build');
        useGame.setState({ reportOpen: false });
      }}>{label}</button>
      {blocked && <span className="warn blockers">{snap.openBlockers.join(' ')}</span>}
    </span>
  );
}

/** While the shop is closed and no report is showing: a ribbon over the corner of the floor. */
function ClosedBar() {
  const snap = useGame((s) => s.snap);
  const reportOpen = useGame((s) => s.reportOpen);
  if (!snap?.awaitingContinue || (snap.yesterday && reportOpen)) return null;
  const y = snap.yesterday;
  return (
    <div className="closedbar" role="status">
      <span>
        <strong>Your shop is closed.</strong>{' '}
        {!y && 'Set it up (Build and Licenses), order some stock, then open.'}
      </span>
      <OpenButton label={`Open day ${snap.day}`} />
      {y && <button onClick={() => useGame.setState({ reportOpen: true })}>Day report</button>}
    </div>
  );
}

function DayReport() {
  const snap = useGame((s) => s.snap);
  const reportOpen = useGame((s) => s.reportOpen);
  if (!snap?.awaitingContinue || !snap.yesterday || !reportOpen) return null;
  const y = snap.yesterday;
  return (
    <div className="modal" role="dialog" aria-label="Day report">
      <div className="card">
        <h2>Day {y.day} report</h2>
        {snap.shop.levelledUpYesterday && (
          <p className="owned" role="status">
            <strong>Level up: your shop is now level {snap.shop.level}.</strong>
            {snap.shop.unlocks.map((u) => ` ${u}`)}
          </p>
        )}
        <p>Visitors {y.visitors} · Buyers {y.buyers} · Books {y.unitsSold} (impulse {y.impulseUnits})</p>
        {snap.hits.some((h) => h.active) && <p className="muted">Hits: {snap.hits.filter((h) => h.active).map((h) => `${h.title} ${h.sold} sold, hype ${h.hype.toFixed(2)}`).join(' · ')}</p>}
        <p>Revenue {money0(y.revenue)}</p>
        <p>Books bought {money0(y.purchases)} · Furniture {money0(y.furniture)} · Licenses {money0(y.licenses)} · Bays {money0(y.expansions)}</p>
        <p>Wages {money0(y.wages)} · Rent {money0(y.rent)} · Utilities {money0(y.utilities)}</p>
        <p><strong>Profit {money0(dayProfit(y))}</strong></p>
        <LostTable lost={y.lost} genres={snap.genres} />
        <p className="reportbtns">
          {/* The sim is already on the next day and closed: this only puts the report away. */}
          <button className="primary" autoFocus onClick={() => useGame.setState({ reportOpen: false })}>Go to Day {snap.day}</button>
        </p>
      </div>
    </div>
  );
}

function DevPanel() {
  const snap = useGame((s) => s.snap);
  const labels = useGame((s) => s.debugLabels);
  const seed = parseSeed(new URLSearchParams(location.search).get('seed'));
  const [next, setNext] = useState(String(seed + 1));
  if (!snap) return null;
  return (
    <section className="panel">
      <p className="muted">Seed {seed}</p>
      <p>
        <button disabled={snap.speed !== 0} title="Pause first" onClick={() => simClient.step(TICKS_PER_MINUTE)}>Step 1 min</button>{' '}
        <button onClick={() => simClient.send({ t: 'debug', op: 'addCash', value: 100000 })}>+$1,000</button>{' '}
        <button onClick={() => simClient.send({ t: 'debug', op: 'addXp', value: 1000 })}>+1,000 XP</button>{' '}
        <button onClick={() => simClient.exportRepro()}>Export repro</button>
      </p>
      <p>
        <input value={next} size={5} aria-label="New seed" onChange={(e) => setNext(e.target.value)} />{' '}
        <button onClick={() => { location.search = `?seed=${parseSeed(next)}`; }}>Reseed</button>{' '}
        <label><input type="checkbox" checked={labels} onChange={(e) => useGame.setState({ debugLabels: e.target.checked })} /> Token labels</label>
      </p>
    </section>
  );
}

function ErrorPanel() {
  const error = useGame((s) => s.error);
  // A refused command (not enough cash, no room, ...) fades after a few seconds; content problems stay.
  useEffect(() => {
    if (!error || error.problems) return;
    const t = setTimeout(() => useGame.setState((g) => (g.error === error ? { error: null } : {})), 4500);
    return () => clearTimeout(t);
  }, [error]);
  if (!error) return null;
  return (
    <div className="error" role="alert">
      <strong>{error.problems ? 'Content problems' : 'Error'}</strong>
      {error.problems ? <ul>{error.problems.map((p) => <li key={p}>{p}</li>)}</ul> : <p>{error.message}</p>}
      <button onClick={() => useGame.setState({ error: null })}>Dismiss</button>
    </div>
  );
}

/** Two bars, drawn in the text colour so it follows the theme. */
function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ display: 'block' }}>
      <rect x="2.5" y="1.5" width="3.2" height="11" rx="0.8" fill="currentColor" />
      <rect x="8.3" y="1.5" width="3.2" height="11" rx="0.8" fill="currentColor" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ display: 'block' }}>
      <path d="M3.5 1.8 L12 7 L3.5 12.2 Z" fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

/** Every open management window, over the floor. */
function WindowLayer() {
  return (
    <>
      <Window id="build"><BuildPanel /></Window>
      <Window id="licenses"><LicensesPanel /></Window>
      <Window id="stock"><StockPanel /></Window>
      <Window id="hits"><HitsPanel /></Window>
      <Window id="staff"><StaffPanel /></Window>
      <Window id="store"><StorePanel /></Window>
      <Window id="today"><TodayPanel /></Window>
      {import.meta.env.DEV && <Window id="dev"><DevPanel /></Window>}
    </>
  );
}

export function App() {
  useEffect(() => {
    // An explicit ?seed= is a fresh, repeatable game on the floor. Otherwise nothing is loaded until a city is chosen on the world map.
    const params = new URLSearchParams(location.search);
    if (params.has('seed')) simClient.start(parseSeed(params.get('seed')));
  }, []);
  // Time keys (see timeKeys.ts). They are off while a dialog is up, so Space can press its buttons.
  useEffect(() => {
    const onTimeKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const g = useGame.getState();
      if (g.screen !== 'game' || !g.snap || document.querySelector('.modal')) return;
      const speed = speedForKey(e.key, g.snap.speed, g.lastSpeed);
      if (speed === null) return;
      e.preventDefault(); // Space would also press whichever button has focus, or scroll
      if (e.type === 'keydown' && !e.repeat) simClient.send({ t: 'setSpeed', speed });
    };
    // keyup too: some browsers press a focused button when Space is released.
    window.addEventListener('keydown', onTimeKey);
    window.addEventListener('keyup', onTimeKey);
    return () => { window.removeEventListener('keydown', onTimeKey); window.removeEventListener('keyup', onTimeKey); };
  }, []);
  // Each window has a key (see windows.ts); M opens the world map; Esc puts the tool down, then deselects, then closes the front window.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const g = useGame.getState();
      if (g.screen !== 'game') return;
      const building = g.windows.build.open;
      const win = windowForKey(e.key);
      if (win) toggleWindow(win.id);
      else if (e.key === 'm' || e.key === 'M') openMap();
      else if ((e.key === 'r' || e.key === 'R') && (building || g.selectedId !== null)) rotateTool();
      else if ((e.key === 'Delete' || e.key === 'Backspace') && g.selectedId !== null) {
        simClient.send({ t: 'sell', id: g.selectedId });
        useGame.setState({ selectedId: null, tool: { mode: 'select' } });
      } else if (e.key === 'Escape') {
        if (g.tool.mode !== 'select') useGame.setState({ tool: { mode: 'select' } });
        else if (g.selectedId !== null || g.selectedStaffId !== null) useGame.setState({ selectedId: null, selectedStaffId: null });
        else { const front = frontWindow(); if (front) closeWindow(front); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // The game pauses while the Build tab is open, and goes back to its speed when you leave it.
  const screen = useGame((g) => g.screen);
  const snapReady = useGame((g) => g.snap !== null);
  const building = useGame((g) => g.windows.build.open && g.screen === 'game');
  useEffect(() => {
    if (!building) return;
    const speed = useGame.getState().snap?.speed ?? 0;
    if (speed === 0) return;
    simClient.send({ t: 'setSpeed', speed: 0 });
    return () => {
      // Resume only if nothing else changed the speed meanwhile, and not when leaving for the world map.
      if (useGame.getState().screen === 'game' && (useGame.getState().snap?.speed ?? 0) === 0) simClient.send({ t: 'setSpeed', speed });
    };
  }, [building]);
  return (
    <>
      {screen === 'map' ? <MapScreen /> : (
        <div className="app">
          {!snapReady && <p className="loading" role="status">Loading…</p>}
          <TopBar />
          <main className="stage">
            <ClosedBar />
            <Floor />
            <WindowLayer />
          </main>
          <NamePrompt />
          <DayReport />
          <ResultModal />
        </div>
      )}
      <ErrorPanel />
    </>
  );
}
