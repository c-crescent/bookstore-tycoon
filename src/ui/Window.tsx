import { useRef, type ReactNode } from 'react';
import { WINDOW_ICONS } from './icons';
import { closeWindow, focusWindow, moveWindow, rememberPositions, useGame } from './store';
import { windowSpec, type WindowId } from './windows';

/** A floating management window: drag it by the title bar, click to bring it to the front, ✕ (or its key, or Esc) closes it. */
export function Window({ id, children }: { id: WindowId; children: ReactNode }) {
  const spec = windowSpec(id);
  const w = useGame((s) => s.windows[id]);
  const ref = useRef<HTMLElement>(null);
  if (!w.open) return null;

  const startDrag = (e: React.PointerEvent) => {
    const el = ref.current, parent = el?.offsetParent;
    if (!el || !parent || e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    const box = el.getBoundingClientRect(), area = parent.getBoundingClientRect();
    const grabX = e.clientX - box.left, grabY = e.clientY - box.top;
    const move = (m: PointerEvent) => {
      const x = Math.min(area.width - 120, Math.max(120 - box.width, m.clientX - grabX - area.left));
      const y = Math.min(area.height - 40, Math.max(0, m.clientY - grabY - area.top));
      moveWindow(id, { x, y });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); rememberPositions(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    e.preventDefault();
  };

  // Without a dragged position the window sits at the top right, stepped down and left a little per window already open.
  const style = w.pos
    ? { left: w.pos.x, top: w.pos.y, maxHeight: `calc(100% - ${w.pos.y}px - 8px)` }
    : { right: 12 + w.slot * 26, top: 12 + w.slot * 30, maxHeight: `calc(100% - ${12 + w.slot * 30}px - 8px)` };

  return (
    <section className="window" aria-label={spec.title} ref={ref} style={{ width: `min(${spec.width}px, calc(100% - 24px))`, zIndex: 10 + w.z, ...style }} onPointerDownCapture={() => focusWindow(id)}>
      <div className="titlebar" title="Drag to move; double-click to put it back" onPointerDown={startDrag}
        onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) { moveWindow(id, null); rememberPositions(); } }}>
        <span className="wicon">{WINDOW_ICONS[id]}</span>
        <strong>{spec.title}</strong>
        <button className="close" aria-label={`Close ${spec.title}`} onClick={() => closeWindow(id)}>✕</button>
      </div>
      <div className="windowbody">{children}</div>
    </section>
  );
}
