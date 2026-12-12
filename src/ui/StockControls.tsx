import { useRef, useState } from 'react';
import { shelfPrice } from '../sim/formulas';
import { MARKUP_MAX, MARKUP_MIN, ORDER_MAX } from '../sim/limits';
import { money } from './money';

/** A number box you can type in freely: it only applies on Enter or when you leave it, and snaps back to the real value. */
function NumberBox({ value, show, onCommit, onDraft, label, className, step, min, max }: {
  value: number; show: (v: number) => string; onCommit: (v: number) => void; onDraft?: (v: number | null) => void; label: string; className?: string; step?: number; min?: number; max?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  // Escape blurs at once, before React re-renders, so the blur handler has to read the draft from a ref.
  const latest = useRef<string | null>(null);
  const parse = (text: string | null) => (text === null || text.trim() === '' || !Number.isFinite(Number(text)) ? null : Number(text));
  const edit = (text: string | null) => {
    latest.current = text;
    setDraft(text);
    onDraft?.(parse(text));
  };
  const commit = () => {
    const v = parse(latest.current);
    if (v !== null) onCommit(v);
    edit(null);
  };
  return (
    <input type="number" className={className} aria-label={label} step={step} min={min} max={max}
      value={draft ?? show(value)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => edit(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { edit(null); e.currentTarget.blur(); } }} />
  );
}

const clampMarkup = (m: number) => Math.min(MARKUP_MAX, Math.max(MARKUP_MIN, m));

/**
 * The Markup and Price cells of a stock row: two ways to type the same setting. While you type in one, the other shows
 * what you would get; it applies on Enter or on leaving the box. Out-of-range values are clamped to what the shop allows.
 */
export function PricingCells({ name, markup, price, rrp, onMarkup, syncTitle, onSync }: {
  name: string; markup: number; price: number; rrp: number; onMarkup: (m: number) => void; syncTitle: string; onSync: (m: number) => void;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const shownMarkup = preview ?? markup;
  const shownPrice = preview === null ? price : shelfPrice(rrp, preview);
  const fromPercent = (percent: number) => clampMarkup(percent / 100);
  const fromDollars = (dollars: number) => (rrp > 0 ? clampMarkup((dollars * 100) / rrp - 1) : markup);
  return (
    <>
      <td>
        <div className="pricecell">
          <NumberBox className="numbox pctbox" label={`${name} markup percent`} value={shownMarkup} step={1}
            min={MARKUP_MIN * 100} max={MARKUP_MAX * 100}
            show={(m) => String(Math.round(m * 100))}
            onDraft={(v) => setPreview(v === null ? null : fromPercent(v))}
            onCommit={(v) => onMarkup(fromPercent(v))} />
          {/* Keeping focus in the box until the click means a half-typed value is the one that gets copied. */}
          <button className="syncbtn" title={syncTitle} aria-label={`${syncTitle}: ${name}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              // Apply whatever is being typed first, so it cannot overwrite the copied markup later.
              if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
              onSync(shownMarkup);
            }}>%</button>
        </div>
      </td>
      <td>
        <div className="pricecell">
          <span className="unit">$</span>
          <NumberBox className="numbox pricebox" label={`${name} price`} value={shownPrice} step={0.01} min={0}
            show={(c) => (c / 100).toFixed(2)}
            onDraft={(v) => setPreview(v === null ? null : fromDollars(v))}
            onCommit={(v) => onMarkup(fromDollars(v))} />
        </div>
      </td>
    </>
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
