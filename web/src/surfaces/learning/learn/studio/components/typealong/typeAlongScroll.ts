import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';

/**
 * Session-keyed scroll bridge. The code surface node registers how to scroll a
 * section into view; sibling nodes (e.g. the section Map) ask it to jump —
 * without any DOM coupling leaking into the pure session store.
 */
type SectionScroller = (sectionIndex: number) => void;

const TYPE_ALONG_SCROLL_TOKEN = createRuntimeToken<Map<string, SectionScroller>>(
  'learning/type-along-scroll',
);

function scrollersOf(runtime: AppRuntime): Map<string, SectionScroller> {
  return runtime.get(TYPE_ALONG_SCROLL_TOKEN, () => new Map<string, SectionScroller>());
}

export function registerSurfaceScroll(
  runtime: AppRuntime,
  sessionId: string,
  fn: SectionScroller,
): () => void {
  const scrollers = scrollersOf(runtime);
  scrollers.set(sessionId, fn);
  return () => {
    if (scrollers.get(sessionId) === fn) scrollers.delete(sessionId);
  };
}

export function scrollToSection(
  runtime: AppRuntime,
  sessionId: string,
  sectionIndex: number,
): void {
  scrollersOf(runtime).get(sessionId)?.(sectionIndex);
}
