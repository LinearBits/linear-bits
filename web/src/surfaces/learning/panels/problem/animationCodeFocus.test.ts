import { describe, expect, it } from 'vitest';
import { readAccountQueryData } from '@/platform/api/query/accountQuery';
import {
  animationAutoFocusShard,
  animationAutoFocusShardQuery,
  animationHasCodeFocus,
  animationsWithCodeFocus,
  ensureAnimationAutoFocus,
  ensureAnimationAutoFocusFor,
  entryLineFor,
  focusLineForMove,
} from './animationCodeFocus';

const JAVA = `class Solution {
    int search(int[] nums, int target) {
        int lo = 0;
        int hi = nums.length - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }
}`.split('\n');

const GO = `func search(nums []int, target int) int {
	lo, hi := 0, len(nums)-1
	for lo <= hi {
		mid := (lo + hi) / 2
		switch {
		case nums[mid] == target:
			return mid
		case nums[mid] < target:
			lo = mid + 1
		default:
			hi = mid - 1
		}
	}
	return -1
}`.split('\n');

const PYTHON = `def search(nums: list[int], target: int) -> int:
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1`.split('\n');

/** The line each move should land on, read out of the port itself. */
function line(port: readonly string[], index: number | null): string | null {
  return index === null ? null : (port[index]?.trim() ?? null);
}

describe('animationCodeFocus', () => {
  it('follows binary search through the Java port', () => {
    const at = (move: string) => line(JAVA, focusLineForMove('binary-search', move, JAVA));
    expect(at('INIT')).toBe('int lo = 0;');
    expect(at('MID')).toBe('int mid = lo + (hi - lo) / 2;');
    expect(at('RIGHT')).toBe('if (nums[mid] < target) lo = mid + 1;');
    expect(at('LEFT')).toBe('else hi = mid - 1;');
    expect(at('FOUND')).toBe('if (nums[mid] == target) return mid;');
    expect(at('MISS')).toBe('return -1;');
  });

  it('lands on the same statements in the Go and Python ports', () => {
    const go = (move: string) => line(GO, focusLineForMove('binary-search', move, GO));
    expect(go('INIT')).toBe('lo, hi := 0, len(nums)-1');
    expect(go('MID')).toBe('mid := (lo + hi) / 2');
    expect(go('RIGHT')).toBe('lo = mid + 1');
    expect(go('LEFT')).toBe('hi = mid - 1');
    expect(go('MISS')).toBe('return -1');

    const py = (move: string) => line(PYTHON, focusLineForMove('binary-search', move, PYTHON));
    expect(py('INIT')).toBe('lo, hi = 0, len(nums) - 1');
    expect(py('MID')).toBe('mid = (lo + hi) // 2');
    expect(py('RIGHT')).toBe('lo = mid + 1');
    expect(py('LEFT')).toBe('hi = mid - 1');
    expect(py('MISS')).toBe('return -1');
  });

  it('does not confuse the `hi` setup line with the `hi = mid - 1` branch', () => {
    // `int hi = nums.length - 1;` is an assignment to hi too — LEFT must skip it.
    expect(focusLineForMove('binary-search', 'LEFT', JAVA)).toBe(8);
  });

  it('reports no line for an animation with no authored mapping', () => {
    expect(animationHasCodeFocus('binary-search')).toBe(true);
    expect(animationHasCodeFocus('not-an-animation')).toBe(false);
    expect(focusLineForMove('not-an-animation', 'PATTERN', JAVA)).toBeNull();
    expect(animationsWithCodeFocus()).toContain('binary-search');
    expect(animationsWithCodeFocus()).not.toContain('not-an-animation');
  });

  it('reports no line for a move the animation never records', () => {
    expect(focusLineForMove('binary-search', 'PATTERN', JAVA)).toBeNull();
  });

  it('anchors a pattern to its enclosing method when two walks look identical', () => {
    // A trie's insert and search descend through the same-looking statement;
    // only the anchor separates them.
    const trie = `class Trie:
    def insert(self, word):
        node = self.root
        for char in word:
            node = node.children.setdefault(char, TrieNode())
        node.is_end = True

    def search(self, word):
        node = self.root
        for char in word:
            if char not in node.children:
                return False
            node = node.children[char]
        return node.is_end`.split('\n');

    expect(line(trie, focusLineForMove('trie', 'DOWN', trie))).toBe(
      'node = node.children.setdefault(char, TrieNode())',
    );
    expect(line(trie, focusLineForMove('trie', 'MATCH', trie))).toBe('node = node.children[char]');
    expect(line(trie, focusLineForMove('trie', 'MISS', trie))).toBe('return False');
  });

  it('uses the caption to tell two callers of the same move apart', () => {
    // A heap's SWAP happens in sift-up and sift-down; only the sentence says which.
    const heap = `func (h *MinHeap) siftUp(i int) {
	for i > 0 {
		p := (i - 1) / 2
		h.a[i], h.a[p] = h.a[p], h.a[i]
	}
}

func (h *MinHeap) siftDown(i int) {
	for {
		l, r, smallest := 2*i+1, 2*i+2, i
		h.a[i], h.a[smallest] = h.a[smallest], h.a[i]
	}
}`.split('\n');

    const up = {
      type: 'SWAP',
      caption: '3 < parent 5, so swap them to bubble the smaller value up.',
    };
    const down = {
      type: 'SWAP',
      caption: '9 > child 4, so swap them to push the larger value down.',
    };
    expect(line(heap, focusLineForMove('heap-operations', up, heap))).toBe(
      'h.a[i], h.a[p] = h.a[p], h.a[i]',
    );
    expect(line(heap, focusLineForMove('heap-operations', down, heap))).toBe(
      'h.a[i], h.a[smallest] = h.a[smallest], h.a[i]',
    );
    // No caption to match on → the gated rules are skipped rather than guessed.
    expect(focusLineForMove('heap-operations', 'SWAP', heap)).toBeNull();
  });

  it('reports no line for an unmapped move, a missing move, or a port with no match', () => {
    expect(focusLineForMove('binary-search', 'PAUSE', JAVA)).toBeNull();
    expect(focusLineForMove('binary-search', undefined, JAVA)).toBeNull();
    expect(focusLineForMove('binary-search', 'MID', ['// nothing here'])).toBeNull();
  });
});

describe('entryLineFor', () => {
  it('finds the header of the function the first step runs in, in every port', () => {
    expect(line(JAVA, entryLineFor(JAVA, 2))).toBe('int search(int[] nums, int target) {');
    expect(line(GO, entryLineFor(GO, 1))).toBe('func search(nums []int, target int) int {');
    expect(line(PYTHON, entryLineFor(PYTHON, 1))).toBe(
      'def search(nums: list[int], target: int) -> int:',
    );
  });

  it('never takes a control-flow line or a call for a header', () => {
    const java = [
      'class Solution {',
      '    long[] twoSum(long[] nums, long target) {',
      '        for (int left = 0; left < nums.length; left++) {',
      '            if (nums[left] == target) {',
      '                return new long[] {left};',
    ];
    expect(entryLineFor(java, 4)).toBe(1);
  });

  it('falls back to the first header when the first step has no line', () => {
    expect(line(GO, entryLineFor(GO, null))).toBe('func search(nums []int, target int) int {');
    expect(entryLineFor(['x := 1'], null)).toBeNull();
  });
});

describe('auto focus shards', () => {
  it('files every batch-authored id in the shard its hash names', async () => {
    const shards = import.meta.glob<{
      FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, unknown>>;
    }>('./animationCodeFocusAuto/shard*.generated.ts', { eager: true });
    const files = Object.entries(shards);
    expect(files.length).toBe(16);
    for (const [path, module] of files) {
      const index = Number(/shard(\d+)\.generated\.ts$/.exec(path)?.[1]);
      for (const id of Object.keys(module.FOCUS_BY_ANIMATION_AUTO_SHARD)) {
        expect(animationAutoFocusShard(id), id).toBe(index);
      }
    }
  });

  it('loads only the open animation shard before resolving its focus', async () => {
    const { FOCUS_BY_ANIMATION_AUTO } = await import('./animationCodeFocusAuto.generated');
    const id = Object.keys(FOCUS_BY_ANIMATION_AUTO)[0]!;
    const other = Object.keys(FOCUS_BY_ANIMATION_AUTO).find(
      (candidate) => animationAutoFocusShard(candidate) !== animationAutoFocusShard(id),
    )!;
    expect(animationHasCodeFocus(id)).toBe(false);
    const shard = await ensureAnimationAutoFocusFor(id);
    expect(animationHasCodeFocus(id, shard)).toBe(true);
    expect(animationHasCodeFocus(other, shard)).toBe(false);
    expect(
      readAccountQueryData(animationAutoFocusShardQuery(animationAutoFocusShard(other))),
    ).toBeUndefined();
    const everyShard = await ensureAnimationAutoFocus();
    expect(animationHasCodeFocus(other, everyShard)).toBe(true);
  });
});
