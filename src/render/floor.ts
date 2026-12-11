import type { RenderFrame } from '../sim/snapshot';
import type { SimState } from '../sim/state';
import { blend } from './blend';
import { palette } from './palette';

export const TILE = 48;

export interface DrawExtras {
  debugLabels?: boolean;
  floats?: { cents: number; x: number; y: number; progress: number }[];
}

export interface FloorLayout {
  layout: Pick<SimState['store'], 'w' | 'h' | 'grid' | 'fixtures'>;
  categoryColors: Record<string, [string, string]>;
  segmentColors: Record<string, string>;
}

/** Draws the floor in layers (M0 spec §7). The static layer is cached on an offscreen canvas. */
export class FloorRenderer {
  private staticLayer: HTMLCanvasElement | null = null;
  private dpr = 1;

  constructor(private canvas: HTMLCanvasElement, private floor: FloorLayout) {}

  resize(): void {
    const { w, h } = this.floor.layout;
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = w * TILE * this.dpr;
    this.canvas.height = h * TILE * this.dpr;
    this.canvas.style.width = `${w * TILE}px`;
    this.canvas.style.height = `${h * TILE}px`;
    this.staticLayer = null;
  }

  private buildStatic(): HTMLCanvasElement {
    const { w, h, grid } = this.floor.layout;
    const c = document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const t = grid[y * w + x]!;
        const px = x * TILE, py = y * TILE;
        g.fillStyle = t.kind === 'wall' ? palette.wall : palette.floor;
        g.fillRect(px, py, TILE, TILE);
        if (t.kind !== 'wall') {
          g.strokeStyle = palette.gridLine;
          g.lineWidth = 1;
          g.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        }
        if (t.kind === 'entrance') {
          g.fillStyle = palette.entrance;
          g.fillRect(px, py + TILE - 6, TILE, 6);
        }
        if (t.kind === 'plant') {
          g.fillStyle = palette.plant;
          g.beginPath();
          g.arc(px + TILE / 2, py + TILE / 2, TILE * 0.22, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    return c;
  }

  /**
   * Draws `frame`, with tokens placed `alpha` of the way from where they were in `prev`
   * (so motion stays smooth when frames arrive less often than the screen refreshes).
   * Anything not in `prev` (just arrived) is drawn where it is.
   */
  draw(frame: RenderFrame | null, prev: RenderFrame | null = null, alpha = 1, extras: DrawExtras = {}): void {
    if (frame && prev && alpha < 1) frame = blend(frame, prev, alpha);
    const g = this.canvas.getContext('2d')!;
    if (!this.staticLayer) this.staticLayer = this.buildStatic();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.staticLayer, 0, 0);
    g.scale(this.dpr, this.dpr);

    const fill = new Map(frame?.fixtures.map((f) => [f.id, f.fill]));
    const { w } = this.floor.layout;
    for (const f of this.floor.layout.fixtures) {
      for (const tile of f.tiles) {
        const px = (tile % w) * TILE + 6, py = Math.floor(tile / w) * TILE + 7;
        const fw = TILE - 12, fh = TILE - 14;
        if (f.kind === 'shelf') {
          const [light, dark] = this.floor.categoryColors[f.category] ?? ['#999', '#777'];
          g.fillStyle = palette.emptyShelf;
          g.fillRect(px, py, fw, fh);
          // Book spines fill from the left as stock rises.
          const filled = Math.round(fw * (fill.get(f.id) ?? 0));
          for (let x = 0; x < filled; x += 7) {
            g.fillStyle = light;
            g.fillRect(px + x, py, Math.min(5, filled - x), fh);
            g.fillStyle = dark;
            g.fillRect(px + x + 5, py, Math.min(2, Math.max(0, filled - x - 5)), fh);
          }
        } else if (f.kind === 'feature') {
          g.fillStyle = palette.feature;
          g.fillRect(px, py, fw, fh);
          g.fillStyle = palette.featureTop;
          g.fillRect(px + 4, py + 4, fw - 8, (fh - 8) * (fill.get(f.id) ?? 0));
        } else {
          g.fillStyle = palette.till;
          g.fillRect(px, py + 6, fw, fh - 12);
          g.fillStyle = palette.tillText;
          g.font = 'bold 14px system-ui, sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('$', px + fw / 2, py + fh / 2);
        }
      }
    }
    if (frame) { this.drawCustomers(g, frame); this.drawStaff(g, frame); }
    if (frame && extras.debugLabels) this.drawLabels(g, frame);
    for (const f of extras.floats ?? []) {
      // Rises 40px and fades out over its life; `progress` is 0..1.
      g.globalAlpha = 1 - f.progress;
      g.fillStyle = palette.markerHappy;
      g.font = 'bold 16px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'bottom';
      g.fillText(`+$${(f.cents / 100).toFixed(2)}`, f.x * TILE, f.y * TILE - f.progress * 40);
      g.globalAlpha = 1;
    }
  }

  private drawLabels(g: CanvasRenderingContext2D, frame: RenderFrame): void {
    g.font = '10px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    for (const cu of frame.customers) {
      g.fillStyle = '#1d1d1f';
      g.fillText(`${cu.phase} ${cu.segment.slice(0, 4)}`, cu.x * TILE, cu.y * TILE + TILE * 0.3 + 2);
    }
  }

  /** Staff are dark with a yellow outline; the owner is white with a teal outline (GDD §6.0). */
  private drawStaff(g: CanvasRenderingContext2D, frame: RenderFrame): void {
    for (const st of frame.staff) {
      g.beginPath();
      g.arc(st.x * TILE, st.y * TILE, TILE * 0.3, 0, Math.PI * 2);
      g.fillStyle = st.isOwner ? '#ffffff' : palette.staff;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = st.isOwner ? '#1aa6a0' : palette.staffOutline;
      g.stroke();
    }
  }

  /** Tokens (M0 spec §7 layer 3): segment-coloured circles with a white outline. */
  private drawCustomers(g: CanvasRenderingContext2D, frame: RenderFrame): void {
    const r = TILE * 0.3;
    for (const cu of frame.customers) {
      // Customers don't block each other, so spread overlapping tokens a little (by id, no randomness).
      const ox = ((cu.id * 37) % 9) - 4, oy = ((cu.id * 53) % 9) - 4;
      const cx = cu.x * TILE + ox, cy = cu.y * TILE + oy;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fillStyle = this.floor.segmentColors[cu.segment] ?? '#888';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = palette.tokenOutline;
      g.stroke();
      if (cu.marker === 'unmet' || cu.marker === 'happy' || cu.marker === 'waiting') {
        const glyph = cu.marker === 'unmet' ? '!' : cu.marker === 'happy' ? '$' : '…';
        g.fillStyle = cu.marker === 'unmet' ? palette.markerUnmet : cu.marker === 'happy' ? palette.markerHappy : palette.markerBrowse;
        g.font = 'bold 15px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'bottom';
        g.fillText(glyph, cx, cy - r - 1);
      }
      if (cu.marker === 'browse') {
        g.save();
        g.setLineDash([3, 3]);
        g.strokeStyle = palette.markerBrowse;
        g.beginPath();
        g.arc(cx, cy, r + 5, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
    }
  }
}
