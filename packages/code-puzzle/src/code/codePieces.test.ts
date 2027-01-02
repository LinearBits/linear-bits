import { describe, expect, it } from 'vitest';
import {
  assembleDraft,
  capToMaxPieces,
  foldLeadingCloseBraces,
  isBraceOnlyPiece,
  isPreambleOnlyPiece,
  joinPieces,
  MAX_PIECES,
  MIN_REASSEMBLE_PIECES,
  mergeBraceOnlyPieces,
  resolveCodePieces,
  splitCodeIntoPieces,
  stripPreamblePieces,
  type CodePiece,
} from './codePieces';

const amountPainted = `package main
func amountPainted(paint [][]int) []int {
	maxR := 0
	for _, p := range paint {
		if p[1] > maxR {
			maxR = p[1]
		}
	}
	jump := make([]int, maxR+1)
	res := make([]int, len(paint))
	for day, p := range paint {
		l, r := p[0], p[1]
		cnt := 0
		for i := l; i < r; {
			if jump[i] == 0 {
				jump[i] = i + 1
				cnt++
				i++
			} else {
				next := jump[i]
				jump[i] = r
				i = next
			}
		}
		res[day] = cnt
	}
	return res
}`;

describe('isBraceOnlyPiece', () => {
  it('detects brace-only blocks', () => {
    expect(isBraceOnlyPiece('}')).toBe(true);
    expect(isBraceOnlyPiece('\t}')).toBe(true);
    expect(isBraceOnlyPiece('{\n}')).toBe(true);
    expect(isBraceOnlyPiece('\treturn x\n}')).toBe(false);
    expect(isBraceOnlyPiece('\tfor _, p := range paint {')).toBe(false);
  });
});

describe('mergeBraceOnlyPieces', () => {
  it('merges trailing close brace into previous piece', () => {
    const pieces: CodePiece[] = [
      { id: 'a', code: '\treturn cur', role: 'return' },
      { id: 'b', code: '}', role: 'close block' },
    ];
    const before = joinPieces(pieces);
    const merged = mergeBraceOnlyPieces(pieces);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.code).toBe('\treturn cur\n}');
    expect(joinPieces(merged)).toBe(before);
  });

  it('merges leading close brace into next piece', () => {
    const pieces: CodePiece[] = [
      { id: 'a', code: '\t}', role: 'close block' },
      { id: 'b', code: '\treturn res', role: 'return' },
    ];
    const before = joinPieces(pieces);
    const merged = mergeBraceOnlyPieces(pieces);
    expect(merged).toHaveLength(1);
    expect(joinPieces(merged)).toBe(before);
  });
});

describe('splitCodeIntoPieces', () => {
  it('does not emit brace-only pieces for amountPainted', () => {
    const pieces = splitCodeIntoPieces(amountPainted);
    expect(pieces).not.toBeNull();
    expect(pieces!.every((p) => !isBraceOnlyPiece(p.code))).toBe(true);
  });

  it('does not emit package main as the first block', () => {
    const pieces = splitCodeIntoPieces(amountPainted);
    expect(pieces).not.toBeNull();
    expect(pieces![0]!.code.trim().startsWith('package main')).toBe(false);
    expect(pieces![0]!.code.trim().startsWith('func ')).toBe(true);
  });

  it('splits snippets that start with func (no package clause)', () => {
    const source = `func reverseArray(nums []int) {
	for i, j := 0, len(nums)-1; i < j; i, j = i+1, j-1 {
		nums[i], nums[j] = nums[j], nums[i]
	}
}
`;
    const pieces = splitCodeIntoPieces(source);
    expect(pieces).not.toBeNull();
    expect(pieces!.length).toBeGreaterThanOrEqual(2);
    expect(pieces![0]!.code.trim().startsWith('func reverseArray')).toBe(true);
    expect(assembleDraft(source, pieces!).trimEnd()).toBe(source.trimEnd());
  });

  it.each([
    [
      'python',
      `from typing import List


def reverse_array(nums: List[int]) -> None:
    i, j = 0, len(nums) - 1
    while i < j:
        nums[i], nums[j] = nums[j], nums[i]
        i, j = i + 1, j - 1`,
    ],
    [
      'java',
      `class Solution {
    void reverseArray(int[] nums) {
        int i = 0;
        int j = nums.length - 1;
        while (i < j) {
            int value = nums[i];
            nums[i++] = nums[j];
            nums[j--] = value;
        }
    }
}`,
    ],
  ])('splits and reconstructs %s snippets', (_language, source) => {
    const pieces = splitCodeIntoPieces(source);
    expect(pieces?.length).toBeGreaterThanOrEqual(MIN_REASSEMBLE_PIECES);
    expect(assembleDraft(source, pieces!).trimEnd()).toBe(source.trimEnd());
  });

  it('reassembles to the full source via assembleDraft', () => {
    const pieces = splitCodeIntoPieces(amountPainted);
    expect(pieces).not.toBeNull();
    expect(assembleDraft(amountPainted, pieces!).trimEnd()).toBe(amountPainted.trimEnd());
  });

  it('emits at most MAX_PIECES blocks', () => {
    const pieces = splitCodeIntoPieces(amountPainted);
    expect(pieces).not.toBeNull();
    expect(pieces!.length).toBeLessThanOrEqual(MAX_PIECES);
  });

  it('starts a new piece for := and = assignments that follow a closed block', () => {
    const colonSource = `func partition(x int) (int, int) {
	for i := 1; i <= x; i++ {
		x ^= i
	}
	rightBit := x & -x
	y := 0
	for i := 1; i <= x; i++ {
		if i&rightBit != 0 {
			y ^= i
		}
	}
	return rightBit, y
}
`;
    const eqSource = `func pick(nums []int) int {
	best := 0
	for _, v := range nums {
		if v > best {
			best = v
		}
	}
	ans = best
	return ans
}
`;
    const colonPieces = splitCodeIntoPieces(colonSource);
    expect(colonPieces).not.toBeNull();
    expect(colonPieces!.some((p) => p.code.trimStart().startsWith('rightBit'))).toBe(true);
    expect(assembleDraft(colonSource, colonPieces!).trimEnd()).toBe(colonSource.trimEnd());

    const eqPieces = splitCodeIntoPieces(eqSource);
    expect(eqPieces).not.toBeNull();
    expect(eqPieces!.some((p) => p.code.trimStart().startsWith('ans ='))).toBe(true);
    expect(assembleDraft(eqSource, eqPieces!).trimEnd()).toBe(eqSource.trimEnd());
  });

  it('keeps rightBit as its own tray piece for find-duplicate-and-missing', () => {
    const source = `func findDuplicateAndMissing(nums []int) (int, int) {
	n := len(nums)
	xorAll := 0
	for i := 1; i <= n; i++ {
		xorAll ^= i
	}
	for _, v := range nums {
		xorAll ^= v
	}
	rightBit := xorAll & -xorAll
	x, y := 0, 0
	for i := 1; i <= n; i++ {
		if i&rightBit != 0 {
			x ^= i
		} else {
			y ^= i
		}
	}
	for _, v := range nums {
		if v&rightBit != 0 {
			x ^= v
		} else {
			y ^= v
		}
	}
	if nums[x-1] == x {
		return x, y
	}
	return y, x
}
`;
    const pieces = splitCodeIntoPieces(source);
    expect(pieces).not.toBeNull();
    expect(pieces!.length).toBeGreaterThan(4);
    expect(pieces!.length).toBeLessThanOrEqual(MAX_PIECES);
    expect(pieces![0]!.code).toContain('func findDuplicateAndMissing');
    expect(pieces!.some((p) => p.code.trimStart().startsWith('rightBit'))).toBe(true);
    expect(pieces!.some((p) => p.code.includes('return y, x'))).toBe(true);
    expect(assembleDraft(source, pieces!).trimEnd()).toBe(source.trimEnd());
  });
});

describe('foldLeadingCloseBraces', () => {
  it('folds orphan leading } into the previous piece', () => {
    const folded = foldLeadingCloseBraces([
      { id: 'a', code: '\tfor {\n\t\tx++', role: 'loop' },
      { id: 'b', code: '\t}\n\tans = x', role: 'close block' },
    ]);
    expect(folded).toHaveLength(2);
    expect(folded[0]!.code).toContain('\t}');
    expect(folded[1]!.code.trimStart().startsWith('ans =')).toBe(true);
  });
});

describe('capToMaxPieces', () => {
  it('keeps the first meaningful head through blank merges without mutating input', () => {
    const pieces = [' ', '', 'value := 2', 'first()', 'second()', 'third()', 'fourth()', 'last()']
      .map((code, index) => Object.freeze({ code, id: String(index), role: 'body' }));
    const result = capToMaxPieces(pieces);
    expect(result.map((piece) => piece.id)).toEqual(['0', '2', '3', '5', '6', '7']);
    expect(result.map((piece) => piece.code).join('\n')).toBe(pieces.map((piece) => piece.code).join('\n'));
  });

  it('avoids swallowing protected statement heads when possible', () => {
    const many: CodePiece[] = Array.from({ length: 8 }, (_, i) => ({
      id: `p${i}`,
      code: i === 3 ? '\trightBit := x & -x\n\ty := 0' : `\tstep${i}()`,
      role: i === 3 ? 'statement' : 'call',
    }));
    const capped = capToMaxPieces(many);
    expect(capped.length).toBe(MAX_PIECES);
    expect(capped.some((p) => p.code.trimStart().startsWith('rightBit'))).toBe(true);
  });
});

describe('stripPreamblePieces', () => {
  it('strips leading preamble-only blocks and inline header lines', () => {
    const pieces: CodePiece[] = [
      { id: 'pkg', code: 'package main', role: 'package declaration' },
      {
        id: 'fn',
        code: 'package main\nfunc f() int {\n\treturn 1\n}',
        role: 'function signature',
      },
    ];
    const stripped = stripPreamblePieces(pieces);
    expect(stripped).toHaveLength(1);
    expect(stripped[0]!.code.trim().startsWith('func f()')).toBe(true);
    expect(assembleDraft('package main\nfunc f() int {\n\treturn 1\n}', stripped).trimEnd()).toBe(
      'package main\nfunc f() int {\n\treturn 1\n}'.trimEnd(),
    );
  });
});

describe('resolveCodePieces', () => {
  it('merges curated trailing close brace pieces', () => {
    const curated: CodePiece[] = [
      { id: 'sig', code: 'func f() int {', role: 'signature' },
      { id: 'init', code: '\tx := 0', role: 'init' },
      { id: 'body', code: '\treturn x', role: 'return' },
      { id: 'close', code: '}', role: 'close block' },
    ];

    const before = joinPieces(curated);
    const resolved = resolveCodePieces('', curated);
    expect(resolved).not.toBeNull();
    expect(resolved!.every((p) => !isBraceOnlyPiece(p.code))).toBe(true);
    expect(joinPieces(resolved!)).toBe(before);
    expect(resolved!.length).toBe(3);
  });

  it('strips curated package main preamble block', () => {
    const source = 'package main\nfunc f() int {\n\tx := 0\n\treturn x\n}';
    const curated: CodePiece[] = [
      { id: 'pkg', code: 'package main', role: 'package declaration' },
      { id: 'sig', code: 'func f() int {', role: 'signature' },
      { id: 'init', code: '\tx := 0', role: 'init' },
      { id: 'body', code: '\treturn x', role: 'return' },
      { id: 'close', code: '}', role: 'close block' },
    ];
    const resolved = resolveCodePieces(source, curated);
    expect(resolved).not.toBeNull();
    expect(isPreambleOnlyPiece(resolved![0]!.code)).toBe(false);
    expect(resolved![0]!.code.startsWith('func f()')).toBe(true);
    expect(assembleDraft(source, resolved!).trimEnd()).toBe(source.trimEnd());
    expect(resolved!.length).toBe(3);
  });

  it('caps curated arrays to MAX_PIECES and preserves source', () => {
    const source =
      'package main\nfunc f() int {\n\ta := 0\n\tb := 1\n\tc := 2\n\treturn a + b + c\n}';
    const curated: CodePiece[] = [
      { id: 'sig', code: 'func f() int {', role: 'signature' },
      { id: 'a', code: '\ta := 0', role: 'init a' },
      { id: 'b', code: '\tb := 1', role: 'init b' },
      { id: 'c', code: '\tc := 2', role: 'init c' },
      { id: 'sum', code: '\treturn a + b + c', role: 'return' },
      { id: 'close', code: '}', role: 'close' },
      { id: 'extra1', code: '', role: 'pad' },
      { id: 'extra2', code: '', role: 'pad' },
    ].filter((p) => p.code.length > 0);
    const resolved = resolveCodePieces(source, curated);
    expect(resolved).not.toBeNull();
    expect(resolved!.length).toBeLessThanOrEqual(MAX_PIECES);
    expect(assembleDraft(source, resolved!).trimEnd()).toBe(source.trimEnd());
  });

  it('prefers auto-split when curated does not reconstruct source', () => {
    const source =
      'package main\nfunc twoSum(numbers []int, target int) []int {\n\tlo, hi := 0, len(numbers)-1\n\tfor lo < hi {\n\t\tif numbers[lo]+numbers[hi] == target {\n\t\t\treturn []int{lo + 1, hi + 1}\n\t\t}\n\t\tif numbers[lo]+numbers[hi] < target {\n\t\t\tlo++\n\t\t} else {\n\t\t\thi--\n\t\t}\n\t}\n\treturn nil\n}';
    const curated: CodePiece[] = [
      { id: 'sig', code: 'func twoSum(nums []int, target int) []int {', role: 'signature' },
      { id: 'init', code: '\tleft, right := 0, len(nums)-1', role: 'init' },
      { id: 'loop', code: '\tfor left < right {', role: 'loop' },
      { id: 'close', code: '\t}\n\treturn nil\n}', role: 'close' },
    ];
    const resolved = resolveCodePieces(source, curated);
    expect(resolved).not.toBeNull();
    expect(assembleDraft(source, resolved!).trimEnd()).toBe(source.trimEnd());
    expect(resolved!.length).toBeLessThanOrEqual(MAX_PIECES);
  });

  it('falls back to curated tray when source cannot auto-split', () => {
    const source = 'package main\nfunc f() {}';
    const curated: CodePiece[] = [
      { id: 'sig', code: 'func f() {', role: 'signature' },
      { id: 'body', code: '\treturn 1', role: 'return' },
      { id: 'close', code: '}', role: 'close' },
    ];
    expect(splitCodeIntoPieces(source)).toBeNull();
    const resolved = resolveCodePieces(source, curated);
    expect(resolved).not.toBeNull();
    expect(resolved!.length).toBeLessThanOrEqual(MAX_PIECES);
    expect(resolved!.length).toBeGreaterThanOrEqual(2);
  });
});
