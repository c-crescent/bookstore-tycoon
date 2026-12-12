import { useState } from 'react';
import { MARKUP_MAX, MARKUP_MIN, ORDER_MAX } from '../sim/limits';
import { money } from './money';

/** A number box you can type in freely: it only applies on Enter or when you leave it, and snaps back to the real value. */
function NumberBox({ value, show, onCommit, label, className, step, min, max }: {
  value: number; show: (v: number) => string; onCommit: (v: number) => void; label: string; className?: string; step?: number; min?: number; max?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) {
      const v = Number(draft);
      if (draft.trim() !== '' && Number.isFinite(v)) onCommit(v);
    }
    setDraft(null);
  };
  return (
    <input type="number" className={className} aria-label={label} step={step} min={min} max={max}
      value={draft ?? show(value)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { setDraft(null); e.currentTarget.blur(); } }} />
  );
}

/** Markup: a slider, plus a box to type an exact percentage. Out-of-range values are clamped to what the shop allows. */
export function MarkupCell({ name, markup, onChange }: { name: string; markup: number; onChange: (m: number) => void }) {
  return (
    <div className="markup">
      <input type="range" min={MARKUP_MIN} max={MARKUP_MAX} step={0.05} value={markup} aria-label={`${name} markup`}
        onChange={(e) => onChange(Number(e.target.value))} />
      <NumberBox className="numbox pctbox" label={`${name} markup percent`} value={markup} step={1}
        min={MARKUP_MIN * 100} max={MARKUP_MAX * 100}
        show={(m) => String(Math.round(m * 100))}
        onCommit={(v) => onChange(Math.min(MARKUP_MAX, Math.max(MARKUP_MIN, v / 100)))} />
      <span className="unit">%</span>
    </div>
  );
}

/** Shelf price in dollars: typing one sets the markup that gives (about) it, within the allowed range. */
export function PriceCell({ name, price, rrp, onMarkup }: { name: string; price: number; rrp: number; onMarkup: (m: number) => void }) {
  return (
    <div className="pricecell">
      <span className="unit">$</span>
      <NumberBox className="numbox pricebox" label={`${name} price`} value={price} step={0.01} min={0}
        show={(c) => (c / 100).toFixed(2)}
        onCommit={(dollars) => { if (rrp > 0) onMarkup(Math.min(MARKUP_MAX, Math.max(MARKUP_MIN, (dollars * 100) / rrp - 1))); }} />
    </div>
  );
}

/** Order any number of copies: a quantity box (starts at the usual 50) and an Order button. */
export function OrderCell({ name, unitCost, initial = 50, min = 1, disabled, onOrder }: {
  name: string; unitCost: number; initial?: number; min?: number; disabled?: boolean; onOrder: (units: number) => void;
}) {
  const [qty, setQty] = useState(initial);
  const bad = !Number.isInteger(qty) || qty < min;
  return (
    <div className="ordercell">
      <NumberBox className="numbox qtybox" label={`${name} copies to order`} value={qty} step={10} min={min}
        show={String} onCommit={(v) => setQty(Math.min(ORDER_MAX, Math.max(0, Math.floor(v))))} />
      <button disabled={disabled || bad}
        title={bad ? `Order at least ${min}` : `${qty} × ${money(unitCost)} before discounts`}
        onClick={() => onOrder(qty)}>Order</button>
    </div>
  );
}
