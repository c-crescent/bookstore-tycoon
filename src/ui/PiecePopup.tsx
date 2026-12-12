import { anchorOf, pieceById } from './build';
import { LicenseWarning, NoLicensesWarning, ShelfChoice, useNoLicenses } from './BuildPanel';
import { money } from './money';
import { simClient } from './simClient';
import { useGame } from './store';

const WIDTH = 260;

/**
 * The selected piece, as a small panel next to it on the floor: move, sell it back, and for a
 * shelf change what it holds. `tile` is the floor's tile size in pixels (the panel sits in the same box as the canvas).
 */
export function PiecePopup({ tile }: { tile: number }) {
  const selectedId = useGame((s) => s.selectedId);
  const floor = useGame((s) => s.floor);
  const tool = useGame((s) => s.tool);
  const noLicenses = useNoLicenses();
  const hits = useGame((s) => s.snap?.hits) ?? [];
  const p = pieceById(selectedId);
  // Out of the way while the piece is being moved; it comes back once the piece is put down.
  if (!floor || !p || tool.mode === 'move') return null;

  const { w, h } = floor.layout;
  const def = floor.catalogue.items.find((x) => x.id === p.type);
  if (!def) return null;
  const refund = Math.round(def.price * floor.catalogue.sellBackShare);
  const table = floor.layout.fixtures.find((f) => f.id === p.id && f.kind === 'feature');
  const shelf = floor.layout.fixtures.find((f) => f.id === p.id && f.kind === 'shelf');

  // Beside the piece: to its right, or its left when there is no room; kept inside the floor vertically.
  const a = anchorOf(p.tiles, w);
  const right = Math.max(...p.tiles.map((t) => t % w)) + 1;
  const flip = (right * tile + 8 + WIDTH) > w * tile;
  const left = flip ? a.x * tile - 8 - WIDTH : right * tile + 8;
  const top = Math.max(0, Math.min(a.y * tile, h * tile - 230));

  return (
    <div className="piecepop" style={{ left: Math.max(0, left), top, width: WIDTH }} role="dialog" aria-label={def.name}>
      <div className="pophead">
        <strong>{def.name}</strong>
        <button className="popclose" aria-label="Close" onClick={() => useGame.setState({ selectedId: null, tool: { mode: 'select' } })}>✕</button>
      </div>
      {shelf?.kind === 'shelf' && (
        noLicenses ? <NoLicensesWarning /> : (
          <>
            <p>
              <ShelfChoice genre={shelf.genre} grade={shelf.grade} onChange={(genre, grade) => simClient.send({ t: 'setShelf', id: p.id, genre, grade })} />
            </p>
            <p className="muted">Changing this sends the shelf's books back to storage.</p>
            <LicenseWarning genre={shelf.genre} />
          </>
        )
      )}
      {table?.kind === 'feature' && (
        <p>
          <select value={table.pick ?? ''} aria-label="Hit on this table" onChange={(e) => simClient.send({ t: 'setTable', id: p.id, hitId: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">Staff choose the hit</option>
            {hits.filter((h) => h.licensed || h.id === table.pick).map((h) => <option key={h.id} value={h.id}>{h.title}</option>)}
          </select>
        </p>
      )}
      <p className="popbtns">
        <button onClick={() => useGame.setState({ tool: { mode: 'move', id: p.id, rot: p.rot } })}>Move</button>
        <button onClick={() => { simClient.send({ t: 'sell', id: p.id }); useGame.setState({ selectedId: null, tool: { mode: 'select' } }); }} aria-keyshortcuts="Delete">
          Sell for {money(refund)}
        </button>
      </p>
      <p className="muted">While moving, R turns it and right-click cancels.</p>
    </div>
  );
}
