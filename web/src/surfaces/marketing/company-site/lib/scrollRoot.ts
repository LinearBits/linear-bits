/**
 * The landing page scrolls inside its own container (the app viewport clips
 * the window), so scroll-driven UI reads and drives this element instead of
 * `window`. Falls back to the document scroller when rendered standalone.
 */
export const SCROLL_ROOT_ATTR = 'data-company-scroll-root';

export function companyScrollRoot(): HTMLElement {
  return (
    document.querySelector<HTMLElement>(`[${SCROLL_ROOT_ATTR}]`) ??
    (document.scrollingElement as HTMLElement | null) ??
    document.documentElement
  );
}

/** Scroll events on an element do not bubble; capture them at the document. */
export function onAnyScroll(listener: () => void): () => void {
  const options = { capture: true, passive: true } as const;
  document.addEventListener('scroll', listener, options);
  return () => document.removeEventListener('scroll', listener, options);
}
