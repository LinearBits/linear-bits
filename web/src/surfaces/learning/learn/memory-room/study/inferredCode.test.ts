/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { cueCodeBlock, cueCodeDisplay, cueTokens, fold, matchCueLines } from './inferredCode';

const LONG_ARMS_INFERS = '`l, r` on one sequence, moving one each step';
const TWO_WALKERS_INFERS = '`slow = slow.next; fast = fast.next.next; if slow is fast: cycle`';

const TWO_SUM_JAVA = [
  'class Solution {',
  '    public int[] twoSum(int[] numbers, int target) {',
  '        int low = 0, high = numbers.length - 1;',
  '        while (low < high) {',
  '            int sum = numbers[low] + numbers[high];',
  '            if (sum == target) return new int[] { low + 1, high + 1 };',
  '            if (sum < target) low++;',
  '            else high--;',
  '        }',
  '        return new int[0];',
  '    }',
  '}',
].join('\n');

const LINKED_LIST_CYCLE_GO = [
  'func hasCycle(head *ListNode) bool {',
  '\tslow, fast := head, head',
  '\tfor fast != nil && fast.Next != nil {',
  '\t\tslow = slow.Next',
  '\t\tfast = fast.Next.Next',
  '\t\tif slow == fast {',
  '\t\t\treturn true',
  '\t\t}',
  '\t}',
  '\treturn false',
  '}',
].join('\n');

describe('cueTokens', () => {
  it('keeps only the backticked identifiers and ignores the prose', () => {
    expect(cueTokens('order by the key, take the best, then `memo[state]` wins')).toEqual(['memo']);
    expect(cueTokens('order by the key, take the best, move on')).toEqual([]);
  });

  it('drops stoplist words and placeholders', () => {
    expect(cueTokens('`if x in seen: continue`')).toEqual(['seen']);
    expect(cueTokens('`for i in range(n): res = max(res, best)`')).toEqual([]);
  });

  it('drops single letters except the pointer names l and r', () => {
    expect(cueTokens('`i`, `j`, `l`, `r`, `k`')).toEqual(['l', 'r']);
    expect(cueTokens(LONG_ARMS_INFERS)).toEqual(['l', 'r']);
  });

  it('keeps a one-letter name when the cue calls it', () => {
    expect(cueTokens('`f(n)` calls `f(n-1)` … down to the base case, then unwinds')).toEqual(['f']);
  });

  it('splits dotted member chains into their parts', () => {
    expect(cueTokens('`curr.next`')).toEqual(['curr', 'next']);
    expect(cueTokens(TWO_WALKERS_INFERS)).toEqual(['slow', 'next', 'fast', 'cycle']);
  });

  it('dedupes repeated identifiers while keeping first-seen order', () => {
    expect(cueTokens('`prev = curr; curr = curr.next; prev.next`')).toEqual([
      'prev',
      'curr',
      'next',
    ]);
  });

  it('returns nothing for empty input', () => {
    expect(cueTokens('')).toEqual([]);
    expect(cueTokens(null)).toEqual([]);
    expect(cueTokens(undefined)).toEqual([]);
  });

  it('reads identifiers from authored Go cues without mistaking ordinary prose for code', () => {
    expect(cueTokens('q = append(q, nb)', 'go')).toEqual(['append']);
    expect(cueTokens('order by the key, take the best, move on')).toEqual([]);
  });
});

describe('fold', () => {
  it('folds snake and camel case to one spelling', () => {
    expect(fold('is_end')).toBe('isend');
    expect(fold('isEnd')).toBe('isend');
    expect(fold('IsEnd')).toBe('isend');
    expect(fold('__slots__')).toBe('slots');
  });
});

describe('matchCueLines', () => {
  it('matches a constructor cue literally when no synonym is defined', () => {
    const tokens = cueTokens('Initialize the calendar in `constructor()`.');
    expect(matchCueLines('constructor() { this.bookings = []; }', tokens)).toEqual({
      lines: [0],
      matched: ['constructor'],
    });
  });

  it('lights a line on a single strong token', () => {
    const source = ['def solve(state):', '    memo[state] = result', '    return result'].join(
      '\n',
    );
    expect(matchCueLines(source, ['memo'])).toEqual({ lines: [1], matched: ['memo'] });
  });

  it('lights a single short function, including the Java and Go call', () => {
    const tokens = cueTokens('`f(n)` calls `f(n-1)` … down to the base case, then unwinds');
    expect(matchCueLines('return f(n - 1) + f(n - 2);', tokens)).toEqual({
      lines: [0],
      matched: ['f'],
    });
    expect(matchCueLines('return f(n-1) + f(n-2)', tokens)).toEqual({
      lines: [0],
      matched: ['f'],
    });
    expect(matchCueLines('f := head', tokens)).toEqual({ lines: [], matched: [] });
    expect(matchCueLines('if (n == 0) return 0;', tokens)).toEqual({ lines: [], matched: [] });
  });

  it('needs two weak tokens on a line before it lights', () => {
    const source = ['lo = 0', 'hi = 1', 'while lo < hi:', '    lo += 1'].join('\n');
    expect(matchCueLines(source, ['lo', 'hi'])).toEqual({ lines: [2], matched: ['lo', 'hi'] });
    expect(matchCueLines(source, ['lo'])).toEqual({ lines: [], matched: [] });
  });

  it('does not match identifiers inside string literals', () => {
    const source = ['label = "memo"', "other = 'memo'", 'tpl = `memo`', 'x = 1'].join('\n');
    expect(matchCueLines(source, ['memo'])).toEqual({ lines: [], matched: [] });
  });

  it('does not match identifiers inside trailing comments', () => {
    const source = ['x = 1 // memo goes here', 'y = 2 # uses memo', 'memo[key] = x // real'].join(
      '\n',
    );
    expect(matchCueLines(source, ['memo'])).toEqual({ lines: [2], matched: ['memo'] });
  });

  it('maps Python idioms to their Java spellings through synonyms', () => {
    expect(matchCueLines('pq.offer(x);', ['heappush'])).toEqual({ lines: [0], matched: ['offer'] });
    expect(matchCueLines('int head = queue.pollFirst();', ['popleft'])).toEqual({
      lines: [0],
      matched: ['pollFirst'],
    });
  });

  it('compares on folded forms so heap_push and heapPush both hit', () => {
    expect(matchCueLines('heap_push(h, v)', ['heapPush'])).toEqual({
      lines: [0],
      matched: ['heap_push'],
    });
  });

  it('matches the two-sum Java solution against the long-arms cue with low/high', () => {
    const tokens = cueTokens(LONG_ARMS_INFERS);
    const match = matchCueLines(TWO_SUM_JAVA, tokens);
    expect(match.lines).toEqual([2, 3, 4, 5]);
    expect(match.matched).toEqual(['low', 'high']);
  });

  it('matches a Go cycle solution against the two-walkers cue, reporting the solution spellings', () => {
    const tokens = cueTokens(TWO_WALKERS_INFERS);
    const match = matchCueLines(LINKED_LIST_CYCLE_GO, tokens);
    expect(match.lines).toEqual([1, 2, 3, 4, 5]);
    expect(match.matched).toEqual(['slow', 'fast', 'Next']);
  });

  it('reports matched spellings in first-seen order, deduped across lines', () => {
    const source = [
      'visited.add(start)',
      'if nb in visited:',
      'seen = visited',
      'return visited',
    ].join('\n');
    expect(matchCueLines(source, ['seen'])).toEqual({
      lines: [0, 1, 2, 3],
      matched: ['visited', 'seen'],
    });
  });

  it('matches a single function cue across Python, Java, and Go spellings', () => {
    const cue = '`a.sort()` first — the rest of the solution leans on the order';
    const tokens = cueTokens(cue);
    expect(tokens).toEqual(['sort']);

    const py = 'class Solution:\n    def solve(nums):\n        nums.sort()\n        return nums';
    const pyMatch = matchCueLines(py, tokens);
    expect(pyMatch.lines).toEqual([2]);
    expect(pyMatch.matched).toEqual(['sort']);

    const java =
      'class Solution {\n    public void solve(int[] nums) {\n        Arrays.sort(nums);\n    }\n}';
    const javaMatch = matchCueLines(java, tokens);
    expect(javaMatch.lines).toEqual([2]);
    expect(javaMatch.matched).toEqual(['Arrays.sort']);

    const goSlice =
      'func solve(nums []int) {\n\tsort.Slice(nums, func(i, j int) bool {\n\t\treturn nums[i] < nums[j]\n\t})\n}';
    const goSliceMatch = matchCueLines(goSlice, tokens);
    expect(goSliceMatch.lines).toEqual([1]);
    expect(goSliceMatch.matched).toEqual(['sort.Slice']);

    const goInts = 'func solve(nums []int) {\n\tsort.Ints(nums)\n}';
    const goIntsMatch = matchCueLines(goInts, tokens);
    expect(goIntsMatch.lines).toEqual([1]);
    expect(goIntsMatch.matched).toEqual(['sort.Ints']);
  });

  it('returns the empty match for empty or missing inputs', () => {
    const empty = { lines: [], matched: [] };
    expect(matchCueLines('', ['memo'])).toEqual(empty);
    expect(matchCueLines(null, ['memo'])).toEqual(empty);
    expect(matchCueLines(undefined, ['memo'])).toEqual(empty);
    expect(matchCueLines(TWO_SUM_JAVA, [])).toEqual(empty);
  });
});

describe('cueCodeBlock', () => {
  it('pulls the code fragments out and keeps the prose without backticks', () => {
    expect(cueCodeBlock('`memo[state]` is stored,   then\n`return memo[state]`')).toEqual({
      fragments: ['memo[state]', 'return memo[state]'],
      prose: 'memo[state] is stored, then return memo[state]',
    });
  });

  it('dedupes repeated fragments', () => {
    expect(cueCodeBlock('`slow = slow.next` and again `slow = slow.next`').fragments).toEqual([
      'slow = slow.next',
    ]);
  });

  it('leaves a fragment-free line as prose', () => {
    expect(cueCodeBlock('one straight run, no landings')).toEqual({
      fragments: [],
      prose: 'one straight run, no landings',
    });
  });

  it('returns empty for missing input', () => {
    expect(cueCodeBlock(null)).toEqual({ fragments: [], prose: '' });
    expect(cueCodeBlock('')).toEqual({ fragments: [], prose: '' });
  });
});

describe('cueCodeDisplay', () => {
  it('keeps language-neutral complexity and trap notes readable with Go selected', () => {
    const go = { lang: 'go', text: 'func solve() int { return 1 }' };
    const noMatch = { lines: [], matched: [] };
    expect(cueCodeDisplay('worst case O(n) · one pass', 'python', go, noMatch)).toEqual({
      label: 'Infers',
      fragments: [],
      prose: 'worst case O(n) · one pass',
    });
    expect(cueCodeDisplay('do not: discard the sorted order', 'python', go, noMatch)?.prose).toBe(
      'do not: discard the sorted order',
    );
  });

  it('shows Go queue and visit lines for the Gigabyte BFS cue', () => {
    const cue =
      '`queue = deque([start])`; `while queue: node = queue.popleft()`; for nb in neighbours(node): `if nb not in seen: seen.add(nb); queue.append(nb)`';
    const go = [
      'q := [][2]int{{row, col}}',
      'vis := map[[2]int]bool{}',
      'for len(q) > 0 {',
      '  cell := q[0]',
      '  q = q[1:]',
      '  if !vis[cell] { vis[cell] = true; q = append(q, cell) }',
      '}',
    ].join('\n');
    const match = matchCueLines(go, cueTokens(cue, 'python'));
    const display = cueCodeDisplay(cue, 'python', { lang: 'go', text: go }, match);

    expect(display?.label).toBe('Go solution lines');
    expect(display?.fragments.some((line) => line.includes('q = append(q, cell)'))).toBe(true);
    expect(display?.fragments.join('\n')).not.toContain('deque');
  });

  it('shows matching Go solution lines for a Python-style room cue', () => {
    const code = TWO_WALKERS_INFERS;
    const match = matchCueLines(LINKED_LIST_CYCLE_GO, cueTokens(code));
    const display = cueCodeDisplay(
      code,
      'python',
      { lang: 'go', text: LINKED_LIST_CYCLE_GO },
      match,
    );

    expect(display?.label).toBe('Go solution lines');
    expect(display?.fragments).toEqual([
      '2: slow, fast := head, head',
      '4: slow = slow.Next',
      '5: fast = fast.Next.Next',
    ]);
    expect(display?.fragments.join(' ')).not.toContain('slow.next');
  });

  it('keeps an authored Go cue when Go is selected', () => {
    const code = 'q = append(q, nb)';
    expect(
      cueCodeDisplay(code, 'go', { lang: 'go', text: code }, { lines: [0], matched: ['append'] }),
    ).toEqual({ label: 'Go code cue', fragments: [code], prose: '' });
  });

  it('does not present Python pseudocode as Go when no counterpart matches', () => {
    expect(
      cueCodeDisplay(
        '`queue.popleft()`',
        'python',
        { lang: 'go', text: 'return 0' },
        {
          lines: [],
          matched: [],
        },
      ),
    ).toEqual({
      label: 'Go solution lines',
      fragments: [],
      prose: 'No direct Go line match for this cue.',
    });
  });
});
