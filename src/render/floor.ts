import type { FurnitureItem } from '../content/schemas';
import type { RenderFrame } from '../sim/snapshot';
import type { SimState } from '../sim/state';
import { blend } from './blend';
import { palette } from './palette';

/** The tile size the sizes below were drawn for; everything scales from it. */
const BASE_TILE = 48;
export const MIN_TILE = 16;

export interface DrawExtras {
  debugLabels?: boolean;
  floats?: { cents: number; x: number; y: number; progress: number }[];
  /** Build mode: the piece being placed (green if it fits, red if not) and the piece selected. */
  ghost?: { tiles: number[]; ok: boolean; color?: string; spots?: number[] };
  selected?: number[];
  /** The staff member whose panel is open: drawn with an extra ring. */
  selectedStaffId?: number | null;
}

/** A bay that can be opened, as a rectangle of the grid (tile units). */
export interface Zone { id: string; name: string; cost: number; owned: boolean; requires: string[]; x: number; y: number; w: number; h: number }

export interface FloorLayout {
  layout: Pick<SimState['store'], 'w' | 'h' | 'grid' | 'fixtures' | 'decor'>;
  catalogue: { items: FurnitureItem[]; sellBackShare: number };
  zones: Zone[];
  /** The tiles to work a till from. */
  tillSpots: number[];
  genreColors: Record<string, [string, string]>;
  /** A short label per genre, drawn along its shelves. */
  genreShort: Record<string, string>;
  segmentColors: Record<string, string>;
}

/** Draws the floor in layers (M0 spec §7). The static layer is cached on an offscreen canvas. */
export class FloorRenderer {
  private staticLayer: HTMLCanvasElement | null = null;
  private dpr = 1;
  /** Pixels per tile (CSS pixels). Set by resize(). */
  tile = BASE_TILE;

  constructor(private canvas: HTMLCanvasElement, private floor: FloorLayout) {}

  /** Fits the whole warehouse into availW x availH CSS pixels, as large as whole tiles allow. */
  resize(availW: number, availH: number): void {
    const { w, h } = this.floor.layout;
    this.dpr = window.devicePixelRatio || 1;
    this.tile = Math.max(MIN_TILE, Math.floor(Math.min(availW / w, availH / h)));
    this.canvas.width = w * this.tile * this.dpr;
    this.canvas.height = h * this.tile * this.dpr;
    this.canvas.style.width = `${w * this.tile}px`;
    this.canvas.style.height = `${h * this.tile}px`;
    this.staticLayer = null;
  }

  /** Redraws the cached static layer next frame (the colour theme changed). */
  invalidate(): void { this.staticLayer = null; }

  /** Scale for sizes written for the 48px tile. */
  private get k(): number { return this.tile / BASE_TILE; }

  private buildStatic(): HTMLCanvasElement {
    const { w, h, grid } = this.floor.layout;
    const TILE = this.tile, k = this.k;
    const c = document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const t = grid[y * w + x]!;
        const px = x * TILE, py = y * TILE;
        // Street: the bottom row is road, the row above it pavement.
        const road = t.kind === 'street' && y === h - 1;
        g.fillStyle = t.kind === 'wall' ? palette.wall : t.kind === 'locked' ? palette.locked : t.kind === 'street' ? (road ? palette.road : palette.pavement) : palette.floor;
        g.fillRect(px, py, TILE, TILE);
        if (road) {
          // A dashed centre line.
          g.fillStyle = palette.roadLine;
          g.fillRect(px + TILE * 0.2, py + TILE / 2 - 2 * k, TILE * 0.6, 4 * k);
        } else if (t.kind === 'street') {
          g.strokeStyle = palette.pavementLine;
          g.lineWidth = 1;
          g.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        } else if (t.kind === 'locked') {
          // Bare warehouse: hatched, no grid.
          g.strokeStyle = palette.lockedHatch;
          g.lineWidth = 1;
          g.beginPath();
          for (let d = 0; d < TILE * 2; d += TILE / 4) {
            g.moveTo(px + Math.min(d, TILE), py + Math.max(0, d - TILE));
            g.lineTo(px + Math.max(0, d - TILE), py + Math.min(d, TILE));
          }
          g.stroke();
        } else if (t.kind !== 'wall') {
          g.strokeStyle = palette.gridLine;
          g.lineWidth = 1;
          g.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        }
        if (t.kind === 'entrance') {
          g.fillStyle = palette.entrance;
          g.fillRect(px, py + TILE - 6 * k, TILE, 6 * k);
        }
        if (t.kind === 'plant') {
          g.fillStyle = palette.plant;
          g.beginPath();
          g.arc(px + TILE / 2, py + TILE / 2, TILE * 0.22, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    this.drawWalls(g);
    this.drawZones(g);
    return c;
  }

  /**
   * Walls are not tiles: the shop floor runs right to its edge and a border is drawn on every
   * tile side that meets closed warehouse, the street or the edge of the map. The door's tile is left open.
   */
  private drawWalls(g: CanvasRenderingContext2D): void {
    const { w, h, grid } = this.floor.layout;
    const TILE = this.tile, bw = Math.max(2, Math.round(3 * this.k));
    const inShop = (x: number, y: number) => {
      const kind = grid[y * w + x]?.kind;
      return kind === 'floor' || kind === 'plant' || kind === 'fixture' || kind === 'entrance';
    };
    const closed = (x: number, y: number) => x < 0 || y < 0 || x >= w || y >= h || !inShop(x, y);
    g.fillStyle = palette.wallLine;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!inShop(x, y) || grid[y * w + x]!.kind === 'entrance') continue;
        const px = x * TILE, py = y * TILE;
        if (closed(x, y - 1)) g.fillRect(px, py, TILE, bw);
        if (closed(x, y + 1)) g.fillRect(px, py + TILE - bw, TILE, bw);
        if (closed(x - 1, y)) g.fillRect(px, py, bw, TILE);
        if (closed(x + 1, y)) g.fillRect(px + TILE - bw, py, bw, TILE);
      }
    }
  }

  /** Dashed outline and a price tag on each bay that is still closed. */
  private drawZones(g: CanvasRenderingContext2D): void {
    const TILE = this.tile, k = this.k;
    const { w: gw, grid } = this.floor.layout;
    // Each closed tile belongs to one bay, so the outlines never overlap: the plain bays claim
    // theirs first, and the bays that join two others get what is left.
    const claimed = new Set<number>();
    const bounds = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
    for (const z of [...this.floor.zones].sort((a, b) => a.requires.length - b.requires.length)) {
      if (z.owned) continue;
      const b = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
      for (let y = z.y; y < z.y + z.h; y++) for (let x = z.x; x < z.x + z.w; x++) {
        const t = y * gw + x;
        if (grid[t]?.kind !== 'locked' || claimed.has(t)) continue;
        claimed.add(t);
        b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y);
      }
      if (b.x1 >= 0) bounds.set(z.id, b);
    }
    for (const z of this.floor.zones) {
      const b = bounds.get(z.id);
      if (z.owned || !b) continue;
      const ready = z.requires.every((r) => this.floor.zones.find((x) => x.id === r)?.owned);
      g.save();
      g.globalAlpha = ready ? 1 : 0.55;
      g.setLineDash([8 * k, 6 * k]);
      g.lineWidth = 2;
      g.strokeStyle = palette.zone;
      g.strokeRect(b.x0 * TILE + 2, b.y0 * TILE + 2, (b.x1 - b.x0 + 1) * TILE - 4, (b.y1 - b.y0 + 1) * TILE - 4);
      g.setLineDash([]);
      g.fillStyle = palette.zone;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const cx = ((b.x0 + b.x1 + 1) / 2) * TILE, cy = ((b.y0 + b.y1 + 1) / 2) * TILE;
      g.font = `bold ${Math.round(18 * k)}px system-ui, sans-serif`;
      g.fillText(z.name, cx, cy - 12 * k);
      g.font = `${Math.round(14 * k)}px system-ui, sans-serif`;
      g.fillText(`Expand · $${(z.cost / 100).toLocaleString('en-US')}`, cx, cy + 10 * k);
      g.restore();
    }
  }

  /**
   * Draws `frame`, with tokens placed `alpha` of the way from where they were in `prev`
   * (so motion stays smooth when frames arrive less often than the screen refreshes).
   * Anything not in `prev` (just arrived) is drawn where it is.
   */
  draw(frame: RenderFrame | null, prev: RenderFrame | null = null, alpha = 1, extras: DrawExtras = {}): void {
    if (frame && prev && alpha < 1) frame = blend(frame, prev, alpha);
    const g = this.canvas.getContext('2d')!;
    const TILE = this.tile, k = this.k;
    if (!this.staticLayer) this.staticLayer = this.buildStatic();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.staticLayer, 0, 0);
    g.scale(this.dpr, this.dpr);

    const fill = new Map(frame?.fixtures.map((f) => [f.id, f.fill]));
    const { w } = this.floor.layout;
    // The two work spots beside each till: stand the owner here to serve. While a till is in
    // hand, the spots it would have are shown instead.
    for (const tile of extras.ghost?.spots ?? this.floor.tillSpots) this.drawSpot(g, tile);
    for (const f of this.floor.layout.fixtures) {
      for (const tile of f.tiles) {
        const px = (tile % w) * TILE + 6 * k, py = Math.floor(tile / w) * TILE + 7 * k;
        const fw = TILE - 12 * k, fh = TILE - 14 * k;
        if (f.kind === 'shelf') {
          const [light, dark] = this.floor.genreColors[f.genre ?? ''] ?? ['#999', '#777'];
          g.fillStyle = palette.emptyShelf;
          g.fillRect(px, py, fw, fh);
          // Book spines fill from the left as stock rises.
          const filled = Math.round(fw * (fill.get(f.id) ?? 0));
          const sp = 7 * k, bk = 5 * k;
          for (let x = 0; x < filled; x += sp) {
            g.fillStyle = light;
            g.fillRect(px + x, py, Math.min(bk, filled - x), fh);
            g.fillStyle = dark;
            g.fillRect(px + x + bk, py, Math.min(2 * k, Math.max(0, filled - x - bk)), fh);
          }
        } else if (f.kind === 'feature') {
          g.fillStyle = palette.feature;
          g.fillRect(px, py, fw, fh);
          g.fillStyle = palette.featureTop;
          g.fillRect(px + 4 * k, py + 4 * k, fw - 8 * k, (fh - 8 * k) * (fill.get(f.id) ?? 0));
        } else {
          g.fillStyle = palette.till;
          g.fillRect(px, py + 6 * k, fw, fh - 12 * k);
          g.fillStyle = palette.tillText;
          g.font = `bold ${Math.round(14 * k)}px system-ui, sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('$', px + fw / 2, py + fh / 2);
        }
      }
    }
    // The genre's name along each shelf: thirty colours cannot be told apart.
    for (const f of this.floor.layout.fixtures) {
      if (f.kind !== 'shelf') continue;
      const xs = f.tiles.map((t) => t % w), ys = f.tiles.map((t) => Math.floor(t / w));
      const wide = (Math.max(...xs) - Math.min(...xs) + 1) * TILE, tall = (Math.max(...ys) - Math.min(...ys) + 1) * TILE;
      const label = this.floor.genreShort[f.genre ?? ''] ?? '';
      g.save();
      g.translate(Math.min(...xs) * TILE + wide / 2, Math.min(...ys) * TILE + tall / 2);
      if (tall > wide) g.rotate(-Math.PI / 2);
      g.font = `bold ${Math.max(8, Math.round(12 * k))}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = Math.max(2, 3 * k);
      g.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      g.fillStyle = '#ffffff';
      const max = Math.max(wide, tall) - 8 * k;
      g.strokeText(label, 0, 0, max);
      g.fillText(label, 0, 0, max);
      g.restore();
    }
    // Used shelves carry a small "U" on their first tile.
    for (const f of this.floor.layout.fixtures) {
      if (f.kind !== 'shelf' || f.grade !== 'used') continue;
      const t = f.tiles[0]!;
      g.fillStyle = '#ffffff';
      g.strokeStyle = palette.wall;
      g.lineWidth = 2 * k;
      g.font = `bold ${Math.round(12 * k)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const ux = (t % w) * TILE + TILE - 10 * k, uy = Math.floor(t / w) * TILE + 11 * k;
      g.strokeText('U', ux, uy);
      g.fillText('U', ux, uy);
    }
    if (frame) { this.drawCustomers(g, frame); this.drawStaff(g, frame, extras.selectedStaffId ?? null); }
    this.drawBuild(g, extras);
    if (frame && extras.debugLabels) this.drawLabels(g, frame);
    for (const f of extras.floats ?? []) {
      // Rises 40px and fades out over its life; `progress` is 0..1.
      g.globalAlpha = 1 - f.progress;
      g.fillStyle = palette.markerHappy;
      g.font = `bold ${Math.round(16 * k)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'bottom';
      g.fillText(`+$${(f.cents / 100).toFixed(2)}`, f.x * TILE, f.y * TILE - f.progress * 40 * k);
      g.globalAlpha = 1;
    }
  }

  private drawSpot(g: CanvasRenderingContext2D, tile: number): void {
    const { w } = this.floor.layout;
    const TILE = this.tile, k = this.k;
    const px = (tile % w) * TILE + 3 * k, py = Math.floor(tile / w) * TILE + 3 * k, sz = TILE - 6 * k;
    g.fillStyle = 'rgba(31, 138, 138, 0.16)';
    g.fillRect(px, py, sz, sz);
    g.strokeStyle = palette.ownerOutline;
    g.lineWidth = 2 * k;
    g.setLineDash([6 * k, 4 * k]);
    g.strokeRect(px, py, sz, sz);
    g.setLineDash([]);
  }

  /** Outlines for build mode: the selected piece, and the ghost of the piece being placed. */
  private drawBuild(g: CanvasRenderingContext2D, extras: DrawExtras): void {
    const { w } = this.floor.layout;
    const TILE = this.tile, k = this.k;
    const rect = (tile: number) => [(tile % w) * TILE, Math.floor(tile / w) * TILE] as const;
    if (extras.selected) {
      g.strokeStyle = '#f5c542';
      g.lineWidth = 3 * k;
      for (const t of extras.selected) { const [x, y] = rect(t); g.strokeRect(x + 1.5 * k, y + 1.5 * k, TILE - 3 * k, TILE - 3 * k); }
    }
    if (extras.ghost) {
      for (const t of extras.ghost.tiles) {
        const [x, y] = rect(t);
        g.globalAlpha = 0.55;
        g.fillStyle = extras.ghost.ok ? (extras.ghost.color ?? '#2e8b57') : '#c8453c';
        g.fillRect(x + 3 * k, y + 3 * k, TILE - 6 * k, TILE - 6 * k);
        g.globalAlpha = 1;
        g.strokeStyle = extras.ghost.ok ? '#1d5e3a' : '#8a2a22';
        g.lineWidth = 2 * k;
        g.strokeRect(x + 3 * k, y + 3 * k, TILE - 6 * k, TILE - 6 * k);
      }
    }
  }

  private drawLabels(g: CanvasRenderingContext2D, frame: RenderFrame): void {
    const TILE = this.tile;
    g.font = `${Math.round(10 * this.k)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    for (const cu of frame.customers) {
      g.fillStyle = '#1d1d1f';
      g.fillText(`${cu.phase} ${cu.segment.slice(0, 4)}`, cu.x * TILE, cu.y * TILE + TILE * 0.3 + 2);
    }
  }

  /** Staff are dark with a yellow outline; the owner is white with a teal outline (GDD §6.0). */
  private drawStaff(g: CanvasRenderingContext2D, frame: RenderFrame, selectedId: number | null): void {
    const TILE = this.tile, k = this.k;
    for (const st of frame.staff) {
      const ring = st.isOwner ? '#1aa6a0' : palette.staffOutline;
      const x = st.x * TILE, y = st.y * TILE, r = TILE * 0.38;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = st.isOwner ? '#ffffff' : palette.staff;
      g.fill();
      // A heavy ring with a thin dark edge, so staff stand out from the (smaller, softer) customers.
      g.lineWidth = 4.5 * k;
      g.strokeStyle = ring;
      g.stroke();
      g.beginPath();
      g.arc(x, y, r + 2.5 * k, 0, Math.PI * 2);
      g.lineWidth = 1 * k;
      g.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      g.stroke();
      if (st.id === selectedId) {
        g.beginPath();
        g.arc(x, y, r + 7 * k, 0, Math.PI * 2);
        g.lineWidth = 2.5 * k;
        g.strokeStyle = '#f5c542';
        g.setLineDash([5 * k, 4 * k]);
        g.stroke();
        g.setLineDash([]);
      }
      // Role badge: $ for the till, a few book spines for restocking.
      const br = TILE * 0.17, bx = x + r * 0.8, by = y - r * 0.8;
      g.beginPath();
      g.arc(bx, by, br, 0, Math.PI * 2);
      g.fillStyle = ring;
      g.fill();
      g.lineWidth = 1.5 * k;
      g.strokeStyle = palette.tillText;
      g.stroke();
      g.fillStyle = palette.tillText;
      if (st.role === 'till') {
        g.font = `bold ${Math.round(br * 1.5)}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('$', bx, by + 0.5 * k);
      } else {
        const w = br * 0.4, h = br * 1.2;
        for (let i = -1; i <= 1; i++) g.fillRect(bx + i * w * 1.3 - w / 2, by - h / 2 + (i === 0 ? -0.15 * h : 0), w, h);
      }
    }
  }

  /** Tokens (M0 spec §7 layer 3): small, softened segment-coloured circles with a thin white outline. */
  private drawCustomers(g: CanvasRenderingContext2D, frame: RenderFrame): void {
    const TILE = this.tile, k = this.k;
    const r = TILE * 0.22;
    for (const cu of frame.customers) {
      // Customers don't block each other, so spread overlapping tokens a little (by id, no randomness).
      const ox = (((cu.id * 37) % 9) - 4) * k, oy = (((cu.id * 53) % 9) - 4) * k;
      const cx = cu.x * TILE + ox, cy = cu.y * TILE + oy;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      // Customers are small and a little see-through: staff are the ones that should catch the eye.
      g.globalAlpha = 0.88;
      g.fillStyle = this.floor.segmentColors[cu.segment] ?? '#888';
      g.fill();
      g.lineWidth = 1.5 * k;
      g.strokeStyle = palette.tokenOutline;
      g.stroke();
      g.globalAlpha = 1;
      if (cu.marker === 'unmet' || cu.marker === 'happy' || cu.marker === 'waiting') {
        const glyph = cu.marker === 'unmet' ? '!' : cu.marker === 'happy' ? '$' : '…';
        g.fillStyle = cu.marker === 'unmet' ? palette.markerUnmet : cu.marker === 'happy' ? palette.markerHappy : palette.markerBrowse;
        g.font = `bold ${Math.round(15 * k)}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'bottom';
        g.fillText(glyph, cx, cy - r - 1);
      }
      if (cu.marker === 'browse') {
        g.save();
        g.setLineDash([3 * k, 3 * k]);
        g.strokeStyle = palette.markerBrowse;
        g.beginPath();
        g.arc(cx, cy, r + 5 * k, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
    }
  }
}
