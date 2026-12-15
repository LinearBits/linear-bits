/**
 * Defer the heavy theme pack + studio shell CSS off the HTML-splash boot path.
 * Mint SaaS tokens and landing chrome stay in main.tsx for first paint.
 *
 * Shell aliases, radii and fonts live in index.css for initial menus and
 * notifications. The studio stylesheet imports the remaining tokens so
 * components and the tokens they need arrive together.
 */

import { memoizeCssImport } from './memoizeCssImport';

const loadThemePacksCss = memoizeCssImport(() => import('./themes/index.css'));
const loadThemeShellCss = memoizeCssImport(() => import('./theme.css'));

/** All theme preset token blocks (`themes/index.css`). */
export function ensureThemePacksCssLoaded(): Promise<unknown> {
  return loadThemePacksCss();
}

/** Base tokens + studio / canvas / shared chrome (`theme.css` → `tokens.css`). */
export function ensureThemeShellCssLoaded(): Promise<unknown> {
  return loadThemeShellCss();
}

/** Idempotent: load both deferred CSS bundles. */
export function ensureDeferredThemeCssLoaded(): Promise<unknown[]> {
  return Promise.all([ensureThemePacksCssLoaded(), ensureThemeShellCssLoaded()]);
}
