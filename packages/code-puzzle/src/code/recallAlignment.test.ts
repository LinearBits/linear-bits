import { describe, expect, it } from 'vitest';
import {
  alignRecallLines,
  draftLineFor,
  firstUnmatchedRefAfter,
  focusRefLine,
  nextRefLineText,
  refLineFor,
} from './recallAlignment';

const REF = ['func main() {', '\ta := 1', '\tb := 2', '\tfmt.Println(a + b)', '}'].join('\n');

describe('alignRecallLines', () => {
  it('marks every line matched for an identical draft', () => {
    const a = alignRecallLines(REF, REF);
    expect(a.matched).toBe(5);
    expect(a.refTotal).toBe(5);
    expect(a.nextRefLine).toBeNull();
    expect(a.draftStatus.get(3)).toBe('match');
    expect(refLineFor(a, 4)).toBe(4);
    expect(draftLineFor(a, 4)).toBe(4);
  });

  it('handles an empty draft', () => {
    const a = alignRecallLines(REF, '');
    expect(a.matched).toBe(0);
    expect(a.draftTotal).toBe(0);
    expect(a.nextRefLine).toBe(1);
    expect(refLineFor(a, 1)).toBe(1);
    expect(draftLineFor(a, 3)).toBe(1);
  });

  it('pairs replaced lines as mismatches and keeps alignment past them', () => {
    const draft = ['func main() {', '\ta := 9', '\tb := 2', '\tfmt.Println(a + b)', '}'].join('\n');
    const a = alignRecallLines(REF, draft);
    expect(a.draftStatus.get(2)).toBe('mismatch');
    expect(a.draftStatus.get(3)).toBe('match');
    expect(a.matchedRef.has(2)).toBe(false);
    expect(a.nextRefLine).toBe(2);
    expect(refLineFor(a, 2)).toBe(2);
    expect(refLineFor(a, 5)).toBe(5);
  });

  it('flags lines with no reference counterpart as extra', () => {
    const draft = ['func main() {', '\t// scratch note', '\ta := 1'].join('\n');
    const a = alignRecallLines(REF, draft);
    expect(a.draftStatus.get(1)).toBe('match');
    expect(a.draftStatus.get(2)).toBe('extra');
    expect(a.draftStatus.get(3)).toBe('match');
    expect(a.matched).toBe(2);
  });

  it('maps unwritten reference lines to the nearest draft line', () => {
    const draft = ['func main() {', '\ta := 1'].join('\n');
    const a = alignRecallLines(REF, draft);
    expect(a.nextRefLine).toBe(3);
    expect(draftLineFor(a, 5)).toBe(2);
  });

  it('ignores indentation differences by default but not when disabled', () => {
    const draft = ['func main() {', 'a := 1'].join('\n');
    expect(alignRecallLines(REF, draft).draftStatus.get(2)).toBe('match');
    expect(alignRecallLines(REF, draft, false).draftStatus.get(2)).toBe('mismatch');
  });

  it('ignores trailing blank lines and CRLF endings', () => {
    const a = alignRecallLines(REF, `${REF.replace(/\n/g, '\r\n')}\n\n\n`);
    expect(a.matched).toBe(5);
    expect(a.draftTotal).toBe(5);
  });
});

describe('interior blank lines in the reference', () => {
  const REF = [
    'def f(xs):',
    '    seen = set()',
    '',
    '    for x in xs:',
    '        seen.add(x)',
    '    return seen',
  ].join('\n');

  it('hints the next code line, not the blank line between blocks', () => {
    const alignment = alignRecallLines(REF, 'def f(xs):\n    seen = set()\n\n');
    // The hint used to be "" here: the blank line was the "next line to write".
    expect(nextRefLineText(alignment, REF)).toBe('    for x in xs:');
  });

  it('counts only code lines toward progress, so skipping blanks still completes', () => {
    const draft = REF.split('\n')
      .filter((line) => line !== '')
      .join('\n');
    const alignment = alignRecallLines(REF, draft);
    expect(alignment.contentMatched).toBe(5);
    expect(alignment.contentTotal).toBe(5);
    expect(alignment.nextRefLine).toBeNull();
  });

  it('treats an indented empty line as blank when whitespace is significant', () => {
    const ref = REF.replace('\n\n', '\n    \n');
    const draft = REF.split('\n')
      .filter((line) => line !== '')
      .join('\n');
    const alignment = alignRecallLines(ref, draft, false);
    expect(alignment.contentTotal).toBe(5);
    expect(alignment.contentMatched).toBe(5);
    expect(alignment.nextRefLine).toBeNull();
  });
});

describe('nextRefLineText', () => {
  it('returns the raw next line and null when complete', () => {
    const draft = ['func main() {', '\ta := 1'].join('\n');
    const a = alignRecallLines(REF, draft);
    expect(nextRefLineText(a, REF)).toBe('\tb := 2');
    expect(nextRefLineText(alignRecallLines(REF, REF), REF)).toBeNull();
  });
});

describe('firstUnmatchedRefAfter', () => {
  it('finds the next unmatched reference line strictly after the given one', () => {
    const draft = ['func main() {', '\ta := 1'].join('\n'); // matched {1,2}
    const a = alignRecallLines(REF, draft);
    expect(firstUnmatchedRefAfter(a, 2)).toBe(3);
    expect(firstUnmatchedRefAfter(a, 0)).toBe(3);
    expect(firstUnmatchedRefAfter(a, 5)).toBeNull();
  });
});

describe('focusRefLine — caret-anchored focus, no jump on Enter', () => {
  it('points at the line being actively typed (Branch A)', () => {
    const draft = ['func main() {', '\ta := 1', '\tb := 2'].join('\n');
    const a = alignRecallLines(REF, draft);
    expect(a.draftTotal).toBe(3);
    expect(focusRefLine(a, 3, '\tb := 2')).toBe(3);
  });

  it('advances exactly one line when Enter creates a trailing blank (caretLine > draftTotal)', () => {
    // Three lines typed correctly; the fresh blank line 4 is dropped by trailing-blank trimming, so
    // the caret is on line 4 while draftTotal is 3. Must land on last-matched + 1, never on line 1.
    const draft = ['func main() {', '\ta := 1', '\tb := 2'].join('\n');
    const a = alignRecallLines(REF, draft);
    expect(a.nextRefLine).toBe(4);
    expect(focusRefLine(a, 4, '')).toBe(4);
  });

  it('never lands on reference line 1 for a caret past the draft (stale alignment)', () => {
    const draft = ['func main() {', '\ta := 1'].join('\n'); // draftTotal 2, matched {1,2}
    const a = alignRecallLines(REF, draft);
    expect(focusRefLine(a, 3, '')).toBe(3);
  });

  it('blank line with nothing typed above focuses the first line to write', () => {
    const a = alignRecallLines(REF, '');
    expect(focusRefLine(a, 1, '')).toBe(1);
  });

  it('does not jump ahead with duplicate reference lines', () => {
    const dupRef = ['x := 1', 'x := 1', 'y := 2'].join('\n');
    const a = alignRecallLines(dupRef, 'x := 1'); // one occurrence matched
    const focus = focusRefLine(a, 2, ''); // caret on the blank line 2 after Enter
    expect(focus).toBeGreaterThanOrEqual(1);
    expect(focus).toBeLessThanOrEqual(2); // never skips ahead to y := 2 (line 3)
  });

  it('clamps within the reference when it is already complete', () => {
    const a = alignRecallLines(REF, REF); // all matched, nextRefLine null
    expect(focusRefLine(a, 6, '')).toBe(5);
  });
});
