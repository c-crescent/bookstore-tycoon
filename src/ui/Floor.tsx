import { useEffect, useRef, useState } from 'react';
import { PiecePopup } from './PiecePopup';
import { StaffPopup } from './StaffPopup';
import { FloorRenderer } from '../render/floor';
import { buildActive, ghostFor, pieceAt, pieceById } from './build';
import { FLOAT_MS, simClient } from './simClient';
import { openWindow, useGame } from './store';

/** The shop floor, scaled to fill the space it is given. */
export function Floor() {
  const floor = useGame((s) => s.floor);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<FloorRenderer | null>(null);
  const [tile, setTile] = useState(48);

  useEffect(() => {
    if (!floor || !canvasRef.current || !wrapRef.current) return;
    const wrap = wrapRef.current;
    const r = new FloorRenderer(canvasRef.current, floor);
    rendererRef.current = r;
    const fit = () => { r.resize(wrap.clientWidth, wrap.clientHeight); setTile(r.tile); };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    let raf = 0;
    let seenTheme = useGame.getState().theme;
    const draw = () => {
      const g = useGame.getState();
      if (g.theme !== seenTheme) { seenTheme = g.theme; r.invalidate(); }
      const span = g.frameAt - g.prevFrameAt;
      const alpha = g.prevFrame && span > 0 ? Math.min(1, Math.max(0, (performance.now() - g.frameAt) / span)) : 1;
      const now = performance.now();
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const floats = reduce ? [] : g.floats.filter((f) => now - f.at < FLOAT_MS).map((f) => ({ ...f, progress: (now - f.at) / FLOAT_MS }));
      r.draw(g.frame, g.prevFrame, alpha, {
        debugLabels: g.debugLabels, floats,
        ghost: ghostFor() ?? undefined,
        selected: g.selectedId !== null ? pieceById(g.selectedId)?.tiles : undefined,
        selectedStaffId: g.selectedStaffId,
      });
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [floor]);

  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);

  /** Tile coordinates under the pointer, relative to the canvas. */
  const locate = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const tile = rendererRef.current?.tile ?? 48;
    const box = e.currentTarget.getBoundingClientRect();
    return { tx: (e.clientX - box.left) / tile, ty: (e.clientY - box.top) / tile, box };
  };

  const onMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { frame, floor: fl } = useGame.getState();
    if (!frame || !fl) return;
    const { tx, ty, box } = locate(e);
    useGame.setState({ hover: { x: Math.floor(tx), y: Math.floor(ty) } });
    // A token within half a tile wins over the fixture under the pointer.
    let text: string | null = null;
    let best = 0.5;
    for (const cu of frame.customers) {
      const d = Math.hypot(cu.x - tx, cu.y - ty);
      if (d < best) { best = d; text = cu.tip; }
    }
    if (!text) {
      const tile = Math.floor(ty) * fl.layout.w + Math.floor(tx);
      const f = fl.layout.fixtures.find((x) => x.tiles.includes(tile));
      text = f ? (frame.fixtures.find((x) => x.id === f.id)?.tip ?? null) : null;
    }
    if (!text && fl.tillSpots.includes(Math.floor(ty) * fl.layout.w + Math.floor(tx))) text = 'Till spot · whoever is on the till role works from here';
    if (!text) {
      const z = fl.zones.find((x) => !x.owned && tx >= x.x && tx < x.x + x.w && ty >= x.y && ty < x.y + x.h && fl.layout.grid[Math.floor(ty) * fl.layout.w + Math.floor(tx)]?.kind === 'locked');
      if (z) text = `${z.name} · click to see the upgrade`;
    }
    setTip(text ? { x: e.clientX - box.left + 12, y: e.clientY - box.top + 12, text } : null);
  };

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const g = useGame.getState();
    const fl = g.floor;
    if (!fl) return;
    const { tx, ty } = locate(e);
    const x = Math.floor(tx), y = Math.floor(ty);
    const tool = g.tool;
    const piece = pieceAt(y * fl.layout.w + x);
    if (tool.mode === 'place' && buildActive()) {
      // Build tab: place the piece being held.
      simClient.send({ t: 'place', type: tool.type, x, y, rot: tool.rot, category: tool.category, grade: tool.grade });
      // A piece with a limit (the till) puts the tool down once you have the most allowed.
      const def = fl.catalogue.items.find((i) => i.id === tool.type);
      const have = [...fl.layout.fixtures, ...fl.layout.decor].filter((p) => p.type === tool.type).length;
      if (def?.maxCount !== undefined && have + 1 >= def.maxCount) useGame.setState({ tool: { mode: 'select' } });
      return;
    }
    if (tool.mode === 'move') {
      // On a red spot the piece stays in hand; the sim says why it cannot go there.
      const blocked = ghostFor()?.ok === false;
      simClient.send({ t: 'move', id: tool.id, x, y, rot: tool.rot });
      if (!blocked) useGame.setState({ tool: { mode: 'select' }, selectedId: tool.id });
      return;
    }
    // Clicking a person opens their panel (till or restock); clicking a piece selects it; clicking anywhere else deselects.
    const who = g.frame?.staff.find((st) => Math.hypot(st.x - tx, st.y - ty) < 0.5);
    if (who) { useGame.setState({ selectedStaffId: who.id, selectedId: null }); return; }
    if (piece) { useGame.setState({ selectedId: piece.id, selectedStaffId: null }); return; }
    if (g.selectedId !== null || g.selectedStaffId !== null) useGame.setState({ selectedId: null, selectedStaffId: null });
    if (buildActive()) return;
    const kind = fl.layout.grid[y * fl.layout.w + x]?.kind;
    // Clicking a closed bay opens the Store tab.
    if (kind === 'locked') openWindow('store');
  };

  // Right-click in build mode puts the tool down.
  const onContext = (e: React.MouseEvent) => {
    const tool = useGame.getState().tool;
    if (tool.mode === 'select') return;
    e.preventDefault();
    useGame.setState({ tool: { mode: 'select' } });
  };

  return (
    <div className="floorwrap" ref={wrapRef}>
      <div className="floorbox">
        <canvas ref={canvasRef} className="floor" aria-label="Shop floor" onMouseMove={onMove} onMouseLeave={() => { setTip(null); useGame.setState({ hover: null }); }} onClick={onClick} onContextMenu={onContext} />
        <PiecePopup tile={tile} />
        <StaffPopup tile={tile} />
        {tip && <div className="tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
      </div>
    </div>
  );
}
