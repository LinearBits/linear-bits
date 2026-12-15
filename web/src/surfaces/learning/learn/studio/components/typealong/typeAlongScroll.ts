/**
 * Session-keyed scroll bridge. The code surface node registers how to scroll a
 * section into view; sibling nodes (e.g. the section Map) ask it to jump —
 * without any DOM coupling leaking into the pure session store.
 */
const scrollers = new Map<string, (sectionIndex: number) => void>();

export function registerSurfaceScroll(
  sessionId: string,
  fn: (sectionIndex: number) => void,
): () => void {
  scrollers.set(sessionId, fn);
  return () => {
    if (scrollers.get(sessionId) === fn) scrollers.delete(sessionId);
  };
}

export function scrollToSection(sessionId: string, sectionIndex: number): void {
  scrollers.get(sessionId)?.(sectionIndex);
}
