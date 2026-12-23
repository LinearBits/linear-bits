import { currentAppHref, parsePageFromPathname, subscribeAppUrl } from './appRoute';

const STATE_KEY = 'linearPublicPageScroll';
const ENTRY_KEY = 'linearPublicPageScrollKey';
const STORAGE_KEY = 'linearPublicPageScrollPositions';

type ScrollPosition = { href: string; top: number; left: number };

function readPersistedPositions(
  cache: { raw: string | null; map: Map<string, ScrollPosition> } | null,
): { raw: string | null; map: Map<string, ScrollPosition> } | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (cache && cache.raw === raw) return cache;
    return { raw, map: new Map<string, ScrollPosition>(JSON.parse(raw ?? '[]')) };
  } catch {
    return null;
  }
}

function scrollsVertically(element: HTMLElement): boolean {
  return /^(auto|scroll)$/.test(getComputedStyle(element).overflowY);
}

function pageScroller(root: HTMLElement): HTMLElement | undefined {
  return Array.from(root.querySelectorAll<HTMLElement>('*')).find(
    (element) => element.clientHeight > 0 && scrollsVertically(element),
  );
}

export function installPublicPageScroll(
  root: HTMLElement,
  isPublicPage: () => boolean,
): () => void {
  const positions = new Map<string, ScrollPosition>();
  let nextEntry = 0;

  const entryKey = (): string => {
    const existing: unknown = history.state?.[ENTRY_KEY];
    if (typeof existing === 'string') return existing;
    const key = `${Date.now().toString(36)}-${++nextEntry}`;
    const state: unknown = history.state;
    if (state === null || (typeof state === 'object' && !Array.isArray(state))) {
      history.replaceState({ ...state, [ENTRY_KEY]: key }, '');
    }
    return key;
  };

  const savedPosition = (
    key: string,
    persistedMap: Map<string, ScrollPosition> | undefined,
  ): ScrollPosition | undefined => {
    const position =
      positions.get(key) ??
      persistedMap?.get(key) ??
      (history.state?.[STATE_KEY] as ScrollPosition | undefined);
    return position?.href === currentAppHref() &&
      Number.isFinite(position.top) &&
      Number.isFinite(position.left)
      ? position
      : undefined;
  };

  let persistedCache: { raw: string | null; map: Map<string, ScrollPosition> } | null = null;
  const persistedPositions = (): Map<string, ScrollPosition> => {
    persistedCache = readPersistedPositions(persistedCache);
    return persistedCache?.map ?? new Map();
  };
  let activeHref = currentAppHref();
  let activePath = location.pathname;
  let activeKey = isPublicPage() ? entryKey() : '';
  let activePublic = isPublicPage();
  let activeScroller = pageScroller(root);
  let previousScroller: HTMLElement | undefined;
  let pending: ScrollPosition | undefined;
  let frame = 0;
  let requireNewScroller = false;

  const save = (scroller: HTMLElement) => {
    activeScroller = scroller;
    positions.set(activeKey, {
      href: activeHref,
      top: scroller.scrollTop,
      left: scroller.scrollLeft,
    });
    if (positions.size > 200) positions.delete(positions.keys().next().value!);
  };

  const persist = () => {
    if (!activePublic) return;
    const position = positions.get(activeKey);
    if (!position || position.href !== activeHref) return;
    // A traversal may snapshot history state before pagehide, but the entry key survives.
    try {
      const stored = persistedPositions();
      stored.delete(activeKey);
      stored.set(activeKey, position);
      const trimmed = [...stored].slice(-200);
      const raw = JSON.stringify(trimmed);
      sessionStorage.setItem(STORAGE_KEY, raw);
      persistedCache = { raw, map: new Map(trimmed) };
    } catch {
      // History state still provides restoration when browser storage is unavailable.
    }
    if (currentAppHref() !== activeHref) return;
    const state: unknown = history.state;
    if (state !== null && (typeof state !== 'object' || Array.isArray(state))) return;
    if (history.state?.[ENTRY_KEY] !== activeKey) return;
    history.replaceState({ ...state, [STATE_KEY]: position }, '');
  };

  const stopRestoring = () => {
    pending = undefined;
    cancelAnimationFrame(frame);
    mutations.disconnect();
    resize?.disconnect();
  };

  const restore = () => {
    if (!pending || !isPublicPage() || currentAppHref() !== activeHref) return;
    if (document.readyState !== 'complete') return;
    const scroller = pageScroller(root);
    if (!scroller || (requireNewScroller && scroller === previousScroller)) return;
    activeScroller = scroller;
    resize?.observe(scroller);
    if (scroller.firstElementChild) resize?.observe(scroller.firstElementChild);
    scroller.scrollTo({ top: pending.top, left: pending.left, behavior: 'instant' });
    if (Math.abs(scroller.scrollTop - pending.top) <= 1) stopRestoring();
  };

  const scheduleRestore = () => {
    cancelAnimationFrame(frame);
    // Section-link effects run on mount; history restoration must run after them.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(restore);
    });
  };
  const mutations = new MutationObserver(scheduleRestore);
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleRestore);

  const navigate = () => {
    const href = currentAppHref();
    if (href === activeHref) return;
    const changedPage = location.pathname !== activePath;
    previousScroller = activeScroller;
    if (
      changedPage &&
      activePublic &&
      !pending &&
      previousScroller &&
      root.contains(previousScroller) &&
      (!root.dataset.route || root.dataset.route === parsePageFromPathname(activePath))
    )
      save(previousScroller);
    persist();
    stopRestoring();
    activeHref = href;
    activePath = location.pathname;
    if (changedPage) activeScroller = undefined;
    activePublic = isPublicPage();
    if (!activePublic) return;
    activeKey = entryKey();
    pending = savedPosition(activeKey, persistedPositions());
    if (!pending && changedPage && !location.hash) pending = { href, top: 0, left: 0 };
    requireNewScroller = changedPage;
    startRestoring();
  };

  const startRestoring = () => {
    if (!pending) return;
    mutations.observe(root, { childList: true, subtree: true });
    scheduleRestore();
  };

  const onScroll = (event: Event) => {
    const target = event.target;
    if (
      pending ||
      !isPublicPage() ||
      currentAppHref() !== activeHref ||
      !(target instanceof HTMLElement)
    )
      return;
    // Fast path: skip DOM containment and ancestor getComputedStyle walks when the known scroller moves.
    if (target === activeScroller) {
      save(target);
      return;
    }
    if (!root.contains(target) || !scrollsVertically(target)) return;
    for (
      let parent = target.parentElement;
      parent && parent !== root;
      parent = parent.parentElement
    ) {
      if (scrollsVertically(parent)) return;
    }
    save(target);
  };

  const onInteraction = (event: Event) => {
    if (event.isTrusted) stopRestoring();
  };
  pending = isPublicPage() ? savedPosition(activeKey, persistedPositions()) : undefined;
  startRestoring();
  const unsubscribe = subscribeAppUrl(navigate);
  window.addEventListener('popstate', navigate);
  window.addEventListener('hashchange', navigate);
  window.addEventListener('pageshow', scheduleRestore);
  window.addEventListener('pagehide', persist);
  root.addEventListener('scroll', onScroll, { capture: true, passive: true });
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    root.addEventListener(event, onInteraction, { passive: true });
  }
  return () => {
    persist();
    stopRestoring();
    unsubscribe();
    window.removeEventListener('popstate', navigate);
    window.removeEventListener('hashchange', navigate);
    window.removeEventListener('pageshow', scheduleRestore);
    window.removeEventListener('pagehide', persist);
    root.removeEventListener('scroll', onScroll, true);
    for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
      root.removeEventListener(event, onInteraction);
    }
  };
}
