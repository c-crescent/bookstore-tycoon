import { money0 } from './money';
import { simClient } from './simClient';
import { useGame } from './store';

export function LicensesPanel() {
  const snap = useGame((s) => s.snap);
  if (!snap) return null;
  const tiers = snap.licenses[0]?.tiers ?? [];
  return (
    <section className="panel">
      <h2>Licenses</h2>
      <p className="muted">
        You can only sell books you hold a license for. Each category has four tiers, bought in order:
        {' '}{tiers.map((t) => `${t.name} (${t.description})`).join(' · ')}
      </p>
      <table className="t-licenses">
        <thead><tr><th>Category</th>{tiers.map((t) => <th key={t.id}>{t.name}</th>)}</tr></thead>
        <tbody>
          {snap.licenses.map((l) => (
            <tr key={l.category}>
              <td><span className="swatch" style={{ background: l.color }} />{l.name}</td>
              {l.tiers.map((t) => (
                <td key={t.id}>
                  {t.state === 'owned' && <span className="owned" aria-label="owned">✓ owned</span>}
                  {t.state === 'next' && (
                    <button disabled={snap.cash < t.cost} title={snap.cash < t.cost ? 'Not enough cash' : undefined} onClick={() => simClient.send({ t: 'buyLicense', category: l.category, tier: t.id as 'used' | 'basic' | 'hits' | 'premium' })}>
                      Buy {money0(t.cost)}
                    </button>
                  )}
                  {t.state === 'later' && <span className="muted">{money0(t.cost)}</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
