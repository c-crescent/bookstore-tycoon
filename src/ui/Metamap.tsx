import { useEffect, useState } from 'react';
import { cityState, emptyProgress, skipScenario } from '../sim/progress';
import { CAMPAIGN } from './campaign';
import { OptionsMenu } from './OptionsMenu';
import { saveProgress } from './progressStorage';
import { enterGame, enterScenario, liveScenario } from './screens';
import { hasSave, simClient } from './simClient';
import { useGame } from './store';
import { MAP_H, MAP_W, arc, landPath, project } from './worldMap';

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" style={{ display: 'block' }}>
      <rect x="2.5" y="6" width="9" height="6.5" rx="1.4" /><path d="M4.6 6V4.5a2.4 2.4 0 0 1 4.8 0V6" />
    </svg>
  );
}

/** The start screen: the world, ten cities in order, and a briefing for the one you pick. */
export function MapScreen() {
  const progress = useGame((s) => s.progress);
  const openAll = useGame((s) => s.devOpenAll);
  const selected = useGame((s) => s.mapSelected);
  const named = useGame((s) => !!s.snap?.named);
  const pick = (id: string | null) => useGame.setState({ mapSelected: id });

  // Esc closes the briefing; M goes back to the game in progress.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') pick(null);
      else if ((e.key === 'm' || e.key === 'M') && liveScenario()) enterGame();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const spots = CAMPAIGN.map((sc) => {
    const at = project(sc.lon, sc.lat);
    return { sc, at, pin: { x: at.x + sc.pin.dx, y: at.y + sc.pin.dy } };
  });
  const sel = CAMPAIGN.findIndex((s) => s.id === selected);

  return (
    <div className="app mapscreen">
      <header className="topbar">
        <div className="topleft"><strong>Corners, Margins &amp; Pages</strong></div>
        <span className="maptitle">World map</span>
        <div className="topright">
          {import.meta.env.DEV && (
            <>
              <button aria-pressed={openAll} title="Dev only: treat every city as open (not saved)" onClick={() => useGame.setState({ devOpenAll: !openAll })}>Dev: open all</button>
              <button title="Dev only: forget all stars and unlocks" onClick={() => { const p = emptyProgress(); useGame.setState({ progress: p }); saveProgress(p); }}>Dev: reset progress</button>
            </>
          )}
          {named && <button onClick={enterGame}>Back to the shop</button>}
          <OptionsMenu inGame={false} />
        </div>
      </header>
      <main className="mapstage" onClick={(e) => { if (e.target === e.currentTarget) pick(null); }}>
        <div className="worldbox" style={{ aspectRatio: `${MAP_W} / ${MAP_H}` }}>
          <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="worldsvg" role="img" aria-label="World map" onClick={() => pick(null)}>
            <path d={landPath()} className="land" />
            {spots.map(({ sc, at, pin }) => (sc.pin.dx || sc.pin.dy) ? (
              <g key={sc.id} className="leader"><line x1={at.x} y1={at.y} x2={pin.x} y2={pin.y} /><circle cx={at.x} cy={at.y} r="2.6" /></g>
            ) : null)}
            {spots.slice(1).map(({ sc, pin }, i) => {
              const from = spots[i]!;
              const done = progress.cleared.includes(from.sc.id);
              return <path key={sc.id} d={arc(from.pin, pin)} className={done ? 'route done' : 'route'} />;
            })}
          </svg>
          {spots.map(({ sc, pin }, i) => {
            const st = cityState(CAMPAIGN, progress, sc.id, openAll);
            const best = progress.best[sc.id] ?? 0;
            return (
              <button key={sc.id} className={`pin ${st}${sel === i ? ' selected' : ''}`} style={{ left: `${(pin.x / MAP_W) * 100}%`, top: `${(pin.y / MAP_H) * 100}%` }}
                aria-pressed={sel === i} aria-label={`${i + 1}. ${sc.city}: ${sc.name}. ${st === 'cleared' ? `Cleared, ${best} of 3 stars` : st === 'locked' ? 'Locked' : st === 'soon' ? 'Coming soon' : 'Ready to play'}`}
                title={`${sc.city} · ${sc.name}\n${sc.stars[0]}`} onClick={(e) => { e.stopPropagation(); pick(sel === i ? null : sc.id); }}>
                <span className="pinnum">{st === 'locked' ? <LockIcon /> : i + 1}</span>
                <span className={`pinlabel side-${sc.labelSide}`}>{sc.city}{st === 'cleared' && <i className="pinstars">{stars(best)}</i>}</span>
              </button>
            );
          })}
        </div>
        {sel >= 0 && <Briefing index={sel} flip={spots[sel]!.pin.x < MAP_W / 2} />}
      </main>
    </div>
  );
}

/** The card for the picked city: what it is, what earns stars, and the button to go there. */
function Briefing({ index, flip }: { index: number; flip: boolean }) {
  const sc = CAMPAIGN[index]!;
  const progress = useGame((s) => s.progress);
  const snap = useGame((s) => s.snap);
  const [skipping, setSkipping] = useState(false);
  const openAll = useGame((s) => s.devOpenAll);
  const st = cityState(CAMPAIGN, progress, sc.id, openAll);
  const best = progress.best[sc.id] ?? 0;
  const prev = index > 0 ? CAMPAIGN[index - 1]! : null;
  // A scenario can be continued if its game is loaded and started, or it has a saved game.
  const continuing = (snap?.scenario.id === sc.id && !!snap.named) || hasSave(sc.id);
  const [restarting, setRestarting] = useState(false);

  const skip = () => {
    const next = skipScenario(CAMPAIGN, progress, sc.id);
    useGame.setState({ progress: next });
    saveProgress(next);
    setSkipping(false);
  };

  return (
    <aside className={`briefing ${flip ? 'right' : 'left'}`} aria-label={`${sc.city} briefing`}>
      <button className="close" aria-label="Close briefing" onClick={() => useGame.setState({ mapSelected: null })}>✕</button>
      <p className="muted">#{index + 1} · {sc.city}, {sc.country}</p>
      <h2>{sc.name}</h2>
      <p>{sc.blurb}</p>
      <p className="muted">You will learn: {sc.teaches}.</p>
      <ul className="stargoals">
        {sc.stars.map((t, i) => <li key={t} className={best > i ? 'met' : ''}>{best > i ? '★' : '☆'} {t}</li>)}
      </ul>
      {sc.unlocks.length > 0 && <p className="muted">Unlocks: {sc.unlocks.join(', ')}</p>}
      <div className="briefbtns">
        {st === 'locked' && <p className="warn">Locked: clear {prev?.city} ({prev?.name}) first.</p>}
        {st === 'soon' && <p className="muted">Coming soon. This city is open, but its scenario is not built yet.</p>}
        {(st === 'available' || st === 'cleared') && sc.store !== null && (
          <button className="primary" autoFocus onClick={() => enterScenario(sc.id)}>{continuing ? 'Continue' : best > 0 ? 'Play again' : 'Play'}</button>
        )}
        {(st === 'available' || st === 'cleared') && sc.store !== null && continuing && (restarting ? (
          <span className="confirm">
            <span className="warn">Start {sc.name} over and delete its saved game?</span>
            <button className="danger" onClick={() => { setRestarting(false); simClient.restart(sc.id); useGame.setState({ screen: 'game', mapSelected: null }); }}>Yes, start over</button>
            <button onClick={() => setRestarting(false)}>Cancel</button>
          </span>
        ) : <button onClick={() => setRestarting(true)}>Start over…</button>)}
        {index === 0 && !progress.cleared.includes(sc.id) && st === 'available' && (skipping ? (
          <span className="confirm">
            <span className="warn">Mark Grand Opening as cleared without stars?</span>
            <button className="danger" onClick={skip}>Yes, skip it</button>
            <button onClick={() => setSkipping(false)}>Cancel</button>
          </span>
        ) : <button onClick={() => setSkipping(true)}>Skip tutorial…</button>)}
      </div>
    </aside>
  );
}
