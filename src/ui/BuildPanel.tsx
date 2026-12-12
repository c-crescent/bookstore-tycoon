import { pieceById, rotateTool } from './build';
import { money, money0 } from './money';
import { simClient } from './simClient';
import { useGame } from './store';

type Grade = 'new' | 'used';

/** The grades a category can be shelved in with the licenses held: used is the first tier, new (basic) the second. */
function gradesFor(level: number): Grade[] {
  return [...(level >= 2 ? ['new' as const] : []), ...(level >= 1 ? ['used' as const] : [])];
}

/** True while no category has any license. */
function useNoLicenses(): boolean {
  return useGame((s) => !!s.snap && s.snap.licenses.every((l) => l.level < 1));
}

/** Shown in place of the picker while nothing is licensed: shelves can be placed, but they stay empty. */
function NoLicensesWarning() {
  return <p className="warn">You have no licenses yet, so shelves stay empty until you buy one (Licenses tab).</p>;
}

/** Warns when a shelf would hold books you have no license for (it is placed anyway, but never stocked). */
function LicenseWarning({ category, grade }: { category: string; grade: Grade }) {
  const l = useGame((s) => s.snap?.licenses.find((x) => x.category === category));
  if (!l || l.level >= (grade === 'new' ? 2 : 1)) return null;
  return <p className="warn">No {grade === 'new' ? 'Basic' : 'Used'} license for {l.name} yet: this shelf will stay empty until you buy it (Licenses tab).</p>;
}

/**
 * The category and grade for a shelf, limited to the licenses you hold. A shelf that already
 * holds something you are not licensed for keeps showing it, so nothing looks changed behind
 * your back. (With no licenses at all the callers show a warning instead.)
 */
function ShelfChoice({ category, grade, onChange }: { category: string; grade: Grade; onChange: (category: string, grade: Grade) => void }) {
  const lic = useGame((s) => s.snap?.licenses) ?? [];
  const level = (id: string) => lic.find((l) => l.category === id)?.level ?? 0;
  const cats = lic.filter((l) => l.level >= 1);
  const grades = gradesFor(level(category));
  // A shelf holding something you are not licensed for shows a placeholder until you pick a licensed line.
  const strayCat = !cats.some((c) => c.category === category);
  const strayGrade = !strayCat && !grades.includes(grade);
  return (
    <span>
      <select value={category} aria-label="Shelf category" onChange={(e) => {
        const g = gradesFor(level(e.target.value));
        onChange(e.target.value, g.includes(grade) ? grade : g[0]!);
      }}>
        {strayCat && <option value={category} disabled>Category…</option>}
        {cats.map((c) => <option key={c.category} value={c.category}>{c.name}</option>)}
      </select>{' '}
      <select value={grade} aria-label="Shelf tier" disabled={strayCat} onChange={(e) => onChange(category, e.target.value as Grade)}>
        {(strayCat || strayGrade) && <option value={grade} disabled>Tier…</option>}
        {grades.map((g) => <option key={g} value={g}>{g === 'new' ? 'New books' : 'Used books'}</option>)}
      </select>
    </span>
  );
}

function SelectedPiece() {
  const selectedId = useGame((s) => s.selectedId);
  const floor = useGame((s) => s.floor);
  const tool = useGame((s) => s.tool);
  const noLicenses = useNoLicenses();
  if (!floor) return null;
  const p = pieceById(selectedId);
  if (!p) return <p className="muted">Click a piece on the floor to select it. Pieces can be moved, turned and sold back.</p>;
  const def = floor.catalogue.items.find((x) => x.id === p.type)!;
  const refund = Math.round(def.price * floor.catalogue.sellBackShare);
  const shelf = floor.layout.fixtures.find((f) => f.id === p.id && f.kind === 'shelf');
  return (
    <div className="selected">
      <strong>{def.name}</strong>
      {shelf?.kind === 'shelf' && (
        noLicenses ? <NoLicensesWarning /> : (
          <>
            <p>
              Holds:{' '}
              <ShelfChoice category={shelf.category} grade={shelf.grade} onChange={(category, grade) => simClient.send({ t: 'setShelf', id: p.id, category, grade })} />
              <br /><span className="muted">Changing it sends the shelf's books back to the backroom.</span>
            </p>
            <LicenseWarning category={shelf.category} grade={shelf.grade} />
          </>
        )
      )}
      <p>
        <button aria-pressed={tool.mode === 'move'} onClick={() => useGame.setState({ tool: { mode: 'move', id: p.id, rot: p.rot } })}>Move</button>{' '}
        <button onClick={rotateTool} aria-keyshortcuts="R">Turn (R)</button>{' '}
        <button onClick={() => { simClient.send({ t: 'sell', id: p.id }); useGame.setState({ selectedId: null, tool: { mode: 'select' } }); }} aria-keyshortcuts="Delete">
          Sell back for {money(refund)}
        </button>
      </p>
      {tool.mode === 'move' && <p className="muted">Click a spot on the floor to move it there. R turns it, right-click cancels.</p>}
    </div>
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
  // The category and grade for the next shelf are remembered, so you can place several in a row.
  // It is limited to what you are licensed for. With no license yet shelves can still be placed (they stay empty).
  const licensed = snap.licenses.filter((l) => l.level >= 1);
  const prefLic = licensed.find((l) => l.category === pref.category) ?? licensed[0] ?? snap.licenses[0]!;
  const prefGrades = licensed.length > 0 ? gradesFor(prefLic.level) : (['new'] as Grade[]);
  const shelfChoice = { category: prefLic.category, grade: prefGrades.includes(pref.grade) ? pref.grade : prefGrades[0]! };
  const setChoice = (category: string, grade: Grade) => {
    useGame.setState({ shelfPref: { category, grade }, ...(tool.mode === 'place' ? { tool: { ...tool, category, grade } } : {}) });
  };
  const pick = (type: string) => {
    const same = tool.mode === 'place' && tool.type === type;
    useGame.setState({ tool: same ? { mode: 'select' } : { mode: 'place', type, ...shelfChoice, rot: 0 }, selectedId: null });
  };
  return (
    <section className="panel">
      <h2>Build</h2>
      <p>Cash {money0(snap.cash)}. Pick a piece, then click the floor to place it. <strong>R</strong> turns it, right-click puts it down. Open floor only: bays you have not opened are off limits.</p>
      {placed.length === 0 && (
        <p>
          <button disabled={snap.cash < snap.suggestedCost} onClick={() => simClient.send({ t: 'starterShop' })}>Use the suggested shop ({money0(snap.suggestedCost)})</button>{' '}
          <span className="muted">Buys used and basic licenses for every category, a till, shelves, a feature table, a plant and 120 books of each category.</span>
        </p>
      )}
      <table>
        <thead><tr><th>Piece</th><th>Size</th><th>Holds</th><th>Price</th><th>Have</th><th /></tr></thead>
        <tbody>
          {items.map((it) => {
            const have = count(it.id);
            const full = it.maxCount !== undefined && have >= it.maxCount;
            const active = tool.mode === 'place' && tool.type === it.id;
            return (
              <tr key={it.id}>
                <td>{it.name}</td>
                <td>{it.w}×{it.h}</td>
                <td>{it.capacityPerTile > 0 ? `${it.capacityPerTile * it.w * it.h} books` : '—'}</td>
                <td>{money0(it.price)}</td>
                <td>{have}{it.maxCount ? `/${it.maxCount}` : ''}</td>
                <td><button aria-pressed={active} disabled={full || snap.cash < it.price} title={full ? 'You have the most allowed' : undefined} onClick={() => pick(it.id)}>{active ? 'Placing…' : 'Place'}</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {tool.mode === 'place' && floor.catalogue.items.find((x) => x.id === tool.type)?.kind === 'shelf' && (
        noLicenses ? <NoLicensesWarning /> : <p>Next shelf holds: <ShelfChoice category={shelfChoice.category} grade={shelfChoice.grade} onChange={setChoice} /></p>
      )}
      <h2>Selected</h2>
      <SelectedPiece />
      <p className="muted">Selling gives back {Math.round(floor.catalogue.sellBackShare * 100)}% of the price. Moving is free.</p>
    </section>
  );
}
