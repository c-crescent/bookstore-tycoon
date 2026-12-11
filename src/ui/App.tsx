import { useEffect, useRef } from 'react';
import { FloorRenderer } from '../render/floor';
import { MARKUP_MAX, MARKUP_MIN } from '../sim/commands';
import type { Speed } from '../sim/state';
import { TICKS_PER_MINUTE } from '../sim/time';
import { money, money0, pct } from './money';
import { simClient } from './simClient';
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
      r.draw(useGame.getState().frame);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [floor]);

  return <canvas ref={canvasRef} className="floor" aria-label="Shop floor" />;
}

function TopBar() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  return (
    <header className="topbar">
      <strong>Day {snap.day} · {snap.weekday} · {snap.clock}</strong>
      <span>Cash {money0(snap.cash)}</span>
      <span>Reputation {snap.reputation.toFixed(2)}</span>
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

function TodayPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const t = snap.today;
  return (
    <section className="panel">
      <h2>Today</h2>
      <p>Visitors {t.visitors} · In the shop now {snap.inStore} · Peak {t.peakInStore} · Buyers {t.buyers} · Revenue {money0(t.revenue)}</p>
      <p className="muted">Average visit {t.departed ? `${Math.round(t.visitTicks / t.departed / TICKS_PER_MINUTE)} min` : '—'} · Arrivals by hour: {t.visitorsByHour.join(' ')}</p>
      <p className="muted">By segment: {Object.entries(t.visitorsBySegment).map(([k, v]) => `${k} ${v}`).join(' · ') || '—'}</p>
      <p className="muted">Customers walk to a shelf for their want, browse, and leave. Buying, the till and lost-sale reasons arrive in M0 week 3.</p>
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
        <p>Visitors {y.visitors} · Revenue {money0(y.revenue)}</p>
        <p>Wages {money0(y.wages)} · Rent {money0(y.rent)} · Utilities {money0(y.utilities)}</p>
        <p><strong>Profit {money0(profit)}</strong></p>
        <button autoFocus onClick={() => simClient.send({ t: 'continueDay' })}>Open day {snap.day}</button>
      </div>
    </div>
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
          <StockPanel />
          <TodayPanel />
        </div>
      </main>
      <DayReport />
      <ErrorPanel />
    </>
  );
}
