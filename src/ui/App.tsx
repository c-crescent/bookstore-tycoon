import { useEffect, useRef, useState } from 'react';
import { FloorRenderer, TILE } from '../render/floor';
import { MARKUP_MAX, MARKUP_MIN } from '../sim/commands';
import { LOST_REASONS, type DayStats, type LostReason, type Speed } from '../sim/state';
import { TICKS_PER_MINUTE } from '../sim/time';
import { money, money0, pct } from './money';
import { FLOAT_MS, simClient } from './simClient';
import { useGame } from './store';

const SPEEDS: Speed[] = [0, 1, 2, 4];

function Floor() {
  const floor = useGame((s) => s.floor);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<FloorRenderer | null>(null);

  useEffect(() => {
    if (!floor || !canvasRef.current) return;
    const r = new FloorRenderer(canvasRef.current, floor);
    r.resize();
    rendererRef.current = r;
    let raf = 0;
    const draw = () => {
      const g = useGame.getState();
      const span = g.frameAt - g.prevFrameAt;
      const alpha = g.prevFrame && span > 0 ? Math.min(1, Math.max(0, (performance.now() - g.frameAt) / span)) : 1;
      const now = performance.now();
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const floats = reduce ? [] : g.floats.filter((f) => now - f.at < FLOAT_MS).map((f) => ({ ...f, progress: (now - f.at) / FLOAT_MS }));
      r.draw(g.frame, g.prevFrame, alpha, { debugLabels: g.debugLabels, floats });
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [floor]);

  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const onMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { frame, floor: fl } = useGame.getState();
    if (!frame || !fl) return;
    const box = e.currentTarget.getBoundingClientRect();
    const tx = (e.clientX - box.left) / TILE, ty = (e.clientY - box.top) / TILE;
    // A token within half a tile wins over the fixture under the pointer.
    let text: string | null = null;
    let best = 0.5;
    for (const cu of frame.customers) {
      const d = Math.hypot(cu.x - tx, cu.y - ty);
      if (d < best) { best = d; text = cu.tip; }
    }
    if (!text) {
      const tile = Math.floor(ty) * fl.layout.w + Math.floor(tx);
      const f = fl.layout.fixtures.find((x) => x.tiles.includes(tile));
      text = f ? (frame.fixtures.find((x) => x.id === f.id)?.tip ?? null) : null;
    }
    setTip(text ? { x: e.clientX - box.left + 12, y: e.clientY - box.top + 12, text } : null);
  };
  return (
    <div className="floorwrap">
      <canvas ref={canvasRef} className="floor" aria-label="Shop floor" onMouseMove={onMove} onMouseLeave={() => setTip(null)} />
      {tip && <div className="tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
    </div>
  );
}

function TopBar() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  return (
    <header className="topbar">
      <strong>Day {snap.day} · {snap.weekday} · {snap.clock}</strong>
      <span>Cash {money0(snap.cash)}</span>
      <span>Reputation {snap.reputation.toFixed(2)}</span>
      <a href="how-to-play.html" target="_blank" rel="noreferrer" className="toplink">How to play</a>
      <span className="speeds">
        {SPEEDS.map((sp) => (
          <button key={sp} aria-pressed={snap.speed === sp} onClick={() => simClient.send({ t: 'setSpeed', speed: sp })}>
            {sp === 0 ? 'Pause' : `${sp}×`}
          </button>
        ))}
      </span>
    </header>
  );
}

function StockPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  return (
    <section className="panel">
      <h2>Stock</h2>
      <table>
        <thead><tr><th>Category</th><th>Shelf</th><th>Backroom</th><th>Avg cost</th><th>Markup</th><th>Price</th><th>Order</th></tr></thead>
        <tbody>
          {snap.categories.map((c) => (
            <tr key={c.id}>
              <td><span className="swatch" style={{ background: c.color }} />{c.name}</td>
              <td>{c.shelf}/{c.capacity}</td>
              <td>{c.backroom}</td>
              <td>{money(c.avgCost)}</td>
              <td>
                <input type="range" min={MARKUP_MIN} max={MARKUP_MAX} step={0.05} value={c.markup}
                  aria-label={`${c.name} markup`}
                  onChange={(e) => simClient.send({ t: 'setMarkup', category: c.id, markup: Number(e.target.value) })} />
                {pct(c.markup)}
              </td>
              <td>{money(c.price)}</td>
              <td>
                {[50, 200].map((n) => (
                  <button key={n} onClick={() => simClient.send({ t: 'placeOrder', category: c.id, units: n, distributorId: 'harbour-books' })}>+{n}</button>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {snap.orders.length > 0 && (
        <p className="muted">On order: {snap.orders.map((o) => `${o.units} ${o.label} (day ${o.arrivesDay})`).join(', ')}</p>
      )}
    </section>
  );
}

function StaffPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const tillCovered = snap.staff.some((x) => x.role === 'till');
  return (
    <section className="panel">
      <h2>Staff</h2>
      <table>
        <thead><tr><th>Who</th><th>Role</th><th>Doing</th></tr></thead>
        <tbody>
          {snap.staff.map((x) => (
            <tr key={x.id}>
              <td>{x.name}</td>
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
      {snap.canHire && <button onClick={() => simClient.send({ t: 'hire' })}>Hire an assistant ({money(snap.wagePerDay)}/day)</button>}
      <p className="muted">On the till, you restock only while nobody is waiting. An assistant restocks full time.</p>
    </section>
  );
}

function HitsPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap || snap.hits.length === 0) return null;
  return (
    <section className="panel">
      <h2>Hit titles</h2>
      <table>
        <thead><tr><th>Title</th><th>Hype now</th><th>Table</th><th>Backroom</th><th>Sold</th><th>Markup</th><th>Price</th><th>Order</th></tr></thead>
        <tbody>
          {snap.hits.map((h) => (
            <tr key={h.id}>
              <td><strong>{h.title}</strong><br /><span className="muted">{h.author} · cost {money(h.cost)}</span></td>
              <td>{h.active ? <><progress max={1} value={Math.min(1, h.hype)} /> {h.hype.toFixed(2)}</> : `from day ${h.activeFromDay}`}</td>
              <td>{h.onTable}</td>
              <td>{h.backroom}</td>
              <td>{h.sold}</td>
              <td>
                <input type="range" min={MARKUP_MIN} max={MARKUP_MAX} step={0.05} value={h.markup}
                  aria-label={`${h.title} markup`}
                  onChange={(e) => simClient.send({ t: 'setHitMarkup', hitId: h.id, markup: Number(e.target.value) })} />
                {pct(h.markup)}
              </td>
              <td>{money(h.price)}</td>
              <td>
                {[10, 30].map((n) => (
                  <button key={n} onClick={() => simClient.send({ t: 'orderHit', hitId: h.id, units: n })}>+{n}</button>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">Orders arrive the next morning. Staff put the active hit with the most copies on an empty feature table.</p>
    </section>
  );
}

const REASON_LABEL: Record<LostReason, string> = { out_of_stock: 'Out of stock', too_pricey: 'Too pricey', not_stocked: 'Not stocked', queue: 'Queue' };

function LostTable({ lost, categories }: { lost: DayStats['lost']; categories: { id: string; name: string }[] }) {
  const total = LOST_REASONS.reduce((a, r) => a + categories.reduce((b, c) => b + (lost[r][c.id] ?? 0), 0), 0);
  return (
    <table>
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

function DayReport() {
  const snap = useGame((s) => s.snap);
  if (!snap?.awaitingContinue || !snap.yesterday) return null;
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
        <button autoFocus onClick={() => simClient.send({ t: 'continueDay' })}>Open day {snap.day}</button>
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
  if (!error) return null;
  return (
    <div className="error" role="alert">
      <strong>{error.problems ? 'Content problems' : 'Error'}</strong>
      {error.problems ? <ul>{error.problems.map((p) => <li key={p}>{p}</li>)}</ul> : <p>{error.message}</p>}
      <button onClick={() => useGame.setState({ error: null })}>Dismiss</button>
    </div>
  );
}

export function App() {
  useEffect(() => {
    const seed = Number(new URLSearchParams(location.search).get('seed') ?? 1);
    simClient.start(seed);
  }, []);
  return (
    <>
      <TopBar />
      <main className="layout">
        <Floor />
        <div className="side">
          <StaffPanel />
          <StockPanel />
          <HitsPanel />
          <TodayPanel />
          <DevPanel />
        </div>
      </main>
      <DayReport />
      <ErrorPanel />
    </>
  );
}
