/** Long enough for a slow route chunk; short enough that a stuck route cannot hide the app. */
const HOLD_LIMIT_MS = 8_000;

/**
 * Production prerenders each sitemap route into `#root` as
 * `.seo-prerender-shell` (scripts/production-server/spaShell.mjs) for crawlers
 * that never run JavaScript. React replacing it on mount with the route
 * skeleton read to a first-time visitor as the page loading twice: text, then
 * a skeleton, then the page. This lifts the prerender out of `#root` before
 * React renders and keeps it over the app until the route paints content of
 * its own (no `[data-route-skeleton]` left), so the visitor sees text, then
 * the page.
 *
 * The held copy is inert and hidden from assistive tech: the live app behind
 * it is what a screen reader reads. Returns a release for tests and callers
 * that already know the route is ready.
 */
export function holdPrerenderShell(
  rootElement: HTMLElement,
  limitMs = HOLD_LIMIT_MS,
): (() => void) | null {
  const shell = Array.from(rootElement.children).find((child) =>
    child.classList.contains('seo-prerender-shell'),
  );
  if (!(shell instanceof HTMLElement)) return null;
  const host = rootElement.ownerDocument.body;
  shell.setAttribute('aria-hidden', 'true');
  shell.setAttribute('data-prerender-hold', '');
  shell.inert = true;
  // .boot-shell is already fixed over the viewport; it needs its own paper and
  // a layer above the app chrome now that the app renders underneath it.
  shell.style.zIndex = '70';
  shell.style.background = '#f7faf9';
  host.append(shell);

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    observer.disconnect();
    window.clearTimeout(timer);
    shell.remove();
  };
  const routePainted = () =>
    rootElement.querySelector('[data-route-skeleton]') === null &&
    (rootElement.textContent ?? '').trim().length > 0;
  const observer = new MutationObserver(() => {
    if (routePainted()) release();
  });
  observer.observe(rootElement, { childList: true, subtree: true });
  const timer = window.setTimeout(release, limitMs);
  return release;
}
