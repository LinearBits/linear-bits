import { EditorView } from '@codemirror/view';

export interface TwinScrollOptions {
  left: EditorView;
  right: EditorView;
  /** Read live — sync can be toggled without rewiring. */
  enabled: () => boolean;
  /** Map a 1-based line in the right pane to its aligned line in the left pane. */
  mapRightToLeft: (line: number) => number;
  /** Map a 1-based line in the left pane to its aligned line in the right pane. */
  mapLeftToRight: (line: number) => number;
}

export interface TwinScrollSync {
  dispose(): void;
  /** Re-align the left pane to the right pane's current viewport (e.g. after typing). */
  syncFromRight(): void;
  /** Scroll `view` to center `line` in its viewport, without triggering a linked-scroll echo. */
  centerOnLine(view: EditorView, line: number): void;
}

/** Top visible line plus the pixel offset into it, in document space. */
function topVisibleLine(view: EditorView): { line: number; offset: number } {
  const docTop = view.scrollDOM.scrollTop - view.documentPadding.top;
  const block = view.lineBlockAtHeight(Math.max(0, docTop));
  const line = view.state.doc.lineAt(block.from).number;
  return { line, offset: Math.max(0, docTop - block.top) };
}

function clampScrollTopValue(view: EditorView, top: number): number {
  const max = Math.max(0, view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight);
  return Math.max(0, Math.min(top, max));
}

function scrollTopForLine(view: EditorView, line: number, offset: number): number {
  const clamped = Math.min(Math.max(line, 1), view.state.doc.lines);
  const block = view.lineBlockAt(view.state.doc.line(clamped).from);
  const top = block.top + Math.min(offset, Math.max(block.height - 1, 0));
  return clampScrollTopValue(view, top + view.documentPadding.top);
}

function scrollTopToCenterLine(view: EditorView, line: number): number {
  const clamped = Math.min(Math.max(line, 1), view.state.doc.lines);
  const block = view.lineBlockAt(view.state.doc.line(clamped).from);
  const centered = block.top + block.height / 2 - view.scrollDOM.clientHeight / 2;
  return clampScrollTopValue(view, centered + view.documentPadding.top);
}

/**
 * Line-aware linked scrolling between two panes. Scrolling either pane positions the other so
 * the aligned line sits at the same viewport offset.
 *
 * Echoes are suppressed by VALUE, not by timing: every programmatic scroll records the exact
 * scrollTop it set for that pane, and the scroll listener swallows an event only if the pane's
 * current scrollTop still equals the last value this sync wrote. A `requestAnimationFrame` (or
 * any fixed-delay) latch is the wrong tool here — CodeMirror defers its own scroll writes (e.g.
 * `EditorView.scrollIntoView`) to its measure phase, which schedules its own rAF, so a latch
 * cleared on "the next frame" can expire before the write it was meant to hide actually lands,
 * letting the echo re-trigger `follow()` on the pane the user is typing in mid-keystroke.
 * Comparing against the recorded value has no such race: it doesn't matter how many frames late
 * the event arrives, only whether the scrollTop it reports is the one we set.
 */
export function connectTwinScroll(options: TwinScrollOptions): TwinScrollSync {
  const { left, right } = options;
  const expected = new WeakMap<EditorView, number>();
  const targetMeasureKeys = new WeakMap<EditorView, object>();
  const leftToRightMeasureKey = {};
  const rightToLeftMeasureKey = {};
  let disposed = false;

  const targetMeasureKey = (view: EditorView): object => {
    const existing = targetMeasureKeys.get(view);
    if (existing) return existing;
    const key = {};
    targetMeasureKeys.set(view, key);
    return key;
  };

  const setScrollTop = (view: EditorView, top: number): void => {
    if (Math.abs(view.scrollDOM.scrollTop - top) <= 0.5) return;
    expected.set(view, top);
    view.scrollDOM.scrollTop = top;
  };

  const isOwnEcho = (view: EditorView): boolean => {
    const exp = expected.get(view);
    if (exp === undefined) return false;
    expected.delete(view);
    return Math.abs(view.scrollDOM.scrollTop - exp) <= 1;
  };

  const follow = (
    source: EditorView,
    target: EditorView,
    map: (line: number) => number,
    sourceMeasureKey: object,
  ) => {
    if (disposed) return;
    source.requestMeasure({
      key: sourceMeasureKey,
      read: () => topVisibleLine(source),
      write: ({ line, offset }) => {
        if (disposed || !options.enabled()) return;
        target.requestMeasure({
          key: targetMeasureKey(target),
          read: () => scrollTopForLine(target, map(line), offset),
          write: (top) => {
            if (!disposed && options.enabled()) setScrollTop(target, top);
          },
        });
      },
    });
  };

  const onLeftScroll = () => {
    if (isOwnEcho(left) || !options.enabled()) return;
    follow(left, right, options.mapLeftToRight, leftToRightMeasureKey);
  };
  const onRightScroll = () => {
    if (isOwnEcho(right) || !options.enabled()) return;
    follow(right, left, options.mapRightToLeft, rightToLeftMeasureKey);
  };

  left.scrollDOM.addEventListener('scroll', onLeftScroll, { passive: true });
  right.scrollDOM.addEventListener('scroll', onRightScroll, { passive: true });

  return {
    dispose() {
      disposed = true;
      left.scrollDOM.removeEventListener('scroll', onLeftScroll);
      right.scrollDOM.removeEventListener('scroll', onRightScroll);
    },
    syncFromRight() {
      if (!options.enabled()) return;
      follow(right, left, options.mapRightToLeft, rightToLeftMeasureKey);
    },
    centerOnLine(view, line) {
      if (disposed) return;
      view.requestMeasure({
        key: targetMeasureKey(view),
        read: () => scrollTopToCenterLine(view, line),
        write: (top) => {
          if (!disposed) setScrollTop(view, top);
        },
      });
    },
  };
}
