import { describe, expect, it } from 'vitest';
import { buildProblemIllustration } from './problemIllustrationModel';

describe('buildProblemIllustration', () => {
  it('builds a grid model from a matrix problem', () => {
    const model = buildProblemIllustration({
      id: 'number-of-islands',
      title: 'Number of Islands',
      tags: ['grid', 'bfs'],
      input: {
        mat: [
          ['1', '1', '0'],
          ['0', '1', '0'],
        ],
        key: 1,
      },
    });

    expect(model.kind).toBe('grid');
    expect(model.grid).toHaveLength(2);
    expect(model.detail).toContain('2 × 3');
    expect(model.target).toBe('1');
  });

  it('shows the real values, target, and window size for sliding window problems', () => {
    const model = buildProblemIllustration({
      id: 'max-sum-window',
      title: 'Maximum Sum Window',
      tags: ['array', 'sliding-window'],
      input: { nums: [2, 1, 5, 1, 3, 2], k: 3, target: 9 },
    });

    expect(model.kind).toBe('sliding-window');
    expect(model.values).toEqual(['2', '1', '5', '1', '3', '2']);
    expect(model.windowSize).toBe(3);
    expect(model.target).toBe('9');
    expect(model.hints).toEqual(['add right value', 'keep 3 cells', 'remove left value']);
  });

  it('preserves the full string before selecting a visual excerpt', () => {
    const model = buildProblemIllustration({
      id: 'prep-strings-longest-palindromic-substring',
      title: 'Longest palindromic substring',
      tags: ['string'],
      input: { s: 'abcdefghijkl' },
    });

    expect(model.kind).toBe('string');
    expect(model.values.join('')).toBe('abcdefghijkl');
    expect(model.detail).toBe('12 characters');
  });

  it('does not route words containing pattern names to unrelated diagrams', () => {
    for (const title of [
      'Longest Substring',
      'Cheapest Word',
      'Paragraph Wrap',
      'Amazing String',
    ]) {
      const model = buildProblemIllustration({
        id: `prep-strings-${title.toLowerCase().replaceAll(' ', '-')}`,
        title,
        tags: ['string'],
        input: { s: 'abcdefghijkl' },
      });
      expect(model.kind, title).toBe('string');
    }

    const bst = buildProblemIllustration({
      id: 'binary-search-tree',
      title: 'Binary Search Tree',
      tags: [],
      input: { root: [2, 1, 3] },
    });
    expect(bst.kind).toBe('tree');
  });

  it('keeps both strings from an anagram example', () => {
    const model = buildProblemIllustration({
      id: 'prep-strings-is-anagram',
      title: 'Is anagram',
      tags: ['string'],
      input: '{"s":"anagram","t":"nagaram"}',
    });

    expect(model.stringVisual).toBe('anagram');
    expect(model.values.join('')).toBe('anagram');
    expect(model.secondaryValues.join('')).toBe('nagaram');
    expect(model.stringPair).toEqual(['anagram', 'nagaram']);
    expect(model.detail).toBe('7 in s · 7 in t');
  });

  it('keeps both strings and bidirectional hints for an isomorphic example', () => {
    const model = buildProblemIllustration({
      id: 'prep-strings-is-isomorphic',
      title: 'Is isomorphic',
      tags: ['string'],
      input: { s: 'egg', t: 'add' },
    });

    expect(model.stringVisual).toBe('isomorphic');
    expect(model.stringPair).toEqual(['egg', 'add']);
    expect(model.secondaryValues.join('')).toBe('add');
    expect(model.hints).toEqual([
      'walk paired positions',
      'check both maps',
      'reject any conflict',
    ]);
  });

  it('preserves every word in a longest-common-prefix example', () => {
    const model = buildProblemIllustration({
      id: 'prep-strings-longest-common-prefix',
      title: 'Longest common prefix',
      tags: ['string'],
      input: '["flower","flow","flight"]',
    });

    expect(model.stringVisual).toBe('common-prefix');
    expect(model.stringWords).toEqual(['flower', 'flow', 'flight']);
    expect(model.detail).toBe('3 words');
    expect(model.hints).toEqual([
      'compare each column',
      'stop at a mismatch',
      'return the shared prefix',
    ]);
  });

  it('keeps the full string for a longest-unique-substring window', () => {
    const model = buildProblemIllustration({
      id: 'prep-strings-longest-substring-with-unique',
      title: 'Longest substring with unique characters',
      tags: ['string', 'sliding-window'],
      input: { s: 'abcabcbb' },
    });

    expect(model.stringVisual).toBe('unique-substring');
    expect(model.stringText).toBe('abcabcbb');
    expect(model.values.join('')).toBe('abcabcbb');
    expect(model.hints).toEqual([
      'extend the right edge',
      'jump past a repeat',
      'keep the longest span',
    ]);
  });

  it('parses the brief-style s and t assignment for minimum window substring', () => {
    const model = buildProblemIllustration({
      id: 'prep-strings-min-window-substring',
      title: 'Min window substring',
      tags: ['string', 'sliding-window'],
      input: 's="ADOBECODEBANC", t="ABC"',
    });

    expect(model.stringVisual).toBe('min-window');
    expect(model.stringPair).toEqual(['ADOBECODEBANC', 'ABC']);
    expect(model.values.join('')).toBe('ADOBECODEBANC');
    expect(model.hints).toEqual([
      'count target letters',
      'expand until covered',
      'shrink to shortest',
    ]);
  });

  it('routes minimum parentheses edits with the full string and matching guidance', () => {
    const remove = buildProblemIllustration({
      id: 'prep-strings-minimum-remove-to-make-valid-parentheses',
      title: 'Minimum Remove to Make Valid Parentheses',
      tags: ['string', 'stack'],
      input: '{"s":"a)b(c)d"}',
    });
    const add = buildProblemIllustration({
      id: 'prep-strings-minimum-add-to-make-parentheses-valid',
      title: 'Minimum Add to Make Parentheses Valid',
      tags: ['string'],
      input: { s: '())' },
    });

    expect(remove.stringVisual).toBe('min-remove-parentheses');
    expect(remove.stringText).toBe('a)b(c)d');
    expect(remove.values.join('')).toBe('a)b(c)d');
    expect(remove.hints).toEqual([
      'track unmatched opens',
      'mark orphan closes',
      'remove marked brackets',
    ]);
    expect(add.stringVisual).toBe('min-add-parentheses');
    expect(add.stringText).toBe('())');
    expect(add.hints).toEqual([
      'track unmatched opens',
      'add before orphan closes',
      'close leftover opens',
    ]);
  });

  it('reads the seeded dynamic-programming tag the way it reads dp', () => {
    const source = { id: 'climbing-stairs', title: 'Climbing stairs', input: '{"n":5}' };
    const seeded = buildProblemIllustration({ ...source, tags: ['dynamic-programming'] });
    const short = buildProblemIllustration({ ...source, tags: ['dp'] });
    expect(seeded.kind).toBe('dynamic-programming');
    expect(seeded.kind).toBe(short.kind);
  });

  it('keeps the full Word Break input and dictionary without routing Word Break II', () => {
    const wordBreak = buildProblemIllustration({
      id: 'prep-strings-word-break',
      title: 'Word break',
      tags: ['string', 'dp'],
      input: '{"s":"rainbow","wordDict":["rain","bow"]}',
    });
    const sentences = buildProblemIllustration({
      id: 'prep-strings-word-break-ii',
      title: 'Word Break II',
      tags: ['string', 'dp'],
      input: { s: 'rainbow', wordDict: ['rain', 'bow'] },
    });

    expect(wordBreak.stringVisual).toBe('word-break');
    expect(wordBreak.stringText).toBe('rainbow');
    expect(wordBreak.stringWords).toEqual(['rain', 'bow']);
    expect(wordBreak.values.join('')).toBe('rainbow');
    expect(wordBreak.hints).toEqual([
      'seed cut 0',
      'try reachable prefixes',
      'match a dictionary word',
    ]);
    expect(sentences.stringVisual).toBeUndefined();
  });

  it('preserves Word Wrap words and width from brief and structured inputs', () => {
    const source = {
      id: 'prep-strings-word-wrap',
      title: 'Word Wrap',
      tags: ['string', 'dp'],
    };
    const brief = buildProblemIllustration({
      ...source,
      input: '["aaa","bb","cc","ddddd"] w=6',
    });
    const structured = buildProblemIllustration({
      ...source,
      input: { words: ['a', 'b', 'c', 'd'], maxWidth: 5 },
    });

    expect(brief.stringVisual).toBe('word-wrap');
    expect(brief.stringWords).toEqual(['aaa', 'bb', 'cc', 'ddddd']);
    expect(brief.wrapWidth).toBe(6);
    expect(brief.detail).toBe('4 words · width 6');
    expect(brief.hints).toEqual([
      'try each line ending',
      'square nonfinal slack',
      'leave the last line free',
    ]);
    expect(structured.stringWords).toEqual(['a', 'b', 'c', 'd']);
    expect(structured.wrapWidth).toBe(5);
  });

  it('preserves the full numeric input and target for Two Sum', () => {
    const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100000, 100001];
    const model = buildProblemIllustration({
      id: 'two-sum-sorted',
      title: 'Two Sum II',
      tags: ['array', 'two-pointers'],
      input: { numbers, target: 200001 },
    });

    expect(model.values).toEqual(numbers.map(String));
    expect(model.target).toBe('200001');
    expect(model.detail).toContain('12 values');
  });

  it('reads the target from both published Two Sum brief formats', () => {
    const unsorted = buildProblemIllustration({
      id: 'prep-arrays-two-sum',
      title: 'Two Sum',
      tags: ['array', 'hash-map'],
      input: '[2,7,11,15] → 9',
    });
    const sorted = buildProblemIllustration({
      id: 'two-sum-sorted',
      title: 'Two Sum II (sorted)',
      tags: ['array', 'two-pointers'],
      input: '[2,7,11,15] · t=9',
    });

    expect(unsorted.values).toEqual(['2', '7', '11', '15']);
    expect(unsorted.target).toBe('9');
    expect(sorted.values).toEqual(['2', '7', '11', '15']);
    expect(sorted.target).toBe('9');
  });

  it('chooses a purpose-built scene for every array pattern in the curriculum', () => {
    const cases = [
      ['two-sum-sorted', ['array', 'two-pointers'], 'two-sum-pointers'],
      ['max-subarray-sum-k', ['array', 'sliding-window'], 'window'],
      ['longest-substring', ['array', 'sliding-window'], 'window'],
      ['bubble-sort', ['array', 'sorting'], 'bubble-sort'],
      ['selection-sort', ['array', 'sorting'], 'selection-sort'],
      ['insertion-sort', ['array', 'sorting'], 'insertion-sort'],
      ['merge-sort', ['array', 'sorting'], 'merge-sort'],
      ['quick-sort', ['array', 'sorting'], 'quick-sort'],
      ['prep-arrays-find-duplicate-and-missing', ['array', 'math'], 'duplicate-missing'],
      ['prep-arrays-find-duplicate-number', ['array'], 'duplicate-cycle'],
      ['prep-arrays-find-intersection-of-two-sorted', ['array'], 'intersection'],
      ['prep-arrays-find-majority-element', ['array'], 'majority-vote'],
      ['prep-arrays-jump-game', ['array', 'greedy'], 'jump-reach'],
      ['prep-arrays-max-product-of-subarray', ['array'], 'max-product'],
      ['prep-arrays-max-profit-selling-stocks', ['array'], 'stock-profit'],
      ['prep-arrays-max-rectangle-in-histogram', ['array', 'stack'], 'histogram'],
      ['prep-arrays-max-sum-of-subarray-size-k', ['array'], 'window'],
      ['prep-arrays-merge-two-sorted-arrays', ['array'], 'merge-arrays'],
      ['prep-arrays-move-all-zeros-to-end', ['array'], 'move-zeros'],
      ['prep-arrays-next-permutation', ['array'], 'next-permutation'],
      ['prep-arrays-remove-duplicates-in-place', ['array'], 'dedupe'],
      ['prep-arrays-reverse-array', ['array'], 'reverse'],
      ['prep-arrays-rotate-array', ['array'], 'rotate'],
      ['prep-arrays-self-exclude-product', ['array'], 'prefix-suffix'],
      ['prep-arrays-task-scheduler', ['array', 'heap', 'math'], 'task-schedule'],
      ['prep-arrays-trap-most-water', ['array'], 'container-water'],
      ['prep-arrays-trap-rain-water', ['array'], 'rain-water'],
      ['prep-arrays-two-sum', ['array', 'hash-map'], 'two-sum-map'],
    ] as const;

    for (const [id, tags, arrayVisual] of cases) {
      const model = buildProblemIllustration({
        id,
        title: id.replaceAll('-', ' '),
        tags,
        input: { nums: [1, 2, 2, 4], target: 4, k: 2 },
      });
      expect(model.arrayVisual, id).toBe(arrayVisual);
    }
  });

  it('keeps named array inputs available to the relevant diagrams', () => {
    const water = buildProblemIllustration({
      id: 'prep-arrays-trap-rain-water',
      title: 'Trap rain water',
      tags: ['array'],
      input: { height: [4, 2, 0, 3, 2, 5] },
    });
    const merge = buildProblemIllustration({
      id: 'prep-arrays-merge-two-sorted-arrays',
      title: 'Merge two sorted arrays',
      tags: ['array'],
      input: { nums1: [1, 3, 5, 0, 0, 0], m: 3, nums2: [2, 4, 6], n: 3 },
    });
    const annotated = buildProblemIllustration({
      id: 'prep-arrays-find-duplicate-and-missing',
      title: 'Find duplicate and missing',
      tags: ['array'],
      input: '[1, 2, 2, 4] → dup 2, missing 3',
    });
    const annotatedMerge = buildProblemIllustration({
      id: 'prep-arrays-merge-two-sorted-arrays',
      title: 'Merge two sorted arrays',
      tags: ['array'],
      input: '[1, 3, 5] + [2, 4, 6] → [1, 2, 3, 4, 5, 6]',
    });

    expect(water.values).toEqual(['4', '2', '0', '3', '2', '5']);
    expect(merge.values).toEqual(['1', '3', '5']);
    expect(merge.secondaryValues).toEqual(['2', '4', '6']);
    expect(annotated.values).toEqual(['1', '2', '2', '4']);
    expect(annotatedMerge.values).toEqual(['1', '3', '5']);
    expect(annotatedMerge.secondaryValues).toEqual(['2', '4', '6']);
  });

  it('reads single-quoted brief arrays instead of drawing their punctuation', () => {
    const tasks = buildProblemIllustration({
      id: 'prep-arrays-task-scheduler',
      title: 'Task Scheduler',
      tags: ['array', 'math'],
      input: "['A','A','A','B','B','B'], n=2",
    });
    // Strict JSON rejected the quotes, so the raw string was split into "[", "'", "A"...
    expect(tasks.values).toEqual(['A', 'A', 'A', 'B', 'B', 'B']);
  });

  it('draws space-separated interval lists, not the placeholder intervals', () => {
    const merged = buildProblemIllustration({
      id: 'prep-intervals-merge-intervals',
      title: 'Merge Intervals',
      tags: ['intervals'],
      input: '[1,3] [2,6] [8,10] [15,18]',
    });
    expect(merged.grid).toEqual([
      ['1', '3'],
      ['2', '6'],
      ['8', '10'],
      ['15', '18'],
    ]);
  });

  it('keeps both merge arrays when the first is padded with _ placeholders', () => {
    const padded = buildProblemIllustration({
      id: 'prep-arrays-merge-two-sorted-arrays',
      title: 'Merge Two Sorted Arrays',
      tags: ['array'],
      input: '[1,2,3,_,_,_] + [2,5,6]',
    });
    // The padded array failed JSON.parse and was dropped, so [2,5,6] was
    // drawn as the first array and the second came out empty.
    expect(padded.values.slice(0, 3)).toEqual(['1', '2', '3']);
    expect(padded.values).toHaveLength(6);
    expect(padded.secondaryValues).toEqual(['2', '5', '6']);
  });

  it('extracts graph edges and keeps a meaningful generic fallback', () => {
    const graph = buildProblemIllustration({
      id: 'course-schedule',
      title: 'Course Schedule',
      tags: ['graph', 'topological-sort'],
      input: {
        prerequisites: [
          [1, 0],
          [2, 1],
        ],
      },
    });
    const fallback = buildProblemIllustration({
      id: 'custom-math',
      title: 'Custom Math',
      tags: [],
      input: { n: 8, limit: 3 },
    });

    expect(graph.kind).toBe('graph');
    expect(graph.edges).toEqual([
      ['1', '0'],
      ['2', '1'],
    ]);
    expect(fallback.kind).toBe('generic');
    expect(graph.hints).toEqual(['take indegree 0', 'remove the node', 'unlock neighbors']);
    expect(fallback.fields).toEqual([
      { label: 'n', value: '8' },
      { label: 'limit', value: '3' },
    ]);
  });
});
