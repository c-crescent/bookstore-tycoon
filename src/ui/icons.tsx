import type { ReactNode } from 'react';
import type { WindowId } from './windows';

/** Simple line icons in the text colour (so they follow the theme), all on a 20×20 grid. */
const svg = (children: ReactNode) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block' }}>
    {children}
  </svg>
);

export const WINDOW_ICONS: Record<WindowId, ReactNode> = {
  // A hammer.
  build: svg(<><path d="M11.5 3.5 16.5 8.5 14.5 10.5 9.5 5.5Z" /><path d="M10.5 9 3.5 16" /><path d="M9.5 5.5 12 3 14 3 17 6 17 8" /></>),
  // A certificate with a seal.
  licenses: svg(<><rect x="3" y="3.5" width="14" height="10" rx="1.5" /><path d="M6.5 7h7M6.5 10h4" /><circle cx="14" cy="15" r="2" /><path d="m13 16.8-.6 2 1.6-.9 1.6.9-.6-2" /></>),
  // Three books.
  stock: svg(<><rect x="3.5" y="4" width="3.6" height="12" rx="0.8" /><rect x="8.2" y="4" width="3.6" height="12" rx="0.8" /><path d="m13.2 5.2 3.3-.9 2.4 11.2-3.3.9Z" transform="translate(-1.3 0)" /></>),
  // A star.
  hits: svg(<path d="m10 3 2.2 4.5 4.9.7-3.6 3.5.9 4.9L10 14.2 5.6 16.6l.9-4.9L2.9 8.2l4.9-.7Z" />),
  // Two people.
  staff: svg(<><circle cx="7.5" cy="7" r="2.6" /><path d="M2.5 16c0-3 2.3-4.8 5-4.8s5 1.8 5 4.8" /><circle cx="14" cy="7.8" r="2.1" /><path d="M14.5 11.4c2.1.2 3.5 1.7 3.5 4" /></>),
  // A shop front with an awning.
  store: svg(<><path d="M3 8.5 4.5 4h11L17 8.5" /><path d="M3 8.5c0 1.2 1 2 2.3 2s2.2-.8 2.2-2c0 1.2 1 2 2.5 2s2.5-.8 2.5-2c0 1.2.9 2 2.2 2S17 9.7 17 8.5" /><path d="M4.5 10.5V16.5h11V10.5" /><path d="M8.5 16.5v-3.5h3v3.5" /></>),
  // A bar chart.
  today: svg(<><path d="M3.5 16.5h13" /><rect x="4.5" y="10" width="2.8" height="6.5" rx="0.5" /><rect x="8.6" y="5.5" width="2.8" height="11" rx="0.5" /><rect x="12.7" y="8" width="2.8" height="8.5" rx="0.5" /></>),
  // A bug.
  dev: svg(<><ellipse cx="10" cy="11.5" rx="3.6" ry="4.8" /><path d="M10 6.7V16M6.4 11.5H3.5M16.5 11.5h-2.9M7 8 4.5 6M13 8l2.5-2M7 15l-2.5 2M13 15l2.5 2" /><path d="M8 5.5a2 2 0 0 1 4 0" /></>),
};
