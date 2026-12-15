/**
 * Defer the heavy theme pack + studio shell CSS off the HTML-splash boot path.
 * Mint SaaS tokens and landing chrome stay in main.tsx for first paint.
 *
 * The shell's colour aliases live in index.css so the initial menus and
 * notifications have a background. The rest of the token layer stays
 * deferred with the studio rules in theme.css. Promoting all of
 * tokens.css to main.tsx costs 1.9 KiB gzip of render-blocking CSS against the
 * 0.2 KiB of headroom left under check:bundle-budget's 16 KiB cap. It is not
 * imported separately here on purpose — one import means no caller can pick up
 * the shell rules without the tokens they read.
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
