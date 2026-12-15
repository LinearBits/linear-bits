import { describe, expect, it } from 'vitest';
import { shapeHash, shapeString } from './fingerprint';
import { matchConcepts } from './concepts';
import { extractBlocks } from './extract';
import { buildEchoIndex } from './cluster';

describe('fingerprint', () => {
  it('is rename-invariant', () => {
    expect(shapeHash('a[i], a[j] = a[j], a[i]')).toBe(shapeHash('x[p], x[q] = x[q], x[p]'));
  });

  it('keeps keywords but collapses identifiers, numbers, strings', () => {
    expect(shapeString('for i := 0; i < 10; i++')).toBe(shapeString('for k := 0; k < 99; k++'));
    expect(shapeString('return "yes"')).toBe(shapeString('return "no"'));
  });

  it('separates genuinely different statements', () => {
    expect(shapeHash('return x + 1')).not.toBe(shapeHash('return x * 1'));
  });

  it('ignores comments', () => {
    expect(shapeHash('x := 1 // set x')).toBe(shapeHash('x := 1'));
    expect(shapeString('a = b # note')).toBe(shapeString('a = b'));
  });

  it('does not treat // inside a string as a comment', () => {
    // Regression: the `//` in the string must not swallow `+ name`.
    expect(shapeString('path = base + "//" + name')).toBe('n = n + s + n');
  });

  it('collapses a number without eating trailing member/range syntax', () => {
    expect(shapeString('for i in 0..n')).toBe('for n in 0 . . n');
    expect(shapeString('x = 5.toString()')).toBe('n = 0 . n ( )');
  });

  it('handles Go raw backtick strings ending with backslash and Python triple-quoted strings/docstrings', () => {
    expect(shapeString('re := `\\`\nx := 1', 'go')).toBe('n : = s n : = 0');
    expect(shapeString('def f(x):\n    """Doc "quote" here."""\n    return x', 'python')).toBe(
      'def n ( n ) : return n',
    );
    expect(shapeString('msg = """a "b" # c""" # note', 'python')).toBe('n = s');
  });
});

describe('concepts', () => {
  it('names a tuple swap', () => {
    expect(matchConcepts('nums[i], nums[j] = nums[j], nums[i]')).toContain('swap');
  });

  it('names a temp-variable swap', () => {
    const t = 'tmp := a[i]\na[i] = a[j]\na[j] = tmp';
    expect(matchConcepts(t)).toContain('swap');
  });

  it('names a binary-search midpoint', () => {
    expect(matchConcepts('mid := lo + (hi-lo)/2')).toContain('binary-search-mid');
    expect(matchConcepts('mid = (left + right) >> 1')).toContain('binary-search-mid');
  });

  it('names a guard, an enqueue, and a frequency count', () => {
    expect(matchConcepts('if len(nums) == 0 {\n\treturn 0\n}')).toContain('guard-empty');
    expect(matchConcepts('queue = append(queue, next)')).toContain('enqueue');
    expect(matchConcepts('count[c]++')).toContain('hashmap-count');
  });

  it('does not false-positive on a plain assignment', () => {
    expect(matchConcepts('total := a + b')).toHaveLength(0);
  });
});

const BUBBLE = `func bubble(nums []int) {
	n := len(nums)
	for i := 0; i < n; i++ {
		for j := 0; j < n-1; j++ {
			if nums[j] > nums[j+1] {
				nums[j], nums[j+1] = nums[j+1], nums[j]
			}
		}
	}
}`;

const REVERSE = `func reverse(out []byte) {
	l, r := 0, len(out)-1
	for l < r {
		out[l], out[r] = out[r], out[l]
		l++
		r--
	}
}`;

describe('extract + cluster', () => {
  it('extracts a swap block from a solution', () => {
    const blocks = extractBlocks({
      problemId: 'bubble',
      title: 'Bubble sort',
      difficulty: 'Easy',
      lang: 'go',
      code: BUBBLE,
    });
    expect(blocks.some((b) => b.concepts.includes('swap'))).toBe(true);
  });

  it('groups the same concept across two problems into one echo group', () => {
    const blocks = [
      ...extractBlocks({
        problemId: 'bubble',
        title: 'Bubble sort',
        difficulty: 'Easy',
        lang: 'go',
        code: BUBBLE,
      }),
      ...extractBlocks({
        problemId: 'reverse',
        title: 'Reverse',
        difficulty: 'Medium',
        lang: 'go',
        code: REVERSE,
      }),
    ];
    const index = buildEchoIndex(blocks, 2);
    const swap = index.groups.find((g) => g.concept === 'swap');
    expect(swap).toBeDefined();
    expect(swap!.size).toBe(2);
    expect(swap!.members.map((m) => m.problemId).sort()).toEqual(['bubble', 'reverse']);
  });

  it('drops groups seen in only one problem', () => {
    const blocks = extractBlocks({
      problemId: 'solo',
      title: 'Solo',
      difficulty: 'Easy',
      lang: 'go',
      code: REVERSE,
    });
    const index = buildEchoIndex(blocks, 1);
    expect(index.groups).toHaveLength(0);
  });
});

describe('shape fingerprints by language', () => {
  it("keeps Python's // floor division in the shape instead of dropping the line as a comment", () => {
    // `half = n // 2` used to fingerprint exactly like `half = n`.
    expect(shapeHash('half = n // 2', 'python')).not.toBe(shapeHash('half = n', 'python'));
    expect(shapeHash('x = 1  # note', 'python')).toBe(shapeHash('x = 1', 'python'));
  });

  it('keeps a JavaScript private field instead of reading # as a comment', () => {
    expect(shapeHash('this.#count += 1', 'javascript')).not.toBe(shapeHash('this.', 'javascript'));
    expect(shapeHash('x := 1 // note', 'go')).toBe(shapeHash('x := 1', 'go'));
  });
});
