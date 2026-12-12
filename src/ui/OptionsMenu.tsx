import { useEffect, useRef, useState } from 'react';
import { useGame } from './store';
import { THEMES, applyTheme } from './theme';

/** The cog in the top bar: a small popover of options (for now, the colour theme). */
export function OptionsMenu() {
  const [open, setOpen] = useState(false);
  const theme = useGame((s) => s.theme);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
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
      <button className="cog" aria-label="Options" aria-haspopup="true" aria-expanded={open} title="Options" onClick={() => setOpen(!open)}>⚙</button>
      {open && (
        <div className="optionsmenu" role="dialog" aria-label="Options">
          <h2>Options</h2>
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
