import { pieceById, rotateTool } from './build';
import { money, money0 } from './money';
import { simClient } from './simClient';
import { useGame } from './store';

/** Category and grade for the next shelf, kept while you place several. */
function ShelfChoice({ category, grade, onChange }: { category: string; grade: 'new' | 'used'; onChange: (category: string, grade: 'new' | 'used') => void }) {
  const cats = useGame((s) => s.snap?.categories) ?? [];
  return (
    <span>
      <select value={category} aria-label="Shelf category" onChange={(e) => onChange(e.target.value, grade)}>
        {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>{' '}
      <select value={grade} aria-label="Shelf grade" onChange={(e) => onChange(category, e.target.value as 'new' | 'used')}>
        <option value="new">New books</option>
        <option value="used">Used books</option>
      </select>
    </span>
  );
}

function SelectedPiece() {
  const selectedId = useGame((s) => s.selectedId);
  const floor = useGame((s) => s.floor);
  const tool = useGame((s) => s.tool);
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
        <p>
          Holds:{' '}
          <ShelfChoice category={shelf.category} grade={shelf.grade} onChange={(category, grade) => simClient.send({ t: 'setShelf', id: p.id, category, grade })} />
          <br /><span className="muted">Changing it sends the shelf's books back to the backroom.</span>
        </p>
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
  if (!snap || !floor) return null;
  const items = floor.catalogue.items;
  const placed = [...floor.layout.fixtures, ...floor.layout.decor];
  const count = (type: string) => placed.filter((x) => x.type === type).length;
  // The category and grade for the next shelf are remembered, so you can place several in a row.
  const shelfChoice = { category: pref.category ?? snap.categories[0]!.id, grade: pref.grade };
  const setChoice = (category: string, grade: 'new' | 'used') => {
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
        <p>Next shelf holds: <ShelfChoice category={shelfChoice.category} grade={shelfChoice.grade} onChange={setChoice} /></p>
      )}
      <h2>Selected</h2>
      <SelectedPiece />
      <p className="muted">Selling gives back {Math.round(floor.catalogue.sellBackShare * 100)}% of the price. Moving is free.</p>
    </section>
  );
}
