import { describe, expect, it } from 'vitest';
import { createFuzzySearchIndex } from './fuzzyIndex';
import type { SearchDocument } from './types';

const DOCS: SearchDocument[] = [
  {
    kind: 'problem',
    id: 'two-sum',
    title: 'Two Sum',
    subtitle: 'Find indices summing to target',
    keywords: ['hash-map', 'arrays'],
    facets: { difficulty: 'Easy', track: 'arrays' },
  },
  {
    kind: 'problem',
    id: 'binary-tree-level-order',
    title: 'Binary Tree Level Order',
    subtitle: 'BFS queue traversal',
    keywords: ['tree', 'breadth-first'],
    facets: { difficulty: 'Medium', track: 'trees' },
  },
  {
    kind: 'article',
    id: 'resume-guide',
    title: 'Résumé Writing Guide',
    subtitle: 'ATS formatting tips',
    keywords: ['career'],
  },
];

describe('createFuzzySearchIndex (MIT: minisearch)', () => {
  it('ranks exact, prefix, and typo-tolerant queries accurately', () => {
    const idx = createFuzzySearchIndex(DOCS);
    expect(idx.size).toBe(3);

    expect(idx.search('two sum')[0]?.id).toBe('two-sum');
    // Typo tolerance ("binry" → "Binary")
    expect(idx.search('binry tre')[0]?.id).toBe('binary-tree-level-order');
    // Prefix search
    expect(idx.search('bread')[0]?.id).toBe('binary-tree-level-order');
    // Accent folding
    expect(idx.search('resume')[0]?.id).toBe('resume-guide');
  });

  it('applies facets and limit cleanly', () => {
    const idx = createFuzzySearchIndex(DOCS);
    expect(idx.search('sum', { facets: { difficulty: 'Medium' } })).toEqual([]);
    expect(
      idx.search('sum', { facets: { difficulty: 'Easy' }, limit: 1 }).map((h) => h.id),
    ).toEqual(['two-sum']);
    expect(idx.search('   ')).toEqual([]);
  });
});
