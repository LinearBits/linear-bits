/**
 * Scroll listeners that dismiss a popover. Focusing a control calls
 * `scrollIntoView`, and that emits a `scroll` event even when the offset
 * stays put. Closing on that event makes the click that opened the popover
 * look ignored.
 *
 * Returns whether this event changed an offset. The viewport, and every
 * scrollport that contains `roots`, is recorded when the guard is created, so
 * the first real movement of the page or of the book closes immediately. The
 * first event from any other scroller only records where it started.
 */
export function createScrollMovementGuard(
  roots: ReadonlyArray<EventTarget | null | undefined> = [],
): (event: Event) => boolean {
  const offsets = new Map<EventTarget, { top: number; left: number }>();
  const view = typeof window === 'undefined' ? null : window;
  if (view) offsets.set(view, { top: view.scrollY, left: view.scrollX });
  for (const root of roots) rememberScrollports(root, offsets);

  return (event: Event) => {
    const next = readScrollOffset(event.target);
    if (!next) return false;
    const prev = offsets.get(next.key);
    offsets.set(next.key, { top: next.top, left: next.left });
    return Boolean(prev && (prev.top !== next.top || prev.left !== next.left));
  };
}

function rememberScrollports(
  root: EventTarget | null | undefined,
  offsets: Map<EventTarget, { top: number; left: number }>,
): void {
  if (!(root instanceof HTMLElement)) return;
  const view = root.ownerDocument.defaultView;
  let node: HTMLElement | null = root;
  while (node) {
    if (
      node !== root.ownerDocument.documentElement &&
      node !== root.ownerDocument.body &&
      canScroll(node, view)
    ) {
      offsets.set(node, { top: node.scrollTop, left: node.scrollLeft });
    }
    node = node.parentElement;
  }
}

function canScroll(node: HTMLElement, view: Window | null): boolean {
  if (node.scrollHeight > node.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1) {
    return true;
  }
  if (!view) return false;
  const style = view.getComputedStyle(node);
  return /(auto|scroll|overlay)/.test(`${style.overflowX}${style.overflowY}`);
}

function readScrollOffset(
  target: EventTarget | null,
): { key: EventTarget; top: number; left: number } | null {
  if (typeof window === 'undefined') return null;
  if (
    target instanceof HTMLElement &&
    target !== document.documentElement &&
    target !== document.body
  ) {
    return { key: target, top: target.scrollTop, left: target.scrollLeft };
  }
  return { key: window, top: window.scrollY, left: window.scrollX };
}
