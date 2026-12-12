/** The management windows: one per header icon, each with a hotkey. Change a key here and the header, tooltips and handler follow. */
export type WindowId = 'build' | 'licenses' | 'stock' | 'hits' | 'staff' | 'store' | 'today' | 'dev';

export interface WindowSpec {
  id: WindowId;
  title: string;
  /** Lower-case key that toggles it (not while typing in a field). */
  key: string;
  /** Preferred width in px; the window shrinks to fit a small screen. */
  width: number;
  /** Only offered when running from `npm run dev`. */
  devOnly?: boolean;
}

export const WINDOWS: WindowSpec[] = [
  { id: 'build', title: 'Build', key: 'b', width: 640 },
  { id: 'licenses', title: 'Licenses', key: 'l', width: 760 },
  { id: 'stock', title: 'Stock', key: 's', width: 880 },
  { id: 'hits', title: 'Hit titles', key: 'h', width: 880 },
  { id: 'staff', title: 'Staff', key: 't', width: 720 },
  { id: 'store', title: 'Store', key: 'o', width: 720 },
  { id: 'today', title: 'Today', key: 'd', width: 720 },
  { id: 'dev', title: 'Dev', key: '`', width: 560, devOnly: true },
];

export const SHOWN_WINDOWS = WINDOWS.filter((w) => !w.devOnly || import.meta.env.DEV);
export const windowSpec = (id: WindowId) => WINDOWS.find((w) => w.id === id)!;
export const windowForKey = (key: string) => SHOWN_WINDOWS.find((w) => w.key === key.toLowerCase());
