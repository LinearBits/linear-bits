import { describe, expect, it } from 'vitest';
import {
  accuracy,
  applyKey,
  createState,
  isDigit,
  isKeyword,
  isSkippable,
  isTypeable,
  isWordChar,
  lineIndexAt,
  normalizeSource,
  progress,
  spanCount,
  spanForLines,
  splitSections,
  splitUnits,
  typeableLines,
  typedCount,
  wordBoundsAround,
  type TypeAlongState,
} from './typeAlongEngine';

/** Feed a run of single-character keys through the engine. */
function type(state: TypeAlongState, keys: string): TypeAlongState {
  let next = state;
  for (const key of keys) next = applyKey(next, key);
  return next;
}

describe('typeAlongEngine — character classes', () => {
  it('classifies digits and identifier characters', () => {
    for (const ch of '0123456789') expect(isDigit(ch), ch).toBe(true);
    for (const ch of 'a_$. /') expect(isDigit(ch), ch).toBe(false);
    for (const ch of 'aZ0_$') expect(isWordChar(ch), ch).toBe(true);
    for (const ch of ' -.(é') expect(isWordChar(ch), ch).toBe(false);
  });
});

describe('typeAlongEngine — exact typing', () => {
  it('advances only on the correct next character', () => {
    let s = createState('ab');
    s = applyKey(s, 'x');
    expect(s.cursor).toBe(0);
    expect(s.mistakes).toBe(1);
    s = applyKey(s, 'a');
    expect(s.cursor).toBe(1);
    s = applyKey(s, 'b');
    expect(s.cursor).toBe(2);
    expect(s.done).toBe(true);
  });

  it('bumps errorTick on each wrong key so the view can reshake', () => {
    let s = createState('a');
    s = applyKey(s, 'q');
    s = applyKey(s, 'q');
    expect(s.errorTick).toBe(2);
    expect(s.cursor).toBe(0);
  });
});

describe('typeAlongEngine — elastic whitespace (formatting is optional)', () => {
  it('accepts a token stream regardless of formatting spaces', () => {
    for (const keys of ['n:=len(nums)', 'n := len(nums)', 'n :=len(nums)']) {
      let s = createState('n := len(nums)');
      s = type(s, keys);
      expect(s.done).toBe(true);
      expect(s.mistakes).toBe(0);
    }
  });

  it('flows across line breaks without pressing Enter', () => {
    let s = createState('a\nb\nc');
    s = type(s, 'abc');
    expect(s.done).toBe(true);
    expect(s.mistakes).toBe(0);
  });

  it('treats Space/Tab/Enter as no-ops — never advancing, never a mistake', () => {
    let s = createState('ab');
    s = applyKey(s, ' ');
    s = applyKey(s, '\t');
    s = applyKey(s, '\n');
    expect(s.cursor).toBe(0);
    expect(s.mistakes).toBe(0);
  });

  it('starts the cursor at the first meaningful glyph (skips indentation)', () => {
    const s = createState('    return x');
    expect(s.source[s.cursor]).toBe('r');
  });

  it('auto-skips trailing whitespace so a wrong char is measured at the next glyph', () => {
    let s = createState('a b');
    s = applyKey(s, 'a'); // cursor auto-skips the space, now on 'b'
    expect(s.source[s.cursor]).toBe('b');
    s = applyKey(s, 'z'); // wrong; expected 'b'
    expect(s.mistakes).toBe(1);
    expect(s.mistakeIndex[2]).toBe(1); // miss recorded at the 'b' index
  });
});

describe('typeAlongEngine — typeable vs skippable classification', () => {
  it('treats printable ASCII as typeable and everything else as skippable', () => {
    expect(isTypeable('a')).toBe(true);
    expect(isTypeable('(')).toBe(true);
    expect(isTypeable(' ')).toBe(false);
    expect(isTypeable('→')).toBe(false);
    expect(isSkippable('→')).toBe(true);
    expect(isSkippable('\n')).toBe(true);
    expect(isSkippable('_')).toBe(false);
  });
});

describe('typeAlongEngine — comments (auto-skipped)', () => {
  it('skips // line comments so the learner only types real code', () => {
    let s = createState('return false // same set → would form a cycle');
    s = type(s, 'returnfalse');
    expect(s.done).toBe(true);
    expect(s.mistakes).toBe(0);
  });

  it('treats a comment-only line as immediately done', () => {
    // U+201C/U+201D curly quotes + U+2014 em-dash inside a skipped comment.
    const s = createState('// \u201Chello\u201D \u2014 world');
    expect(s.done).toBe(true);
  });

  it('skips # comments only for hash-comment languages', () => {
    let py = createState('x = 1 # tally', 'python');
    py = type(py, 'x=1');
    expect(py.done).toBe(true);

    // Go / JS: `#` is not a comment — still typeable.
    let go = createState('# Heap Sort\ny');
    go = type(go, '#HeapSorty');
    expect(go.done).toBe(true);
  });

  it('skips block comments including multi-line spans', () => {
    let s = createState('a /* skip\nme */ b');
    s = type(s, 'ab');
    expect(s.done).toBe(true);
    expect(s.mistakes).toBe(0);
  });

  it('does not treat comment markers inside strings as comments', () => {
    let s = createState('"// not a comment"');
    s = type(s, '"//notacomment"');
    expect(s.done).toBe(true);
  });

  it('excludes comments from meaningful length / progress', () => {
    const s = createState('ab // zz');
    expect(progress(s)).toBe(0);
    expect(createState('// only').done).toBe(true);
  });
});

describe('typeAlongEngine — special / non-ASCII characters (auto-skipped)', () => {
  it('auto-skips Unicode arrows between typeable glyphs', () => {
    let s = createState('a→b');
    s = type(s, 'ab');
    expect(s.done).toBe(true);
    expect(s.mistakes).toBe(0);
  });

  it('lands the caret on the next typeable glyph after a special character', () => {
    let s = createState('a→b');
    s = applyKey(s, 'a');
    expect(s.source[s.cursor]).toBe('b');
    s = applyKey(s, 'b');
    expect(s.done).toBe(true);
  });

  it('treats typing a special glyph as a no-op (not a mistake)', () => {
    let s = createState('ab');
    s = applyKey(s, '→');
    expect(s.cursor).toBe(0);
    expect(s.mistakes).toBe(0);
  });

  it('excludes special characters from progress / meaningful length', () => {
    let s = createState('a→b');
    expect(progress(s)).toBe(0);
    s = applyKey(s, 'a');
    expect(progress(s)).toBeCloseTo(0.5, 5);
  });

  it('marks an all-special / whitespace source as immediately done', () => {
    expect(createState('→—\u201C\u201D').done).toBe(true);
    expect(createState(' \t\n').done).toBe(true);
  });

  it('jumps a function name even when a special glyph sits before the paren', () => {
    let s = createState('push→(x)');
    s = applyKey(s, '(');
    expect(s.source.slice(0, s.cursor)).toBe('push→(');
    expect(s.jumped).toBe('push'.length);
    expect(s.mistakes).toBe(0);
  });

  it('skips em-dashes in solution banners without requiring a hyphen key', () => {
    const banner = ['# Heap Sort \u2014 O(n log n)', ')'].join('');
    let s = createState(banner);
    s = type(s, ['#HeapSortO(nlogn)', ')'].join(''));
    expect(s.done).toBe(true);
    expect(s.mistakes).toBe(0);
  });
});

describe('typeAlongEngine — combo streak', () => {
  it('builds a combo on correct keys and resets it on a mistake', () => {
    let s = createState('abcd');
    s = type(s, 'ab');
    expect(s.combo).toBe(2);
    s = applyKey(s, 'z'); // wrong (expected 'c')
    expect(s.combo).toBe(0);
    expect(s.maxCombo).toBe(2);
    s = type(s, 'cd');
    expect(s.done).toBe(true);
    expect(s.maxCombo).toBe(2);
  });
});

describe('typeAlongEngine — function-name jump', () => {
  it('jumps a full identifier when "(" is typed first', () => {
    let s = createState('binarySearch(arr)');
    s = applyKey(s, '(');
    expect(s.source.slice(0, s.cursor)).toBe('binarySearch(');
    expect(s.jumped).toBe('binarySearch'.length);
    expect(s.lastJump).toEqual({ from: 0, to: 'binarySearch'.length });
  });

  it('jumps the remainder when the name is partially typed', () => {
    let s = createState('push(x)');
    s = type(s, 'pu');
    s = applyKey(s, '(');
    expect(s.source.slice(0, s.cursor)).toBe('push(');
    expect(s.jumped).toBe(2); // only "sh" was auto-filled
  });

  it('does NOT jump language keywords — they must be typed', () => {
    let s = createState('for(i)');
    s = applyKey(s, '(');
    expect(s.cursor).toBe(0);
    expect(s.mistakes).toBe(1);
    s = type(s, 'for(');
    expect(s.source.slice(0, s.cursor)).toBe('for(');
  });

  it('does NOT jump a bare variable name (not followed by paren)', () => {
    let s = createState('total = 0');
    s = applyKey(s, '(');
    expect(s.cursor).toBe(0);
    expect(s.mistakes).toBe(1);
  });

  it('does NOT jump a pure-numeric token — numbers are never function names', () => {
    let s = createState('123(x)');
    s = applyKey(s, '(');
    expect(s.cursor).toBe(0);
    expect(s.mistakes).toBe(1);
  });

  it('jumps library calls that are not reserved keywords (e.g. require)', () => {
    let s = createState("require('x')");
    s = applyKey(s, '(');
    expect(s.source.slice(0, s.cursor)).toBe('require(');
  });

  it('enforces a method receiver but jumps the method call', () => {
    let s = createState('stack.push(v)');
    // receiver "stack" is enforced (typed), "." typed, then "push" jumped via "("
    s = type(s, 'stack.');
    s = applyKey(s, '(');
    expect(s.source.slice(0, s.cursor)).toBe('stack.push(');
  });
});

describe('typeAlongEngine — helpers', () => {
  it('reports accuracy from strokes and mistakes', () => {
    let s = createState('ab');
    s = applyKey(s, 'z'); // miss
    s = applyKey(s, 'a');
    s = applyKey(s, 'b');
    expect(accuracy(s)).toBeCloseTo(2 / 3, 5);
  });

  it('reports progress as a fraction of the section', () => {
    let s = createState('abcd');
    s = type(s, 'ab');
    expect(progress(s)).toBeCloseTo(0.5, 5);
  });

  it('splits on blank lines and trims trailing whitespace', () => {
    const sections = splitSections('def a():\n    return 1\n\n\ndef b():\n    return 2\n');
    expect(sections).toHaveLength(2);
    expect(sections[0]).toBe('def a():\n    return 1');
    expect(sections[1]).toBe('def b():\n    return 2');
  });

  it('falls back to a single section when there are no blank lines', () => {
    expect(splitSections('a\nb\nc')).toEqual(['a\nb\nc']);
  });

  it('returns no sections for blank or whitespace-only input', () => {
    expect(splitSections('')).toEqual([]);
    expect(splitSections('\n\n\n')).toEqual([]);
    expect(splitSections('  \n \t \n')).toEqual([]);
  });

  it('strips a leading blank line but keeps the first line indentation', () => {
    expect(splitSections('\n    return 1')).toEqual(['    return 1']);
  });

  it('normalizes CRLF and leading/trailing blank lines in createState', () => {
    expect(normalizeSource('a\r\nb\r\n')).toBe('a\nb');
    const s = createState('\n\n  code\r\n');
    expect(s.source).toBe('  code');
    expect(s.done).toBe(false);
  });

  it('treats an all-whitespace source as immediately done', () => {
    expect(createState('   \n\n').done).toBe(true);
  });

  it('splits units line-by-line, skipping blank lines', () => {
    expect(splitUnits('a\nb\n\nc', 'line')).toEqual(['a', 'b', 'c']);
  });

  it('keeps a for-loop body as one chunk even when longer than 4 lines', () => {
    const src = [
      'for i := 0; i < n; i++ {',
      '\ta := 1',
      '\tb := 2',
      '\tc := 3',
      '\td := 4',
      '\te := 5',
      '}',
    ].join('\n');
    expect(splitUnits(src, 'chunk')).toEqual([src]);
  });

  it('splits if and else into separate complete chunk units', () => {
    const src = ['if ok {', '\treturn a', '} else {', '\treturn b', '}'].join('\n');
    expect(splitUnits(src, 'chunk')).toEqual(['if ok {\n\treturn a\n}', 'else {\n\treturn b\n}']);
  });

  it('keeps a nested if inside a for-loop in the same chunk unit', () => {
    const src = [
      'for i := 0; i < n; i++ {',
      '\tif ok {',
      '\t\tuse(i)',
      '\t}',
      '\tnext()',
      '}',
    ].join('\n');
    expect(splitUnits(src, 'chunk')).toEqual([src]);
  });

  it('keeps a braceless guard and a Python block to their own lines in chunk mode', () => {
    const js = ['if (!root) return 0;', 'const left = depth(root.left);', 'return left + 1;'].join(
      '\n',
    );
    expect(splitUnits(js, 'chunk')).toEqual([
      'if (!root) return 0;',
      'const left = depth(root.left);\nreturn left + 1;',
    ]);
    const py = [
      'for x in xs:',
      '    if x in seen:',
      '        return True',
      '    seen.add(x)',
      'return False',
    ].join('\n');
    expect(splitUnits(py, 'chunk')).toEqual([
      'for x in xs:\n    if x in seen:\n        return True\n    seen.add(x)',
      'return False',
    ]);
    const loop = ['for (let i = 0;', '     i < n;', '     i++) {', '  sum += i;', '}'].join('\n');
    expect(splitUnits(`${loop}\nreturn sum;`, 'chunk')).toEqual([loop, 'return sum;']);
  });

  it('splits blank-line-separated simple statements in chunk mode', () => {
    expect(splitUnits('l1\nl2\nl3\nl4\n\nx\ny', 'chunk')).toEqual(['l1\nl2\nl3\nl4', 'x\ny']);
  });

  it('returns the whole solution as one unit in full granularity', () => {
    expect(splitUnits('a\nb\nc', 'full')).toEqual(['a\nb\nc']);
  });

  it('returns no units for blank input at any granularity', () => {
    expect(splitUnits('\n\n', 'line')).toEqual([]);
    expect(splitUnits('', 'chunk')).toEqual([]);
  });

  it('classifies keywords and word bounds', () => {
    expect(isKeyword('func')).toBe(true);
    expect(isKeyword('binarySearch')).toBe(false);
    expect(wordBoundsAround('a.push', 2)).toEqual({ start: 2, end: 6 });
    expect(wordBoundsAround('a.push', 1)).toBeNull(); // "." is not a word char
  });
});

describe('typeAlongEngine — typing a span', () => {
  const src = 'a = 1\n\n// note\nb = 2\nc = 3';

  it('maps lines to offsets and back', () => {
    expect(spanForLines(src, 3, 3)).toEqual({ start: 15, end: 20 });
    expect(src.slice(15, 20)).toBe('b = 2');
    expect(spanForLines(src, 3, 9)).toEqual({ start: 15, end: src.length });
    expect(lineIndexAt(src, 0)).toBe(0);
    expect(lineIndexAt(src, 15)).toBe(3);
    expect(lineIndexAt(src, src.length)).toBe(4);
  });

  it('knows which lines hold code', () => {
    const mask = createState(src, 'go').commentMask;
    expect(typeableLines(src, mask)).toEqual([true, false, false, true, true]);
  });

  it('starts at the span and finishes at its end, leaving the rest untyped', () => {
    let state = createState(src, 'go', spanForLines(src, 3, 3));
    expect(state.cursor).toBe(15);
    expect(state.done).toBe(false);
    expect(spanCount(state)).toBe(3);
    state = type(state, 'b=');
    expect(typedCount(state)).toBe(2);
    expect(progress(state)).toBeCloseTo(2 / 3);
    state = type(state, '2');
    expect(state.done).toBe(true);
    expect(state.cursor).toBe(20);
    // Past the end: nothing more is asked for.
    expect(applyKey(state, 'c')).toBe(state);
  });

  it('types from a span start through the end of the source', () => {
    let state = createState(src, 'go', spanForLines(src, 4, 4));
    state = type(state, 'c=3');
    expect(state.done).toBe(true);
    expect(state.cursor).toBe(src.length);
  });

  it('treats a span with nothing to type as already done', () => {
    const state = createState(src, 'go', spanForLines(src, 1, 2));
    expect(state.done).toBe(true);
    expect(progress(state)).toBe(1);
  });
});
