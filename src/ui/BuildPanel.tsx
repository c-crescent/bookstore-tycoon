import { money0 } from './money';
import { useGame } from './store';

type Grade = 'new' | 'used';

const GRADES: Grade[] = ['new', 'used'];

/** True while no genre has any license. */
export function useNoLicenses(): boolean {
  return useGame((s) => !!s.snap && s.snap.licenses.every((l) => l.level < 1));
}

/** Shown in place of the picker while nothing is licensed: shelves can be placed, but they stay empty. */
export function NoLicensesWarning() {
  return <p className="warn">You have no licenses yet, so shelves stay empty until you buy one (Licenses tab).</p>;
}

/** Warns when a shelf would hold books you have no license for (it is placed anyway, but never stocked). */
export function LicenseWarning({ genre }: { genre: string }) {
  const l = useGame((s) => s.snap?.licenses.find((x) => x.genre === genre));
  if (!l || l.level >= 1) return null;
  return <p className="warn">No {l.name} license yet: this shelf will stay empty until you buy it (Licenses tab).</p>;
}

/**
 * The genre and grade for a shelf, limited to the licenses you hold. A shelf that already
 * holds something you are not licensed for keeps showing it, so nothing looks changed behind
 * your back. (With no licenses at all the callers show a warning instead.)
 */
export function ShelfChoice({ genre, grade, onChange }: { genre: string; grade: Grade; onChange: (genre: string, grade: Grade) => void }) {
  const lic = useGame((s) => s.snap?.licenses) ?? [];
  const owned = lic.filter((l) => l.level >= 1);
  // A shelf holding something you are not licensed for shows a placeholder until you pick a licensed genre.
  const stray = !owned.some((c) => c.genre === genre);
  return (
    <span>
      <select value={genre} aria-label="Shelf genre" onChange={(e) => onChange(e.target.value, grade)}>
        {stray && <option value={genre} disabled>Genre…</option>}
        {owned.map((c) => <option key={c.genre} value={c.genre}>{c.name}</option>)}
      </select>{' '}
      <select value={grade} aria-label="Shelf books" disabled={stray} onChange={(e) => onChange(genre, e.target.value as Grade)}>
        {GRADES.map((g) => <option key={g} value={g}>{g === 'new' ? 'New books' : 'Used books'}</option>)}
      </select>
    </span>
  );
}

export function BuildPanel() {
  const snap = useGame((s) => s.snap);
  const floor = useGame((s) => s.floor);
  const tool = useGame((s) => s.tool);
  const pref = useGame((s) => s.shelfPref);
  const noLicenses = useNoLicenses();
  if (!snap || !floor) return null;
  const items = floor.catalogue.items;
  const placed = [...floor.layout.fixtures, ...floor.layout.decor];
  const count = (type: string) => placed.filter((x) => x.type === type).length;
  // The genre and grade for the next shelf are remembered, so you can place several in a row.
  // It is limited to what you are licensed for. With no license yet shelves can still be placed (they stay empty).
  const licensed = snap.licenses.filter((l) => l.level >= 1);
  // With nothing licensed yet, a shelf is set to the first genre the shop can buy.
  const prefLic = licensed.find((l) => l.genre === pref.genre) ?? licensed[0] ?? snap.licenses.find((l) => l.needs === 1) ?? snap.licenses[0]!;
  const shelfChoice = { genre: prefLic.genre, grade: pref.grade };
  const setChoice = (genre: string, grade: Grade) => {
    useGame.setState({ shelfPref: { genre, grade }, ...(tool.mode === 'place' ? { tool: { ...tool, genre, grade } } : {}) });
  };
  const pick = (type: string) => {
    const same = tool.mode === 'place' && tool.type === type;
    useGame.setState({ tool: same ? { mode: 'select' } : { mode: 'place', type, ...shelfChoice, rot: 0 }, selectedId: null });
  };
  return (
    <section className="panel">
      <p>Cash {money0(snap.cash)}. Pick a piece, then click the floor to place it. <strong>R</strong> turns it, right-click puts it down. Open floor only: bays you have not opened are off limits.</p>
      <table className="t-build">
        <thead><tr><th>Piece</th><th>Size</th><th>Holds</th><th>Price</th><th>Have</th><th /></tr></thead>
        <tbody>
          {items.map((it) => {
            const have = count(it.id);
            const full = it.maxCount !== undefined && have >= it.maxCount;
            const locked = snap.shop.level < it.minLevel;
            const active = tool.mode === 'place' && tool.type === it.id;
            return (
              <tr key={it.id}>
                <td>{it.name}</td>
                <td>{it.w}×{it.h}</td>
                <td>{it.capacityPerTile > 0 ? `${it.capacityPerTile * it.w * it.h} books` : '—'}</td>
                <td>{money0(it.price)}</td>
                <td>{have}{it.maxCount ? `/${it.maxCount}` : ''}</td>
                <td><button aria-pressed={active} disabled={locked || full || snap.cash < it.price} title={locked ? `Reach shop level ${it.minLevel}` : full ? 'You have the most allowed' : undefined} onClick={() => pick(it.id)}>{locked ? `Level ${it.minLevel}` : active ? 'Placing…' : 'Purchase'}</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {tool.mode === 'place' && floor.catalogue.items.find((x) => x.id === tool.type)?.kind === 'shelf' && (
        noLicenses ? <NoLicensesWarning /> : <p>Next shelf holds: <ShelfChoice genre={shelfChoice.genre} grade={shelfChoice.grade} onChange={setChoice} /></p>
      )}
      <p className="muted">Click a piece on the floor to move, sell it back or change what a shelf holds. Selling gives back {Math.round(floor.catalogue.sellBackShare * 100)}% of the price. Moving is free.</p>
    </section>
  );
}
