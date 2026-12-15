/**
 * Caret follow for type-along surfaces. The active line stays inside a reading
 * band of whatever box scrolls it — the code surface itself, or the page or
 * deck that scrolls a content-sized embed — instead of riding the bottom edge.
 * Near the end of the code the scroll range runs out, so a tail spacer at the
 * end of the lines grows on demand and the last rows still rise into the band.
 * The caret keeps clear of the horizontal edges on long lines.
 */

/** Fractions of the scrollport's visible height. */
export const FOLLOW_BAND = { top: 0.2, bottom: 0.6, target: 0.38 } as const;

/** Characters kept between the caret and the left / right edges. */
const INLINE_LEAD_CH = 3;
const INLINE_TRAIL_CH = 8;

export interface BlockFollow {
  /** Where the port should scroll to. */
  scrollTop: number;
  /** Extra scroll range the tail spacer must add to reach it. */
  deficit: number;
}

/**
 * Where a port should scroll so a line of `lineTop`..`lineBottom` (viewport
 * coordinates) sits in the band of a visible area `viewTop`..`viewBottom`.
 * Null while the line is already comfortable.
 */
export function blockFollow({
  lineTop,
  lineBottom,
  viewTop,
  viewBottom,
  scrollTop,
  maxScrollTop,
}: {
  lineTop: number;
  lineBottom: number;
  viewTop: number;
  viewBottom: number;
  scrollTop: number;
  maxScrollTop: number;
}): BlockFollow | null {
  const height = viewBottom - viewTop;
  if (height <= 0) return null;
  const top = lineTop - viewTop;
  const lineHeight = lineBottom - lineTop;
  // A port too short for a band keeps the whole line in view and no more.
  if (height < lineHeight * 4) {
    if (top >= 0 && lineBottom <= viewBottom) return null;
    const next = scrollTop + (top < 0 ? top : lineBottom - viewBottom);
    return clampFollow(next, maxScrollTop);
  }
  if (top >= height * FOLLOW_BAND.top && top + lineHeight <= height * FOLLOW_BAND.bottom) {
    return null;
  }
  return clampFollow(scrollTop + top - height * FOLLOW_BAND.target, maxScrollTop);
}

function clampFollow(next: number, maxScrollTop: number): BlockFollow | null {
  const scrollTop = Math.max(0, next);
  return { scrollTop, deficit: Math.max(0, scrollTop - maxScrollTop) };
}

/**
 * Where a port should scroll sideways so a caret of `caretLeft`..`caretRight`
 * keeps clear of the visible edges. Null while it already is.
 */
export function inlineFollow({
  caretLeft,
  caretRight,
  viewLeft,
  viewRight,
  scrollLeft,
  charWidth,
}: {
  caretLeft: number;
  caretRight: number;
  viewLeft: number;
  viewRight: number;
  scrollLeft: number;
  charWidth: number;
}): number | null {
  const lead = INLINE_LEAD_CH * charWidth;
  const trail = INLINE_TRAIL_CH * charWidth;
  if (viewRight - viewLeft <= lead + trail) return null;
  if (caretRight > viewRight - trail) return scrollLeft + caretRight - (viewRight - trail);
  if (caretLeft < viewLeft + lead) {
    // A caret that fits beside the line's start (a fresh line) shows the whole
    // start, gutter included; deep in a long line it keeps its lead instead.
    const fromStart = caretRight - viewLeft + scrollLeft;
    if (fromStart <= viewRight - viewLeft - trail) return scrollLeft > 0 ? 0 : null;
    return scrollLeft - (viewLeft + lead - caretLeft);
  }
  return null;
}

const SCROLLING = /(auto|scroll|overlay)/;

/** Nearest ancestor (from `start`) that scrolls on `axis` and has range to use. */
function scrollPort(start: Element, axis: 'x' | 'y'): HTMLElement | null {
  const view = start.ownerDocument.defaultView;
  if (!view) return null;
  for (let node: Element | null = start; node; node = node.parentElement) {
    if (!(node instanceof HTMLElement)) continue;
    const style = view.getComputedStyle(node);
    const overflow = axis === 'y' ? style.overflowY : style.overflowX;
    const range =
      axis === 'y' ? node.scrollHeight - node.clientHeight : node.scrollWidth - node.clientWidth;
    if (SCROLLING.test(overflow) && range > 1) return node;
  }
  const root = start.ownerDocument.scrollingElement;
  if (root instanceof HTMLElement) {
    const range =
      axis === 'y' ? root.scrollHeight - root.clientHeight : root.scrollWidth - root.clientWidth;
    if (range > 1) return root;
  }
  return null;
}

/** The part of `port` on screen, in viewport coordinates. */
function visibleBox(port: HTMLElement): {
  top: number;
  bottom: number;
  left: number;
  right: number;
} {
  const doc = port.ownerDocument;
  const view = doc.defaultView;
  const vw = view?.innerWidth ?? doc.documentElement.clientWidth;
  const vh = view?.innerHeight ?? doc.documentElement.clientHeight;
  if (port === doc.scrollingElement) return { top: 0, bottom: vh, left: 0, right: vw };
  const rect = port.getBoundingClientRect();
  // clientWidth/Height leave out scrollbars; the rect includes borders.
  const left = rect.left + port.clientLeft;
  const top = rect.top + port.clientTop;
  return {
    top: Math.max(top, 0),
    bottom: Math.min(top + port.clientHeight, vh),
    left: Math.max(left, 0),
    right: Math.min(left + port.clientWidth, vw),
  };
}

/** Reads the tail spacer's current height. */
function tailOf(lines: HTMLElement): number {
  return Number.parseFloat(lines.style.paddingBottom) || 0;
}

/** Drops the on-demand tail (restart, completion). */
export function resetFollowTail(lines: HTMLElement | null): void {
  if (lines && lines.style.paddingBottom) lines.style.paddingBottom = '';
}

/**
 * Brings the active line of `surface` into the reading band of its scrollport
 * and its caret clear of the sides. `lines` hosts the tail spacer.
 */
export function followCaret(
  surface: HTMLElement,
  lines: HTMLElement | null,
  behavior: ScrollBehavior,
): void {
  const line = surface.querySelector<HTMLElement>('.tal-line--active');
  if (!line) return;
  const caret = line.querySelector<HTMLElement>('.tal-ch--caret');

  const yPort = scrollPort(line.parentElement ?? line, 'y') ?? scrollPortForTail(surface, lines);
  if (yPort) {
    const view = visibleBox(yPort);
    const rect = line.getBoundingClientRect();
    const next = blockFollow({
      lineTop: rect.top,
      lineBottom: rect.bottom,
      viewTop: view.top,
      viewBottom: view.bottom,
      scrollTop: yPort.scrollTop,
      maxScrollTop: yPort.scrollHeight - yPort.clientHeight,
    });
    if (next) {
      // A capped surface that fits its code never grows to scroll an outer page.
      if (next.deficit > 0 && lines && canGrowTail(surface, yPort)) {
        const cap = yPort.clientHeight * (1 - FOLLOW_BAND.target);
        lines.style.paddingBottom = `${Math.min(cap, tailOf(lines) + next.deficit)}px`;
        void yPort.scrollHeight; // lay the spacer out before scrolling into it
      }
      yPort.scrollTo({ top: next.scrollTop, behavior });
    }
  }

  const target = caret ?? line;
  const xPort = scrollPort(target.parentElement ?? target, 'x');
  if (xPort) {
    const view = visibleBox(xPort);
    const rect = target.getBoundingClientRect();
    const left = inlineFollow({
      caretLeft: rect.left,
      caretRight: rect.right,
      viewLeft: view.left,
      viewRight: view.right,
      scrollLeft: xPort.scrollLeft,
      charWidth: caret?.getBoundingClientRect().width || 8,
    });
    if (left !== null) xPort.scrollTo({ left, behavior });
  }
}

/**
 * With no overflow yet, the surface itself is the port when layout fixes its
 * height (a dialog, a filled panel: it grows as a flex item), so the last rows
 * get tail room to rise. A content-sized surface just shows all its code.
 */
function scrollPortForTail(surface: HTMLElement, lines: HTMLElement | null): HTMLElement | null {
  if (!lines) return null;
  const view = surface.ownerDocument.defaultView;
  if (!view) return null;
  const style = view.getComputedStyle(surface);
  const filled = Number.parseFloat(style.flexGrow) > 0;
  return filled && SCROLLING.test(style.overflowY) && surface.clientHeight > 0 ? surface : null;
}

/**
 * The tail may grow inside the surface's own scrollport, or under an outer
 * port when the surface sizes to its code (a book leaf that the deck scrolls).
 * A surface capped by max-height that already fits its code stays its size.
 */
function canGrowTail(surface: HTMLElement, port: HTMLElement): boolean {
  if (port === surface) return true;
  const view = surface.ownerDocument.defaultView;
  return !view || view.getComputedStyle(surface).maxHeight === 'none';
}
