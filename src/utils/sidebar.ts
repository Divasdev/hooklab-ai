import { createLocalStore } from './localStore';

/** Kept per account and device. Null means "whatever fits the window". */
export const sidebarStore = createLocalStore(
  'hooklab_sidebar',
  (value): 'open' | 'narrow' | null =>
    value === 'open' || value === 'narrow' ? value : null,
  { everywhere: true },
);
