import { describe, expect, it } from 'vitest';
import type { EditorView } from '@codemirror/view';
import { connectTwinScroll } from './twinScrollSync';

/**
 * Minimal EditorView-shaped fake: a uniform-height document where line `n` starts at document
 * position `(n - 1) * CHARS_PER_LINE`, so line <-> position math is trivial and exact.
 */
const LINE_HEIGHT = 20;
const CHARS_PER_LINE = 100;

class FakeScrollDom extends EventTarget {
  scrollTop = 0;
  scrollHeight: number;
  clientHeight: number;
  constructor(totalLines: number, clientHeight: number) {
    super();
    this.clientHeight = clientHeight;
    this.scrollHeight = totalLines * LINE_HEIGHT;
  }
}

function fakeView(totalLines: number, clientHeight = 200) {
  const scrollDOM = new FakeScrollDom(totalLines, clientHeight);
  const measureQueue: Array<{
    read: (view: EditorView) => unknown;
    write?: (measure: unknown, view: EditorView) => void;
  }> = [];
  const lineFromPos = (pos: number) => Math.floor(pos / CHARS_PER_LINE) + 1;
  const blockForLine = (n: number) => ({
    from: (n - 1) * CHARS_PER_LINE,
    top: (n - 1) * LINE_HEIGHT,
    height: LINE_HEIGHT,
  });
  const view = {
    scrollDOM,
    documentPadding: { top: 0 },
    state: {
      doc: {
        lines: totalLines,
        line: (n: number) => blockForLine(n),
        lineAt: (pos: number) => ({ number: lineFromPos(pos) }),
      },
    },
    lineBlockAt: (pos: number) => blockForLine(lineFromPos(pos)),
    lineBlockAtHeight: (height: number) => blockForLine(Math.floor(height / LINE_HEIGHT) + 1),
    requestMeasure<T>(request?: {
      read: (view: EditorView) => T;
      write?: (measure: T, view: EditorView) => void;
    }) {
      if (request) measureQueue.push(request as (typeof measureQueue)[number]);
    },
  } as unknown as EditorView & { flushMeasures: () => void };
  view.flushMeasures = () => {
    for (const request of measureQueue.splice(0)) {
      const measured = request.read(view);
      request.write?.(measured, view);
    }
  };
  return view;
}

function flushTwinMeasures(left: ReturnType<typeof fakeView>, right: ReturnType<typeof fakeView>) {
  right.flushMeasures();
  left.flushMeasures();
  right.flushMeasures();
  left.flushMeasures();
}

function scrollTo(view: ReturnType<typeof fakeView>, top: number) {
  view.scrollDOM.scrollTop = top;
  view.scrollDOM.dispatchEvent(new Event('scroll'));
}

describe('connectTwinScroll — value-based echo suppression', () => {
  it('does not scroll-jack the target pane back even when the echo is dispatched late', async () => {
    const left = fakeView(80);
    const right = fakeView(80);
    const sync = connectTwinScroll({
      left,
      right,
      enabled: () => true,
      mapLeftToRight: (l) => l,
      mapRightToLeft: (l) => l,
    });

    // Real user scroll on the left (reference) pane.
    scrollTo(left, 400);
    flushTwinMeasures(left, right);
    const rightTopAfterFollow = right.scrollDOM.scrollTop;
    expect(rightTopAfterFollow).not.toBe(0); // follow() did reposition the right pane once

    // CodeMirror's scroll event can arrive an arbitrary number of frames after the write.
    await new Promise((resolve) => setTimeout(resolve, 30));
    right.scrollDOM.dispatchEvent(new Event('scroll'));
    flushTwinMeasures(left, right);

    // The echo must be recognized by value, not by a timer, so it must still be swallowed no
    // matter how late it arrives — the left pane (where the "user" scrolled) must not have been
    // rewritten by a bounce-back follow(right -> left).
    expect(left.scrollDOM.scrollTop).toBe(400);
    sync.dispose();
  });

  it('still treats a genuinely new user scroll on the target pane as real', async () => {
    const left = fakeView(80);
    const right = fakeView(80);
    connectTwinScroll({
      left,
      right,
      enabled: () => true,
      mapLeftToRight: (l) => l,
      mapRightToLeft: (l) => l,
    });

    scrollTo(left, 400);
    flushTwinMeasures(left, right);
    const echoedRightTop = right.scrollDOM.scrollTop;

    // A real, independent scroll on the right pane to a different position — must NOT be
    // swallowed, and must reposition the left pane in turn.
    scrollTo(right, echoedRightTop + 200);
    flushTwinMeasures(left, right);
    expect(left.scrollDOM.scrollTop).not.toBe(400);
  });

  it('centerOnLine scrolls without triggering a bounce-back follow on the other pane', () => {
    const left = fakeView(80);
    const right = fakeView(80);
    const sync = connectTwinScroll({
      left,
      right,
      enabled: () => true,
      mapLeftToRight: (l) => l,
      mapRightToLeft: (l) => l,
    });

    const rightTopBefore = right.scrollDOM.scrollTop;
    sync.centerOnLine(left, 40);
    flushTwinMeasures(left, right);
    // The resulting scroll event on `left` is a same-tick dispatch here; it must be recognized
    // as our own write and not cascade into a follow(left -> right) that moves the draft pane.
    left.scrollDOM.dispatchEvent(new Event('scroll'));
    expect(right.scrollDOM.scrollTop).toBe(rightTopBefore);
  });

  it('syncFromRight re-aligns the left pane to the right pane current viewport', () => {
    const left = fakeView(80);
    const right = fakeView(80);
    const sync = connectTwinScroll({
      left,
      right,
      enabled: () => true,
      mapLeftToRight: (l) => l,
      mapRightToLeft: (l) => l,
    });

    right.scrollDOM.scrollTop = 300;
    sync.syncFromRight();
    expect(left.scrollDOM.scrollTop).toBe(0);
    right.flushMeasures();
    expect(left.scrollDOM.scrollTop).toBe(0);
    left.flushMeasures();
    expect(left.scrollDOM.scrollTop).toBeGreaterThan(0);
  });

  it('does nothing when disabled', () => {
    const left = fakeView(80);
    const right = fakeView(80);
    connectTwinScroll({
      left,
      right,
      enabled: () => false,
      mapLeftToRight: (l) => l,
      mapRightToLeft: (l) => l,
    });

    scrollTo(left, 400);
    flushTwinMeasures(left, right);
    expect(right.scrollDOM.scrollTop).toBe(0);
  });
});
