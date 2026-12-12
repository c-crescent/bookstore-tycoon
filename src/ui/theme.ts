import { palette, type PaletteKey } from '../render/palette';

/** The colours of one dark theme: the page chrome (CSS variables) and the shop floor (canvas palette). */
export interface Theme {
  id: string;
  name: string;
  blurb: string;
  ui: { page: string; panel: string; raised: string; border: string; text: string; muted: string; accent: string; accentText: string; warn: string; good: string };
  floor: { floor: string; grid: string; wall: string; locked: string; hatch: string; street: string; road: string; line: string; till: string };
}

export const THEMES: Theme[] = [
  {
    id: 'midnight-ink', name: 'Midnight Ink', blurb: 'Cool and blue-leaning',
    ui: { page: '#141a26', panel: '#1d2535', raised: '#26304a', border: '#34405c', text: '#e6e9f2', muted: '#98a3bd', accent: '#7aa2ff', accentText: '#0e1422', warn: '#ff7f8a', good: '#5fd3a0' },
    floor: { floor: '#1b2335', grid: '#25304a', wall: '#0b0f18', locked: '#161d2c', hatch: '#1f2840', street: '#2b3550', road: '#1d2438', line: '#5a6c9c', till: '#e6e9f2' },
  },
  {
    id: 'slate-gold', name: 'Slate & Gold', blurb: 'Closest to the original look',
    ui: { page: '#1e2128', panel: '#272b33', raised: '#2f343d', border: '#3d434e', text: '#ecebe7', muted: '#9aa0aa', accent: '#f5c542', accentText: '#1e2128', warn: '#ff7a70', good: '#5fcf8f' },
    floor: { floor: '#2a2f38', grid: '#343a45', wall: '#12141a', locked: '#22262d', hatch: '#2c313a', street: '#3a3f48', road: '#2b2f36', line: '#8a7a3a', till: '#ecebe7' },
  },
  {
    id: 'warm-charcoal', name: 'Warm Charcoal', blurb: 'Cosy reading-room feel',
    ui: { page: '#1f1c1a', panel: '#2a2623', raised: '#34302c', border: '#47413b', text: '#efe9df', muted: '#a39a8e', accent: '#e8b45a', accentText: '#1f1c1a', warn: '#f08a6a', good: '#8cc98a' },
    floor: { floor: '#2d2825', grid: '#3a3430', wall: '#141210', locked: '#25211f', hatch: '#2f2a27', street: '#403a35', road: '#2f2b28', line: '#8a7347', till: '#efe9df' },
  },
  {
    id: 'forest-study', name: 'Forest Study', blurb: 'Deep green and brass',
    ui: { page: '#16201c', panel: '#1f2c26', raised: '#293a32', border: '#38493f', text: '#e8eee9', muted: '#9aaaa0', accent: '#d9b44a', accentText: '#16201c', warn: '#ff8a7a', good: '#7ad9a0' },
    floor: { floor: '#22312a', grid: '#2d4037', wall: '#0c120f', locked: '#1a251f', hatch: '#243229', street: '#35483e', road: '#26342d', line: '#8a7a3a', till: '#e8eee9' },
  },
  {
    id: 'graphite-teal', name: 'Graphite & Teal', blurb: 'Neutral, lets the colours pop',
    ui: { page: '#181a1d', panel: '#212428', raised: '#2b2f34', border: '#3a3f46', text: '#e9ecef', muted: '#9aa1a9', accent: '#3fb8b0', accentText: '#0f1a19', warn: '#ff7a70', good: '#6ed39a' },
    floor: { floor: '#25282d', grid: '#30343a', wall: '#0e0f11', locked: '#1d1f23', hatch: '#272a2f', street: '#363a41', road: '#26292e', line: '#7a8087', till: '#e9ecef' },
  },
];

export const DEFAULT_THEME = THEMES[0]!.id;
const KEY = 'bookstore-tycoon.theme';

export function storedTheme(): string {
  try {
    const id = localStorage.getItem(KEY);
    if (id && THEMES.some((t) => t.id === id)) return id;
  } catch { /* storage unavailable: use the default */ }
  return DEFAULT_THEME;
}

/** Paints the page chrome (CSS variables) and the floor palette in a theme, and remembers the choice. */
export function applyTheme(id: string): void {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0]!;
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(t.ui)) root.setProperty(`--${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`, v);
  const f = t.floor;
  const next: Partial<Record<PaletteKey, string>> = {
    floor: f.floor, gridLine: f.grid, wall: f.wall, wallLine: t.ui.muted, locked: f.locked, lockedHatch: f.hatch,
    pavement: f.street, pavementLine: f.grid, road: f.road, roadLine: f.line,
    zone: t.ui.muted, till: f.till, tillText: t.ui.page, emptyShelf: t.ui.raised,
    staff: '#0b0c0e', markerBrowse: t.ui.text, markerUnmet: t.ui.warn, markerHappy: t.ui.good,
  };
  Object.assign(palette, next);
  try { localStorage.setItem(KEY, t.id); } catch { /* ignore */ }
}
