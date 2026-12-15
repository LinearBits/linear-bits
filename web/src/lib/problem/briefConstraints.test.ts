import { describe, expect, it } from 'vitest';
import {
  CURATED_CONSTRAINTS,
  inferBriefConstraints,
  resolveBriefConstraints,
} from './briefConstraints';

describe('inferBriefConstraints', () => {
  it('infers array-style bounds by default', () => {
    expect(
      inferBriefConstraints({
        id: 'some-array-scan',
        title: 'Scan an array',
        tags: ['array'],
      }),
    ).toEqual(['1 ≤ n ≤ 10⁵', '−10⁹ ≤ aᵢ ≤ 10⁹']);
  });

  it('marks sorted two-array problems', () => {
    const chips = inferBriefConstraints({
      id: 'merge-sorted',
      title: 'Merge two sorted arrays',
      tags: ['array', 'two-pointers'],
    });
    expect(chips[0]).toMatch(/n, m/);
    expect(chips).toContain('sorted ascending');
  });

  it('infers tree, graph, and grid families', () => {
    expect(
      inferBriefConstraints({
        id: 'max-depth',
        title: 'Maximum Depth of Binary Tree',
        tags: ['tree'],
      }),
    ).toEqual(expect.arrayContaining(['0 ≤ nodes ≤ 10⁴', '−10⁹ ≤ val ≤ 10⁹']));

    expect(
      inferBriefConstraints({
        id: 'course-schedule',
        title: 'Course Schedule',
        tags: ['graph', 'topological-sort'],
      }),
    ).toEqual(expect.arrayContaining(['1 ≤ n ≤ 10⁴', '0 ≤ edges ≤ 10⁵']));

    expect(
      inferBriefConstraints({
        id: 'number-of-islands',
        title: 'Number of Islands',
        tags: ['grid', 'dfs'],
      }),
    ).toEqual(expect.arrayContaining(['1 ≤ R, C ≤ 10³', 'cells ∈ {0, 1}']));
  });

  it('infers string charset and design/math families cleanly', () => {
    expect(
      inferBriefConstraints({
        id: 'prep-strings-ransom-note',
        title: 'Ransom note',
        tags: ['string'],
      }),
    ).toEqual(expect.arrayContaining(['a–z only']));

    expect(
      inferBriefConstraints({
        id: 'min-add-parens',
        title: 'Minimum Add to Make Parentheses Valid',
        tags: ['string'],
      }),
    ).toEqual(expect.arrayContaining(['chars ∈ ()']));

    expect(
      inferBriefConstraints({
        id: 'lru-cache',
        title: 'LRU Cache',
        tags: ['design', 'hash-map'],
      }),
    ).toEqual(expect.arrayContaining(['1 ≤ ops ≤ 10⁵', '−10⁹ ≤ key, val ≤ 10⁹']));

    expect(
      inferBriefConstraints({
        id: 'imp-48-find-smallest-letter-greater-than-target',
        title: 'Find Smallest Letter Greater Than Target',
        tags: ['binary-search'],
      }).join(' '),
    ).not.toMatch(/printable ASCII|letters \/ digits/);
  });

  it('keeps backtracking n small', () => {
    const chips = inferBriefConstraints({
      id: 'permutations',
      title: 'Permutations',
      tags: ['backtracking', 'array'],
    });
    expect(chips[0]).toMatch(/n ≤ 15|n ≤ 20/);
  });
});

describe('resolveBriefConstraints', () => {
  it('prefers override, then curated, then inference', () => {
    expect(
      resolveBriefConstraints(
        { id: 'prep-arrays-find-intersection-of-two-sorted', tags: ['array'] },
        { override: ['custom n ≤ 10', 'custom values ≥ 0'] },
      ),
    ).toEqual(['custom n ≤ 10', 'custom values ≥ 0']);

    expect(
      resolveBriefConstraints({
        id: 'prep-arrays-find-intersection-of-two-sorted',
        tags: ['array'],
      }),
    ).toEqual([...CURATED_CONSTRAINTS['prep-arrays-find-intersection-of-two-sorted']!]);

    expect(
      resolveBriefConstraints({
        id: 'prep-stacks-queues-basic-calculator',
        title: 'Basic Calculator',
      }),
    ).toEqual([...CURATED_CONSTRAINTS['prep-stacks-queues-basic-calculator']!]);

    const inferred = resolveBriefConstraints({
      id: 'unknown-array-problem',
      title: 'Prefix sums',
      tags: ['array', 'prefix-sum'],
    });
    expect(inferred.length).toBeGreaterThanOrEqual(2);
    expect(inferred[0]).toMatch(/n/);
  });

  it('keeps authored bounds as written, without inferred padding', () => {
    expect(
      resolveBriefConstraints(
        { id: 'unknown-array-problem', title: 'Scan nums', tags: ['array'] },
        { override: ['only one authored'] },
      ),
    ).toEqual(['only one authored']);
    const five = ['a ≤ 1', 'b ≤ 2', 'c ≤ 3', 'd ≤ 4', 'e ≤ 5'];
    expect(resolveBriefConstraints({ id: 'unknown-array-problem' }, { override: five })).toEqual(
      five,
    );
  });

  it('pads a sparse generated list up to two chips', () => {
    const chips = resolveBriefConstraints(
      { id: 'unknown-array-problem', title: 'Scan nums', tags: ['array'] },
      { generated: ['only one generated'] },
    );
    expect(chips[0]).toBe('only one generated');
    expect(chips.length).toBeGreaterThanOrEqual(2);
  });
});
