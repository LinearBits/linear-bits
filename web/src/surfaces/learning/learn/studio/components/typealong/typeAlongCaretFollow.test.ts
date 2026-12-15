import { describe, expect, it } from 'vitest';
import { FOLLOW_BAND, blockFollow, inlineFollow } from './typeAlongCaretFollow';

/** A 500px port at the top of the viewport with 20px lines. */
const port = { viewTop: 0, viewBottom: 500 };
const lineAt = (top: number) => ({ lineTop: top, lineBottom: top + 20 });

describe('blockFollow', () => {
  it('leaves a line inside the reading band alone', () => {
    expect(blockFollow({ ...port, ...lineAt(200), scrollTop: 300, maxScrollTop: 2000 })).toBeNull();
  });

  it('lifts a line that sinks below the band to the target row', () => {
    const next = blockFollow({ ...port, ...lineAt(320), scrollTop: 300, maxScrollTop: 2000 });
    expect(next).toEqual({ scrollTop: 300 + 320 - 500 * FOLLOW_BAND.target, deficit: 0 });
  });

  it('asks for tail room when the last rows cannot rise any further', () => {
    // Already scrolled to the end: the line sits low and the range is spent.
    const next = blockFollow({ ...port, ...lineAt(440), scrollTop: 1000, maxScrollTop: 1000 });
    expect(next?.scrollTop).toBe(1000 + 440 - 500 * FOLLOW_BAND.target);
    expect(next?.deficit).toBe(440 - 500 * FOLLOW_BAND.target);
  });

  it('brings a line above the band back down without scrolling past the top', () => {
    expect(blockFollow({ ...port, ...lineAt(20), scrollTop: 300, maxScrollTop: 2000 })).toEqual({
      scrollTop: 300 + 20 - 500 * FOLLOW_BAND.target,
      deficit: 0,
    });
    expect(blockFollow({ ...port, ...lineAt(20), scrollTop: 0, maxScrollTop: 2000 })).toEqual({
      scrollTop: 0,
      deficit: 0,
    });
  });

  it('measures the band from where the port starts on screen', () => {
    const offset = { viewTop: 400, viewBottom: 900 };
    expect(blockFollow({ ...offset, ...lineAt(600), scrollTop: 0, maxScrollTop: 900 })).toBeNull();
    expect(
      blockFollow({ ...offset, ...lineAt(760), scrollTop: 0, maxScrollTop: 900 })?.scrollTop,
    ).toBe(760 - 400 - 500 * FOLLOW_BAND.target);
  });

  it('only keeps the line visible in a port too short for a band', () => {
    const short = { viewTop: 0, viewBottom: 60 };
    expect(blockFollow({ ...short, ...lineAt(30), scrollTop: 0, maxScrollTop: 400 })).toBeNull();
    expect(blockFollow({ ...short, ...lineAt(55), scrollTop: 0, maxScrollTop: 400 })).toEqual({
      scrollTop: 15,
      deficit: 0,
    });
  });
});

describe('inlineFollow', () => {
  const view = { viewLeft: 0, viewRight: 400, charWidth: 8 };

  it('leaves a caret clear of both edges alone', () => {
    expect(inlineFollow({ ...view, caretLeft: 200, caretRight: 208, scrollLeft: 0 })).toBeNull();
  });

  it('keeps room ahead of a caret running off the right edge', () => {
    // 8 characters of lead: the caret's right edge settles at 400 - 64.
    expect(inlineFollow({ ...view, caretLeft: 380, caretRight: 388, scrollLeft: 0 })).toBe(52);
  });

  it('swings back to the start when a new line begins after a long one', () => {
    // Scrolled 120px right; the fresh line's caret sits off the left edge.
    expect(inlineFollow({ ...view, caretLeft: -90, caretRight: -82, scrollLeft: 120 })).toBe(0);
    expect(inlineFollow({ ...view, caretLeft: 4, caretRight: 12, scrollLeft: 0 })).toBeNull();
  });

  it('keeps its lead when the caret slips left deep inside a long line', () => {
    expect(inlineFollow({ ...view, caretLeft: 10, caretRight: 18, scrollLeft: 600 })).toBe(586);
  });
});
