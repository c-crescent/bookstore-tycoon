import { useEffect, useRef, useState } from 'react';
import { hasSave, simClient } from './simClient';
import { useGame } from './store';
import { THEMES, applyTheme } from './theme';

/** The cog in the top bar: a small popover of options (for now, the colour theme). */
export function OptionsMenu() {
  const [open, setOpen] = useState(false);
  const theme = useGame((s) => s.theme);
  const savedAt = useGame((s) => s.savedAt);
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
            <button onClick={() => simClient.save()}>Save game</button>
            <span className="muted" role="status">{savedAt ? 'Saved ✓' : hasSave() ? 'A saved game is kept in this browser' : 'Not saved yet'}</span>
            {confirming ? (
              <span className="confirm">
                <span className="warn">Start over and delete the saved game?</span>
                <button className="danger" onClick={() => { setConfirming(false); setOpen(false); simClient.newGame(); }}>Yes, new game</button>
                <button onClick={() => setConfirming(false)}>Cancel</button>
              </span>
            ) : <button onClick={() => setConfirming(true)}>New game…</button>}
            <a href="how-to-play.html" target="_blank" rel="noreferrer">How to play</a>
          </div>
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
