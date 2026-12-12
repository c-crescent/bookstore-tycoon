import { OptionsMenu } from './OptionsMenu';
import { useEffect, useRef, useState } from 'react';
import { MARKUP_MAX, MARKUP_MIN } from '../sim/limits';
import { LOST_REASONS, type DayStats, type LostReason, type Speed } from '../sim/state';
import { TICKS_PER_MINUTE } from '../sim/time';
import { money, money0, pct } from './money';
import { BuildPanel } from './BuildPanel';
import { rotateTool } from './build';
import { Floor } from './Floor';
import { LicensesPanel } from './LicensesPanel';
import { simClient } from './simClient';
import { useGame, type ManageTab } from './store';

const SPEEDS: Speed[] = [0, 0.5, 1, 2, 4];

function TopBar() {
  const snap = useGame((s) => s.snap);
  const manageOpen = useGame((s) => s.manageOpen);
  // The speed Play goes back to: whatever it was before the pause.
  const lastSpeed = useGame((s) => s.lastSpeed);
  if (!snap) return null;
  const paused = snap.speed === 0;
  const tillCovered = snap.staff.some((x) => x.role === 'till');
  return (
    <header className="topbar">
      <strong>Day {snap.day} · {snap.weekday} · {snap.clock}</strong>
      <span>Cash {money0(snap.cash)}</span>
      <span>Reputation {snap.reputation.toFixed(2)}</span>
      <a href="how-to-play.html" target="_blank" rel="noreferrer" className="toplink">How to play</a>
      <span className="speeds">
        {SPEEDS.map((sp) => sp === 0 ? (
          // One button for both: it shows the action it will do (Pause while running, Play while paused).
          <button key={sp} aria-label={paused ? 'Play' : 'Pause'} title={paused ? `Play (${lastSpeed}×)` : 'Pause'} aria-pressed={paused} onClick={() => simClient.send({ t: 'setSpeed', speed: paused ? lastSpeed : 0 })}>
            {paused ? <PlayIcon /> : <PauseIcon />}
          </button>
        ) : (
          <button key={sp} aria-label={`${sp}× speed`} title={`${sp}× speed`} aria-pressed={snap.speed === sp} onClick={() => simClient.send({ t: 'setSpeed', speed: sp })}>
            {`${sp}×`}
          </button>
        ))}
      </span>
      <button className="managebtn" aria-pressed={manageOpen} aria-keyshortcuts="M" onClick={() => useGame.setState({ manageOpen: !manageOpen })}>
        Manage{!tillCovered && ' ⚠'}
      </button>
      <OptionsMenu />
    </header>
  );
}

function StorePanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  return (
    <section className="panel">
      <h2>Store</h2>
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
      <h2>Stock</h2>
      {lines.length === 0 ? (
        <p className="warn">You have no licenses yet, so there is nothing you may sell. Buy one in the Licenses tab.</p>
      ) : (
        <table className="t-stock">
          <thead><tr><th>Line</th><th>Shelf</th><th>Backroom</th><th>Avg cost</th><th>Markup</th><th>Price</th><th>Order</th></tr></thead>
          <tbody>
            {lines.map((c) => (
              <tr key={c.id}>
                <td><span className="swatch" style={{ background: c.color }} />{c.name}</td>
                <td>{c.shelf}/{c.capacity}</td>
                <td>{c.backroom}</td>
                <td>{money(c.avgCost)}</td>
                <td>
                  <div className="markup">
                    <input type="range" min={MARKUP_MIN} max={MARKUP_MAX} step={0.05} value={c.markup}
                      aria-label={`${c.name} markup`}
                      onChange={(e) => simClient.send({ t: 'setMarkup', category: c.category, grade: c.grade, markup: Number(e.target.value) })} />
                    <span className="pct">{pct(c.markup)}</span>
                  </div>
                </td>
                <td>{money(c.price)}</td>
                <td>
                  {[50, 200].map((n) => (
                    <button key={n} title={`${money(c.unitCost)} a copy before discounts`} onClick={() => simClient.send({ t: 'placeOrder', category: c.category, grade: c.grade, units: n, distributorId: 'harbour-books' })}>+{n}</button>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {snap.orders.length > 0 && (
        <p className="muted">On order: {snap.orders.map((o) => `${o.units} ${o.label} (day ${o.arrivesDay})`).join(', ')}</p>
      )}
      <p className="muted">Books on a shelf come from the backroom. A shelf only gets stocked if it holds a line you have a license for. Orders placed before the first opening arrive as the shop opens.</p>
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
      <h2>Staff</h2>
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
  if (!snap || snap.hits.length === 0) return null;
  return (
    <section className="panel">
      <h2>Hit titles</h2>
      <table className="t-hits">
        <thead><tr><th>Title</th><th>Hype now</th><th>Table</th><th>Backroom</th><th>Sold</th><th>Markup</th><th>Price</th><th>Order</th></tr></thead>
        <tbody>
          {snap.hits.map((h) => (
            <tr key={h.id}>
              <td>
                <strong>{h.title}</strong>{h.tier === 'premium' && <span className="tag"> collector</span>}<br />
                <span className="muted">{h.author} · cost {money(h.cost)}</span>
                {!h.licensed && <><br /><span className="warn">Needs the {snap.categories.find((c) => c.id === h.category)?.name} {h.tier} license</span></>}
              </td>
              <td>{h.active ? <><progress max={1} value={Math.min(1, h.hype)} /> {h.hype.toFixed(2)}</> : h.licensed ? `from day ${h.activeFromDay}` : '—'}</td>
              <td>{h.onTable}</td>
              <td>{h.backroom}</td>
              <td>{h.sold}</td>
              <td>
                <div className="markup">
                  <input type="range" min={MARKUP_MIN} max={MARKUP_MAX} step={0.05} value={h.markup}
                    aria-label={`${h.title} markup`}
                    onChange={(e) => simClient.send({ t: 'setHitMarkup', hitId: h.id, markup: Number(e.target.value) })} />
                  <span className="pct">{pct(h.markup)}</span>
                </div>
              </td>
              <td>{money(h.price)}</td>
              <td>
                {[10, 30].map((n) => (
                  <button key={n} disabled={!h.licensed} onClick={() => simClient.send({ t: 'orderHit', hitId: h.id, units: n })}>+{n}</button>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">Orders arrive the next morning. Staff put the active hit with the most copies on an empty feature table, so you need a feature table. Hits need the category's Hits license; collector editions need Premium.</p>
    </section>
  );
}

const REASON_LABEL: Record<LostReason, string> = { out_of_stock: 'Out of stock', too_pricey: 'Too pricey', not_stocked: 'Not stocked', queue: 'Queue' };

function LostTable({ lost, categories }: { lost: DayStats['lost']; categories: { id: string; name: string }[] }) {
  const total = LOST_REASONS.reduce((a, r) => a + categories.reduce((b, c) => b + (lost[r][c.id] ?? 0), 0), 0);
  return (
    <table className="t-lost">
      <thead><tr><th>Lost sales ({total})</th>{categories.map((c) => <th key={c.id}>{c.name}</th>)}</tr></thead>
      <tbody>
        {LOST_REASONS.map((r) => (
          <tr key={r}><td>{REASON_LABEL[r]}</td>{categories.map((c) => <td key={c.id}>{lost[r][c.id] || '·'}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

function TodayPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const t = snap.today;
  return (
    <section className="panel">
      <h2>Today</h2>
      <p>
        Visitors {t.visitors} · Buyers {t.buyers} ({t.visitors ? Math.round((t.buyers / t.visitors) * 100) : 0}%) · Books {t.unitsSold} (impulse {t.impulseUnits}) ·
        Revenue {money0(t.revenue)} · Gross profit {money0(t.revenue - t.cogs)}
      </p>
      <p className="muted">
        In the shop {snap.inStore} (peak {t.peakInStore}) · In the queue {snap.queueLength} ·
        Average wait {t.served ? `${Math.round(t.queueTicks / t.served / TICKS_PER_MINUTE)} min` : '—'} ·
        Average visit {t.departed ? `${Math.round(t.visitTicks / t.departed / TICKS_PER_MINUTE)} min` : '—'}
      </p>
      <LostTable lost={t.lost} categories={snap.categories} />
      <p className="muted">Arrivals by hour: {t.visitorsByHour.join(' ')}</p>
    </section>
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
        // Opening closes the Build drawer, which would keep the game paused.
        useGame.setState((g) => ({ reportOpen: false, ...(g.manageTab === 'build' ? { manageOpen: false } : {}) }));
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
        <strong>{y ? `Day ${y.day} is over.` : 'Your shop is closed.'}</strong>{' '}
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
  const profit = y.revenue - y.cogs - y.wages - y.rent - y.utilities;
  return (
    <div className="modal" role="dialog" aria-label="Day report">
      <div className="card">
        <h2>Day {y.day} report</h2>
        <p>Visitors {y.visitors} · Buyers {y.buyers} · Books {y.unitsSold} (impulse {y.impulseUnits})</p>
        {snap.hits.some((h) => h.active) && <p className="muted">Hits: {snap.hits.filter((h) => h.active).map((h) => `${h.title} ${h.sold} sold, hype ${h.hype.toFixed(2)}`).join(' · ')}</p>}
        <p>Revenue {money0(y.revenue)} · Cost of books {money0(y.cogs)}</p>
        <p>Wages {money0(y.wages)} · Rent {money0(y.rent)} · Utilities {money0(y.utilities)}</p>
        <p><strong>Profit {money0(profit)}</strong></p>
        <LostTable lost={y.lost} categories={snap.categories} />
        <p>
          <OpenButton label={`Open day ${snap.day}`} />{' '}
          <button onClick={() => useGame.setState({ reportOpen: false })}>Build or change things first</button>
        </p>
      </div>
    </div>
  );
}

function DevPanel() {
  const snap = useGame((s) => s.snap);
  const labels = useGame((s) => s.debugLabels);
  const seed = Number(new URLSearchParams(location.search).get('seed') ?? 1);
  const [next, setNext] = useState(String(seed + 1));
  if (!snap) return null;
  return (
    <section className="panel">
      <h2>Dev</h2>
      <p className="muted">Seed {seed}</p>
      <p>
        <button disabled={snap.speed !== 0} title="Pause first" onClick={() => simClient.step(TICKS_PER_MINUTE)}>Step 1 min</button>{' '}
        <button onClick={() => simClient.send({ t: 'debug', op: 'addCash', value: 100000 })}>+$1,000</button>{' '}
        <button onClick={() => simClient.exportRepro()}>Export repro</button>
      </p>
      <p>
        <input value={next} size={5} aria-label="New seed" onChange={(e) => setNext(e.target.value)} />{' '}
        <button onClick={() => { location.search = `?seed=${Number(next) || 1}`; }}>Reseed</button>{' '}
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

const TABS: { id: ManageTab; label: string }[] = [
  { id: 'build', label: 'Build' },
  { id: 'licenses', label: 'Licenses' },
  { id: 'stock', label: 'Stock' },
  { id: 'hits', label: 'Hit titles' },
  { id: 'staff', label: 'Staff' },
  { id: 'store', label: 'Store' },
  { id: 'today', label: 'Today' },
  { id: 'dev', label: 'Dev' },
];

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

function ManageDrawer() {
  const open = useGame((s) => s.manageOpen);
  const tab = useGame((s) => s.manageTab);
  const pos = useGame((s) => s.managePos);
  const ref = useRef<HTMLElement>(null);
  const needsTill = useGame((s) => !!s.snap && !s.snap.staff.some((x) => x.role === 'till'));
  if (!open) return null;
  /** Drag the window by its tab strip (not the buttons), anywhere inside the stage. */
  const startDrag = (e: React.PointerEvent) => {
    const el = ref.current, parent = el?.offsetParent;
    if (!el || !parent || e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    const box = el.getBoundingClientRect(), area = parent.getBoundingClientRect();
    const grabX = e.clientX - box.left, grabY = e.clientY - box.top;
    const move = (m: PointerEvent) => {
      const x = Math.min(area.width - 120, Math.max(120 - box.width, m.clientX - grabX - area.left));
      const y = Math.min(area.height - 60, Math.max(0, m.clientY - grabY - area.top));
      useGame.setState({ managePos: { x, y } });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    e.preventDefault();
  };
  return (
    <aside className={`manage${pos ? ' floating' : ''}`} aria-label="Manage" ref={ref} style={pos ? { left: pos.x, top: pos.y, height: `calc(100% - ${pos.y}px)` } : undefined}>
      <div className="tabs" role="tablist" title="Drag to move this window; double-click to dock it again" onPointerDown={startDrag} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) useGame.setState({ managePos: null }); }}>
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => useGame.setState({ manageTab: t.id })}>
            {t.label}{t.id === 'staff' && needsTill && ' ⚠'}
          </button>
        ))}
        <button className="close" aria-label="Close manage menu" onClick={() => useGame.setState({ manageOpen: false })}>✕</button>
      </div>
      <div className="tabbody" role="tabpanel">
        {tab === 'build' && <BuildPanel />}
        {tab === 'licenses' && <LicensesPanel />}
        {tab === 'stock' && <StockPanel />}
        {tab === 'hits' && <HitsPanel />}
        {tab === 'staff' && <StaffPanel />}
        {tab === 'store' && <StorePanel />}
        {tab === 'today' && <TodayPanel />}
        {tab === 'dev' && <DevPanel />}
      </div>
    </aside>
  );
}

export function App() {
  useEffect(() => {
    const seed = Number(new URLSearchParams(location.search).get('seed') ?? 1);
    simClient.start(seed);
  }, []);
  // M toggles the Manage menu, Esc closes it (not while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const g = useGame.getState();
      const building = g.manageOpen && g.manageTab === 'build';
      if (e.key === 'm' || e.key === 'M') useGame.setState({ manageOpen: !g.manageOpen });
      else if ((e.key === 'r' || e.key === 'R') && (building || g.selectedId !== null)) rotateTool();
      else if ((e.key === 'Delete' || e.key === 'Backspace') && g.selectedId !== null) {
        simClient.send({ t: 'sell', id: g.selectedId });
        useGame.setState({ selectedId: null, tool: { mode: 'select' } });
      } else if (e.key === 'Escape') {
        // Put the tool down first, then deselect, then close the menu.
        if (g.tool.mode !== 'select') useGame.setState({ tool: { mode: 'select' } });
        else if (g.selectedId !== null || g.selectedStaffId !== null) useGame.setState({ selectedId: null, selectedStaffId: null });
        else useGame.setState({ manageOpen: false });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // The game pauses while the Build tab is open, and goes back to its speed when you leave it.
  const building = useGame((g) => g.manageOpen && g.manageTab === 'build');
  useEffect(() => {
    if (!building) return;
    const speed = useGame.getState().snap?.speed ?? 0;
    if (speed === 0) return;
    simClient.send({ t: 'setSpeed', speed: 0 });
    return () => {
      // Resume only if nothing else changed the speed meanwhile.
      if ((useGame.getState().snap?.speed ?? 0) === 0) simClient.send({ t: 'setSpeed', speed });
    };
  }, [building]);
  return (
    <div className="app">
      <TopBar />
      <main className="stage">
        <ClosedBar />
        <Floor />
        <ManageDrawer />
      </main>
      <DayReport />
      <ErrorPanel />
    </div>
  );
}
