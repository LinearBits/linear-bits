import { describe, expect, it } from 'vitest';
import { GENERATED_PROBLEM_BRIEFS } from '@/content/_generated/problemBriefs';
import { briefFor } from '@/content/problemBriefs';
import { authoringCatalog as catalog } from '@/plugins/authoringCatalog.testSupport';
import {
  boundChipScore,
  buildSectionAwareSeedKeys,
  collectSeedCandidates,
  isFormulaLikeBriefText,
  isImportantBriefTerm,
  markKey,
  seedImportantWordIndexes,
  seedKeysForBriefPoints,
  shouldSeedBoundAsChip,
  tokenizeBriefText,
  TERM_SCORE,
} from './briefGuidedTerms';

describe('briefGuidedTerms', () => {
  it('tokenizes words and keeps punctuation gaps', () => {
    const tokens = tokenizeBriefText('Given n+1 numbers from 1..n, find the duplicated value.');
    const words = tokens.filter((t) => t.kind !== 'gap').map((t) => t.text);
    expect(words).toEqual([
      'Given',
      'n+1',
      'numbers',
      'from',
      '1..n',
      'find',
      'the',
      'duplicated',
      'value',
    ]);
  });

  it('tokenizes multi-word phrases as a single unit', () => {
    const tokens = tokenizeBriefText('Use binary search on the sorted array.');
    const units = tokens.filter((t) => t.kind !== 'gap');
    expect(units.some((t) => t.kind === 'phrase' && t.text === 'binary search')).toBe(true);
    expect(
      tokenizeBriefText('Tally every value into a count map.')
        .filter((t) => t.kind === 'phrase')
        .map((t) => t.text),
    ).toEqual(['count map']);
    expect(
      tokenizeBriefText('Build a frequency table and match its pattern.')
        .filter((t) => t.kind === 'phrase')
        .map((t) => t.text),
    ).toEqual(['frequency table']);
    expect(
      tokenizeBriefText('Store the hash map in a hash table.')
        .filter((t) => t.kind === 'phrase')
        .map((t) => t.text),
    ).toEqual(['hash map', 'hash table']);
    expect(units.map((t) => t.text)).toEqual([
      'Use',
      'binary search',
      'on',
      'the',
      'sorted',
      'array',
    ]);
  });

  it('matches hyphenated phrase variants', () => {
    const tokens = tokenizeBriefText('Walk a level-order BFS on the binary tree.');
    const phrases = tokens.filter((t) => t.kind === 'phrase').map((t) => t.text);
    expect(phrases).toEqual(expect.arrayContaining(['level-order', 'binary tree']));
  });

  it('matches phrases only at a whole leading word, in any case and separator', () => {
    const units = (text: string) =>
      tokenizeBriefText(text)
        .filter((t) => t.kind !== 'gap')
        .map((t) => `${t.kind}:${t.text}`);
    expect(units('IN-PLACE, then Top  K and union—find')).toEqual([
      'phrase:IN-PLACE',
      'word:then',
      'phrase:Top  K',
      'word:and',
      'phrase:union—find',
    ]);
    // A phrase's first word inside a longer word, or with no separator, stays a word.
    expect(units('insert in placement topk')).toEqual([
      'word:insert',
      'word:in',
      'word:placement',
      'word:topk',
    ]);
  });

  it('hands back the same tokens when the same text is tokenized again', () => {
    const text = 'Return the shortest path through the grid.';
    expect(tokenizeBriefText(text)).toBe(tokenizeBriefText(text));
  });

  it('flags constraint vocabulary and ranges', () => {
    expect(isImportantBriefTerm('duplicated')).toBe(true);
    expect(isImportantBriefTerm('missing')).toBe(true);
    expect(isImportantBriefTerm('n+1')).toBe(true);
    expect(isImportantBriefTerm('1..n')).toBe(true);
    expect(isImportantBriefTerm('numbers')).toBe(false);
    expect(isImportantBriefTerm('graph')).toBe(true);
    expect(isImportantBriefTerm('backtrack')).toBe(true);
  });

  it('seeds important word indexes for the duplicate/missing ask', () => {
    const text = 'Given n+1 numbers from 1..n, find the duplicated value and the missing one.';
    const seeded = seedImportantWordIndexes(text);
    const words = tokenizeBriefText(text)
      .filter((t) => t.kind !== 'gap')
      .filter((t) => seeded.includes(t.index))
      .map((t) => t.text);
    expect(words).toEqual(expect.arrayContaining(['n+1', '1..n', 'duplicated', 'missing']));
    expect(markKey(0, 1)).toBe('0:1');
  });

  it('ranks constraints above bare find when capping seeds', () => {
    const text = 'Find the duplicated value and the missing one in the range.';
    const seeded = seedImportantWordIndexes(text, 3);
    const words = tokenizeBriefText(text)
      .filter((t) => t.kind !== 'gap')
      .filter((t) => seeded.includes(t.index))
      .map((t) => t.text.toLowerCase());
    expect(words).toEqual(expect.arrayContaining(['duplicated', 'missing']));
    expect(words).not.toContain('find');
    expect(seeded.length).toBeLessThanOrEqual(3);
  });

  it('scores phrases above single structure terms', () => {
    const candidates = collectSeedCandidates('Clone a deep copy of the graph node.');
    const phrase = candidates.find((c) => c.kind === 'phrase');
    const graph = candidates.find((c) => c.text.toLowerCase() === 'graph');
    expect(phrase?.score).toBe(TERM_SCORE.phrase);
    expect(graph?.score).toBe(TERM_SCORE.structure);
    expect((phrase?.score ?? 0) > (graph?.score ?? 0)).toBe(true);
  });

  it('seeds previously empty-catalog asks with at least two marks', () => {
    const cases: Record<string, string> = {
      'tree-traversals':
        'Pre/in/post-order DFS and level-order BFS on one binary tree, building the visit sequence step by step.',
      trie: 'Insert several words into a prefix tree, then search one — walking and creating child nodes per character.',
      'reverse-linked-list':
        "Walk the list once, flipping each node's next pointer to its predecessor; the old tail becomes the new head.",
      'n-queens':
        'Place one queen per row; try columns left to right, recurse when a spot is safe, and backtrack when a row runs out.',
      'imp-0-02-clone-graph': 'Make a deep copy of the graph — every node and edge.',
    };
    for (const [id, ask] of Object.entries(cases)) {
      const seeded = seedImportantWordIndexes(ask);
      expect(seeded.length, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('scores bound chips as whole units', () => {
    expect(boundChipScore('1 <= n <= 10^5')).toBe(TERM_SCORE.pattern);
    expect(boundChipScore('1 ≤ n ≤ 10⁴')).toBe(TERM_SCORE.pattern);
    expect(boundChipScore('2 ≤ n ≤ 3·10⁴')).toBe(TERM_SCORE.pattern);
    expect(boundChipScore('−10⁹ ≤ aᵢ ≤ 10⁹')).toBe(TERM_SCORE.pattern);
    expect(boundChipScore('sorted')).toBe(TERM_SCORE.constraint);
    expect(shouldSeedBoundAsChip('1 <= n <= 10^5')).toBe(true);
    expect(shouldSeedBoundAsChip('1 ≤ n ≤ 10⁴')).toBe(true);
    expect(shouldSeedBoundAsChip('hello world forever')).toBe(false);
  });

  it('treats assignment equations as formula, not hyphenated English', () => {
    expect(isFormulaLikeBriefText('dp[i] = dp[i - 1] + dp[i - 2]')).toBe(true);
    expect(isFormulaLikeBriefText('rightBit = x & -x')).toBe(true);
    expect(isFormulaLikeBriefText('26-letter count string is the bucket key.')).toBe(false);
    expect(isFormulaLikeBriefText('Scan with an open-parenthesis balance.')).toBe(false);
    expect(isFormulaLikeBriefText('Keep pop/push order synchronized.')).toBe(false);
    expect(isFormulaLikeBriefText('Squash each equal run into char+count.')).toBe(false);
  });

  it('tokenizes exponent bounds like 10^5', () => {
    const tokens = tokenizeBriefText('Keep n under 10^5 for the scan.');
    const words = tokens.filter((t) => t.kind !== 'gap').map((t) => t.text);
    expect(words).toEqual(expect.arrayContaining(['10^5']));
  });

  it('builds section-aware seeds with constraint chip slots', () => {
    const keys = buildSectionAwareSeedKeys([
      {
        pointIndex: 0,
        kind: 'description',
        text: 'Find the duplicated value in a sorted array using binary search.',
      },
      {
        pointIndex: 1,
        kind: 'constraints',
        text: '',
        chips: ['1 <= n <= 10^5', 'sorted', '-10^9 <= nums[i] <= 10^9'],
      },
      {
        pointIndex: 2,
        kind: 'notes',
        text: 'Watch the window edges carefully.',
      },
    ]);
    expect(keys.some((k) => k.startsWith('0:'))).toBe(true);
    // Pattern-score chips (`1 <= n…`, `…10^9`) outrank adjective `sorted`.
    expect(keys).toEqual(expect.arrayContaining(['1:0', '1:2']));
    expect(keys.length).toBeLessThanOrEqual(10);
    expect(keys.filter((k) => k.startsWith('1:')).length).toBeLessThanOrEqual(2);
    expect(keys.some((k) => k.startsWith('2:'))).toBe(true);
  });

  it('covers generated ask+insight copy with at least one seedable term', () => {
    const ids = Object.keys(GENERATED_PROBLEM_BRIEFS);
    let withOne = 0;
    for (const id of ids) {
      const brief = GENERATED_PROBLEM_BRIEFS[id]!;
      const text = `${brief.statements[0]} ${brief.statements[1]}`;
      if (seedImportantWordIndexes(text).length >= 1) withOne += 1;
    }
    expect(withOne / ids.length).toBeGreaterThanOrEqual(0.95);
  });

  it('seeds at least two Guide marks on every catalog problem brief', () => {
    const items = catalog.items.filter((item) => item.kind === 'problem' && item.pluginId);
    expect(items.length).toBeGreaterThan(100);
    const empty: string[] = [];
    const single: string[] = [];
    for (const item of items) {
      const keys = seedKeysForBriefPoints(briefFor(item, []).points);
      if (keys.length === 0) empty.push(item.id);
      else if (keys.length === 1) single.push(item.id);
    }
    expect(empty, `no seeds: ${empty.join(', ')}`).toEqual([]);
    expect(single, `only one seed: ${single.join(', ')}`).toEqual([]);
  });
});
