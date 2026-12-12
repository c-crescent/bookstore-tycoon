import { simClient } from './simClient';
import { useGame } from './store';

const WIDTH = 250;

/** The panel for a person clicked on the floor: who they are, what they are doing, and Till or Restock. */
export function StaffPopup({ tile }: { tile: number }) {
  const id = useGame((s) => s.selectedStaffId);
  const floor = useGame((s) => s.floor);
  const frame = useGame((s) => s.frame);
  const person = useGame((s) => s.snap?.staff.find((x) => x.id === id));
  const at = frame?.staff.find((x) => x.id === id);
  if (!floor || id === null || !person || !at) return null;

  const { w, h } = floor.layout;
  const x = at.x * tile, y = at.y * tile;
  const flip = x + tile * 0.5 + 10 + WIDTH > w * tile;
  const left = Math.max(0, flip ? x - tile * 0.5 - 10 - WIDTH : x + tile * 0.5 + 10);
  const top = Math.max(0, Math.min(y - tile * 0.5, h * tile - 190));
  const set = (role: 'till' | 'stock') => simClient.send({ t: 'assignStaff', staffId: person.id, role });

  return (
    <div className="piecepop" style={{ left, top, width: WIDTH }} role="dialog" aria-label={person.name}>
      <div className="pophead">
        <strong>{person.name}</strong>
        <button className="popclose" aria-label="Close" onClick={() => useGame.setState({ selectedStaffId: null })}>✕</button>
      </div>
      <p className="muted">Checkout {person.checkout.toFixed(2)}× · Restock {person.restock.toFixed(2)}×<br />Now: {person.doing}</p>
      <p className="popbtns">
        <button aria-pressed={person.role === 'till'} onClick={() => set('till')}>Till</button>
        <button aria-pressed={person.role === 'stock'} onClick={() => set('stock')}>Restock</button>
      </p>
    </div>
  );
}
