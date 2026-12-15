import { beforeEach, describe, expect, it, vi } from 'vitest';

const comments = vi.hoisted(() => ({ calls: 0 }));

vi.mock('./typeAlongComments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./typeAlongComments')>();
  return {
    ...actual,
    buildCommentMask: (...args: Parameters<typeof actual.buildCommentMask>) => {
      comments.calls += 1;
      return actual.buildCommentMask(...args);
    },
  };
});

const { buildCommentMask } = await import('./typeAlongComments');
const { countMeaningful, createState, meaningfulLength, progress } =
  await import('./typeAlongEngine');

/** The reference definition: one typeable, uncommented glyph at a time. */
function naiveCount(src: string, end: number, mask?: readonly boolean[], start = 0): number {
  let n = 0;
  for (let i = Math.max(0, start); i < Math.min(end, src.length); i++) {
    const code = src.codePointAt(i)!;
    if (code >= 0x21 && code <= 0x7e && !mask?.[i]) n++;
  }
  return n;
}

const GO = `func twoSum(nums []int) int {
	// seen maps value → index
	seen := map[int]int{} /* block
	comment */ return len(nums)
}`;

beforeEach(() => {
  comments.calls = 0;
});

describe('countMeaningful', () => {
  it('matches a straight scan for every range, with and without a mask', () => {
    const mask = buildCommentMask(GO, 'go');
    for (let start = -2; start <= GO.length + 2; start += 3) {
      for (let end = start - 1; end <= GO.length + 2; end += 5) {
        expect(countMeaningful(GO, end, mask, start)).toBe(naiveCount(GO, end, mask, start));
        expect(countMeaningful(GO, end, undefined, start)).toBe(
          naiveCount(GO, end, undefined, start),
        );
      }
    }
  });

  it('never serves a count measured for another source through the same mask', () => {
    const mask = buildCommentMask('abc');
    expect(countMeaningful('abc', 3, mask)).toBe(3);
    expect(countMeaningful('a c', 3, mask)).toBe(2);
    expect(countMeaningful('abc', 3, mask)).toBe(3);
  });

  it('keeps progress() in step with the caret across keystrokes', () => {
    const state = createState(GO, 'go');
    const total = naiveCount(state.source, state.source.length, state.commentMask);
    const at = { ...state, cursor: 20 };
    expect(progress(at)).toBeCloseTo(naiveCount(GO, 20, state.commentMask) / total, 10);
  });
});

describe('meaningfulLength', () => {
  it('builds the comment mask once per text and language', () => {
    const text = '# note\nx = 1';
    expect(meaningfulLength(text, 'python')).toBe(3);
    expect(meaningfulLength(text, 'python')).toBe(3);
    expect(comments.calls).toBe(1);

    // `#` is not a comment in Go, so the other language is measured on its own.
    expect(meaningfulLength(text, 'go')).toBe(8);
    expect(comments.calls).toBe(2);
  });

  it('counts through a caller-supplied mask without rebuilding one', () => {
    const mask = buildCommentMask(GO, 'go');
    comments.calls = 0;
    expect(meaningfulLength(GO, mask)).toBe(naiveCount(GO, GO.length, mask));
    expect(comments.calls).toBe(0);
  });
});
