import { useEffect, useRef, useState } from 'react';
import { hasSave, simClient } from './simClient';
import { CAMPAIGN } from './campaign';
import { keepSound } from './sound';
import { useGame } from './store';
import { THEMES, applyTheme } from './theme';

/** The cog in the top bar: a small popover of options (sound and the colour theme). */
export function OptionsMenu({ inGame = true }: { inGame?: boolean }) {
  const [open, setOpen] = useState(false);
  const theme = useGame((s) => s.theme);
  const sound = useGame((s) => s.sound);
  const savedAt = useGame((s) => s.savedAt);
  const scenarioId = useGame((s) => s.snap?.scenario.id ?? CAMPAIGN[0]!.id);
  // New game asks twice, because it also throws the saved game away.
  const [confirming, setConfirming] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) { setOpen(false); setConfirming(false); } };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); setConfirming(false); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const choose = (id: string) => {
    applyTheme(id);
    useGame.setState({ theme: id });
  };

  return (
    <div className="options" ref={ref}>
      <button className="cog" aria-label="Options" aria-haspopup="true" aria-expanded={open} title="Options" onClick={() => { setOpen(!open); setConfirming(false); }}>⚙</button>
      {open && (
        <div className="optionsmenu" role="dialog" aria-label="Options">
          <h2>Options</h2>
          <div className="gamemenu">
            {inGame && <button onClick={() => simClient.save()}>Save game</button>}
            {inGame && <span className="muted" role="status">{savedAt ? 'Saved ✓' : hasSave(scenarioId) ? 'A saved game is kept in this browser' : 'Not saved yet'}</span>}
            {inGame && (confirming ? (
              <span className="confirm">
                <span className="warn">Start this scenario over and delete its saved game?</span>
                <button className="danger" onClick={() => { setConfirming(false); setOpen(false); simClient.restart(scenarioId); }}>Yes, start over</button>
                <button onClick={() => setConfirming(false)}>Cancel</button>
              </span>
            ) : <button onClick={() => setConfirming(true)}>Restart scenario…</button>)}
            <a href="how-to-play.html" target="_blank" rel="noreferrer">How to play</a>
          </div>
          <label>
            <input type="checkbox" checked={sound} onChange={(e) => { keepSound(e.target.checked); useGame.setState({ sound: e.target.checked }); }} /> Sound effects
          </label>
          <fieldset>
            <legend>Colour theme</legend>
            {THEMES.map((t) => (
              <label key={t.id} className="themeopt">
                <input type="radio" name="theme" checked={theme === t.id} onChange={() => choose(t.id)} />
                <span className="chips" aria-hidden="true">
                  {[t.ui.page, t.ui.raised, t.ui.accent].map((c) => <i key={c} style={{ background: c }} />)}
                </span>
                <span><strong>{t.name}</strong><br /><span className="muted">{t.blurb}</span></span>
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );
}
