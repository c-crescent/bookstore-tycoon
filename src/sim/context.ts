import type { Content } from '../content/schemas';
import type { Nav } from './nav';

/** Read-only data every system gets besides the state: content and derived layout data. */
export interface SimContext {
  content: Content;
  nav: Nav;
}
