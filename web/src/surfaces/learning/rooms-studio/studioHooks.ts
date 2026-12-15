import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { createAnimationFrameScheduler } from '@linearbits/shared/ui/animationFrameScheduler';
import type { Palace, Room } from '@linearbits/rooms-3d/rooms';
import { replaceAppUrl } from '@/hooks/appRoute';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { once } from '@/lib/utils/pureMemo';
import { urlWithQuery, type StudioSelection } from './studioRoute';

/** Whether this browser can draw the 3D rooms; probed once, then remembered. */
export const canRender3D = once((): boolean => {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') || canvas.getContext('webgl');
    context?.getExtension?.('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
});

/** Scrolls a horizontal strip so `item` sits in its middle. */
export function centerInStrip(strip: HTMLElement, item: HTMLElement): void {
  strip.scrollLeft +=
    item.getBoundingClientRect().left -
    strip.getBoundingClientRect().left -
    (strip.clientWidth - item.clientWidth) / 2;
}

/**
 * Scrolls a vertical panel just enough to show `item` with a margin, clear of the
 * sticky strip the panel's scroll-padding-top keeps covered.
 */
export function revealInPanel(panel: HTMLElement, item: HTMLElement, margin = 16): void {
  const itemBounds = item.getBoundingClientRect();
  const panelBounds = panel.getBoundingClientRect();
  const top =
    panelBounds.top + (Number.parseFloat(getComputedStyle(panel).scrollPaddingTop) || 0) + margin;
  if (itemBounds.top < top) panel.scrollTop += itemBounds.top - top;
  else if (itemBounds.bottom > panelBounds.bottom - margin)
    panel.scrollTop += itemBounds.bottom - panelBounds.bottom + margin;
}

/**
 * Runs `align` whenever `trigger` changes and again after each resize,
 * coalesced to one animation frame.
 */
export function useAlignOnResize(align: () => void, trigger: string): void {
  const alignRef = useRef(align);
  alignRef.current = align;
  useEffect(() => {
    const run = () => alignRef.current();
    run();
    const frame = createAnimationFrameScheduler(run);
    window.addEventListener('resize', frame.schedule, { passive: true });
    return () => {
      frame.cancel();
      window.removeEventListener('resize', frame.schedule);
    };
  }, [trigger]);
}

/** False while the viewport is scrolled out of view or the tab is hidden, so the scene can pause. */
export function useSceneActive(
  enabled: boolean,
  viewportRef: RefObject<HTMLElement | null>,
): boolean {
  const [active, setActive] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!enabled || !viewport) return;
    let intersects = true;
    const update = () => setActive(intersects && !document.hidden);
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              if (!entry) return;
              intersects = entry.isIntersecting;
              update();
            },
            { threshold: 0.01 },
          );
    observer?.observe(viewport);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [enabled, viewportRef]);
  return active;
}

const KEY_OWNERS =
  'dialog, [role="dialog"], [aria-modal="true"], [role="tablist"], [role="listbox"]';

function isModalDialog(dialog: Element): boolean {
  try {
    return dialog.matches(':modal');
  } catch {
    return true;
  }
}

/** An `aria-modal` overlay or a native `<dialog>` opened with `showModal()` is open. */
function modalOpen(): boolean {
  if (document.querySelector('[aria-modal="true"]')) return true;
  return Array.from(document.querySelectorAll('dialog[open]')).some(isModalDialog);
}

/**
 * The studio's page keys. A handler returns true when it acted, which claims the key.
 * Typing, widgets that own their arrows (a dialog, tab strip or list) and an open
 * modal, native `<dialog>` included, keep the keyboard, even when focus has fallen to <body>.
 */
export function useStudioKeys(keys: Readonly<Record<string, () => boolean>>): void {
  const keysRef = useRef(keys);
  keysRef.current = keys;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
      const run = keysRef.current[event.key];
      if (!run || isEditableTarget(event.target)) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(KEY_OWNERS) || modalOpen()) return;
      if (run()) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** Typing rests this long before the address follows, well under Safari's history-write limit. */
const QUERY_WRITE_DELAY_MS = 300;

interface PendingWrite {
  readonly timer: ReturnType<typeof setTimeout>;
  readonly write: () => void;
}

export function useQueryUrlWrite(
  setQuery: (query: string) => void,
  selectionRef: RefObject<StudioSelection>,
) {
  const queryWriteRef = useRef<PendingWrite | null>(null);
  const dropQueryWrite = useCallback(() => {
    const pending = queryWriteRef.current;
    queryWriteRef.current = null;
    if (pending) clearTimeout(pending.timer);
    return pending;
  }, []);
  const flushQueryWrite = useCallback(() => dropQueryWrite()?.write(), [dropQueryWrite]);
  useEffect(
    () => () => {
      dropQueryWrite();
    },
    [dropQueryWrite],
  );
  const changeQuery = useCallback(
    (next: string) => {
      setQuery(next);
      dropQueryWrite();
      const path = window.location.pathname;
      const write = () => {
        queryWriteRef.current = null;
        if (window.location.pathname !== path) return;
        replaceAppUrl(urlWithQuery(next, selectionRef.current));
      };
      if (next.trim()) {
        queryWriteRef.current = { timer: setTimeout(write, QUERY_WRITE_DELAY_MS), write };
      } else write();
    },
    [dropQueryWrite, selectionRef, setQuery],
  );
  return { dropQueryWrite, flushQueryWrite, changeQuery };
}

export function useStudioTitle(
  isQuest: boolean,
  questCompleted: boolean,
  room: Room,
  palace: Palace,
): void {
  useEffect(() => {
    const previousTitle = document.title;
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    document.title = `${isQuest && !questCompleted ? `Room ${room.order}` : room.room} · ${palace.name} | Linear Learn`;
  }, [isQuest, palace.name, questCompleted, room.order, room.room]);
}
