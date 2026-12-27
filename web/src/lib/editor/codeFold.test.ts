import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { allSectionFoldRanges, sectionFoldRange } from './codeFold';

const twoSumGo = `package main

func twoSum(nums []int, target int) []int {
	seen := make(map[int]int)
	for i, v := range nums {
		if j, ok := seen[target-v]; ok {
			return []int{j, i}
		}
		seen[v] = i
	}
	return nil
}

func helper() int {
	return 1
}
`;

describe('sectionFoldRange', () => {
  it('finds func body range in Go', () => {
    const state = EditorState.create({ doc: twoSumGo });
    const range = sectionFoldRange(state, 3, 'go');
    expect(range).not.toBeNull();
    expect(state.sliceDoc(range!.from, range!.to)).toContain('seen := make');
    expect(state.sliceDoc(range!.from, range!.to)).toContain('return nil');
  });

  it('finds helper func body separately', () => {
    const state = EditorState.create({ doc: twoSumGo });
    let helperLine = 0;
    for (let n = 1; n <= state.doc.lines; n++) {
      if (state.doc.line(n).text.includes('func helper')) {
        helperLine = n;
        break;
      }
    }
    const range = sectionFoldRange(state, helperLine, 'go');
    expect(range).not.toBeNull();
    expect(state.sliceDoc(range!.from, range!.to).trim()).toBe('return 1');
  });
});

describe('sectionFoldRange with braces in the parameter list', () => {
  it('folds the body, not a destructured parameter or struct{} type', () => {
    const js = EditorState.create({ doc: 'function solve({ nums, k }) {\n  return k;\n}\n' });
    const jsRange = sectionFoldRange(js, 1, 'javascript');
    expect(js.sliceDoc(jsRange!.from, jsRange!.to).trim()).toBe('return k;');

    const go = EditorState.create({
      doc: 'func walk(seen map[int]struct{}, n int) int {\n\treturn n\n}\n',
    });
    const goRange = sectionFoldRange(go, 1, 'go');
    expect(go.sliceDoc(goRange!.from, goRange!.to).trim()).toBe('return n');
  });
});

describe('allSectionFoldRanges', () => {
  it('returns one range per top-level func', () => {
    const state = EditorState.create({ doc: twoSumGo });
    const ranges = allSectionFoldRanges(state, 'go');
    expect(ranges.length).toBe(2);
  });

  it('skips a trailing brace-less header instead of throwing', () => {
    // The brace search used to run one line past the end of the document and call
    // `doc.line(doc.lines + 1)`, so a header on the last line threw a RangeError —
    // which broke the fold gutter and "collapse all sections" for the whole file.
    const state = EditorState.create({ doc: `${twoSumGo}\nfunc trailing() int` });

    expect(() => allSectionFoldRanges(state, 'go')).not.toThrow();
    expect(allSectionFoldRanges(state, 'go').length).toBe(2);
    expect(sectionFoldRange(state, state.doc.lines, 'go')).toBeNull();
  });

  it('folds type struct bodies in Go', () => {
    const src = `package main

type Node struct {
	Val int
	Next *Node
}
`;
    const state = EditorState.create({ doc: src });
    const ranges = allSectionFoldRanges(state, 'go');
    expect(ranges.length).toBe(1);
    expect(state.sliceDoc(ranges[0]!.from, ranges[0]!.to)).toContain('Val int');
  });
});

describe('section headers a file commonly opens with', () => {
  it.each([
    ['java', 'public class Solution {\n  int a;\n}\n'],
    ['java', 'interface Shape {\n  int area();\n}\n'],
    ['javascript', 'export default function solve(a) {\n  return a;\n}\n'],
    ['javascript', 'const solve = (a) => {\n  return a;\n}\n'],
    ['typescript', 'export class Cache {\n  size = 0;\n}\n'],
    ['python', 'async def solve(a):\n    return a\n'],
  ])('%s: folds %s', (lang, doc) => {
    expect(allSectionFoldRanges(EditorState.create({ doc }), lang)).toHaveLength(1);
  });
});
