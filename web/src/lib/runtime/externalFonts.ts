/**
 * Web fonts, served from this origin.
 *
 * Every face used to come from fonts.googleapis.com / fonts.gstatic.com, so a
 * visitor's IP reached Google on page load, before any consent choice. The
 * faces are now committed under public/fonts (latin subset, SIL OFL and
 * compatible licences beside them) by `npm run fetch-self-hosted-fonts`, which
 * writes one stylesheet per family. This module only decides which of those
 * stylesheets a page asks for; nothing here contacts a third party.
 */

/** The faces every page uses: Outfit (UI), DM Sans (studio prose), Space Mono. */
export const BASE_FONT_STYLESHEET = '/fonts/base.css';

/**
 * The base families as Google Fonts css2 `family=` specs — what the fetch
 * script downloads into base.css. scripts/generate-themes.mjs and the theme
 * registry test parse the `family=` parameters out of this file to subtract
 * them from per-theme requests, so keep them in this query form.
 */
const BASE_FONT_FAMILY_QUERY =
  '?family=Outfit:wght@200..700&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600&family=Space+Mono:wght@400;700';

/** `BASE_FONT_FAMILY_QUERY` as a list of family specs. */
export function baseFontFamilySpecs(): string[] {
  return BASE_FONT_FAMILY_QUERY.slice(1)
    .split('&')
    .map((part) => part.replace(/^family=/, ''));
}

/**
 * A Google Fonts `css2` family spec (`Plus+Jakarta+Sans:wght@400;500`) → the
 * self-hosted stylesheet the fetch script wrote for that family.
 */
export function fontStylesheetHref(familySpec: string): string {
  const family = decodeURIComponent(familySpec.split(':')[0]!.replace(/\+/g, ' '));
  return `/fonts/${family.trim().toLowerCase().replace(/\s+/g, '-')}.css`;
}

/** Append `<link rel="stylesheet">` once per id. */
export function ensureFontStylesheet(id: string, href: string, targetDocument?: Document): void {
  const activeDocument = targetDocument ?? (typeof document === 'undefined' ? null : document);
  if (!activeDocument || activeDocument.getElementById(id)) return;
  const link = activeDocument.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  activeDocument.head.appendChild(link);
}

export function ensureBaseFontsLoaded(targetDocument?: Document): void {
  ensureFontStylesheet('linear-fonts-base', BASE_FONT_STYLESHEET, targetDocument);
}

/** Warm editorial display serif (Fraunces, self-hosted SIL OFL) for Memory Language & Dashboard. */
export function ensureEditorialFontsLoaded(targetDocument?: Document): void {
  ensureFontStylesheet('linear-fonts-fraunces', '/fonts/fraunces.css', targetDocument);
}

/** Off the critical path: first paint uses the fallback stacks, then swaps. */
export function scheduleBaseFontsLoaded(targetDocument?: Document): void {
  const run = () => {
    ensureBaseFontsLoaded(targetDocument);
    ensureEditorialFontsLoaded(targetDocument);
  };
  const idle = (globalThis as { requestIdleCallback?: typeof requestIdleCallback })
    .requestIdleCallback;
  if (typeof idle === 'function') {
    idle(run, { timeout: 2500 });
    return;
  }
  setTimeout(run, 1);
}
