import { money0 } from './money';
import { simClient } from './simClient';
import { useGame } from './store';

export function LicensesPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const tiers = snap.licenses[0]?.tiers ?? [];
  const level = snap.shop.level;
  // Owned first, then what can be bought now; the rest are listed by the level that opens them.
  const rows = snap.licenses.filter((l) => l.level > 0 || l.needs <= level).sort((a, b) => Number(b.level > 0) - Number(a.level > 0) || a.needs - b.needs);
  const locked = [...new Set(snap.licenses.filter((l) => l.level === 0 && l.needs > level).map((l) => l.needs))].sort((a, b) => a - b);
  return (
    <section className="panel">
      <p className="muted">
        You can only sell books of a genre you hold a license for. {tiers.map((t) => `${t.name}: ${t.description}`).join(' ')}
      </p>
      <table className="t-licenses">
        <thead><tr><th>Genre</th>{tiers.map((t) => <th key={t.id}>{t.name}</th>)}</tr></thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.genre}>
              <td><span className="swatch" style={{ background: l.color }} />{l.name}</td>
              {l.tiers.map((t) => (
                <td key={t.id}>
                  {t.state === 'owned' && <span className="owned" aria-label="owned">✓ owned</span>}
                  {t.state === 'none' && <span className="muted">—</span>}
                  {(t.state === 'next' || t.state === 'later') && t.needs > level && <span className="muted">Level {t.needs}</span>}
                  {t.state === 'next' && t.needs <= level && (
                    <button disabled={snap.cash < t.cost} title={snap.cash < t.cost ? 'Not enough cash' : undefined} onClick={() => simClient.send({ t: 'buyLicense', genre: l.genre, tier: t.id })}>
                      Buy {money0(t.cost)}
                    </button>
                  )}
                  {t.state === 'later' && t.needs <= level && <span className="muted">{money0(t.cost)}</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {locked.map((n) => (
        <p key={n} className="muted">Level {n}: {snap.licenses.filter((l) => l.needs === n && l.level === 0).map((l) => l.name).join(', ')}</p>
      ))}
    </section>
  );
}
