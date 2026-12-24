/**
 * URL routing utilities for the app's deep-link routes (mobile deck, workspace).
 * Page names live in the pathname; hash carries per-page state.
 */
export { pushAppUrl, subscribeAppUrl } from './appRoute';
export { isMobileHash, parseMobileHash, writeMobileHash } from './mobileRoute';
export { parseDojoHash, writeDojoHash } from './dojoRoute';
export type { DojoHashTarget } from './dojoRoute';
export { parseVimHash, writeVimHash } from './vimRoute';
