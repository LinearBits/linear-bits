import { describe, expect, it } from 'vitest';
import { authoringCatalog as catalog } from '@/plugins/authoringCatalog.testSupport';
import { PREP_DATA } from '@linear-anim/animations/src/imported/prepManifest';
import { getItemsForCategory } from './browse';
import { gistComplexityCueFor } from './gists';
import { problemApplicationFor } from './problemApplications';
import { getAllCategories, getCategoryById } from './taxonomy';
import { briefFor, statementsFor } from './problemBriefs';
import { GENERATED_PROBLEM_BRIEFS } from './_generated/problemBriefs';
import { UNSORTED_TWO_SUM_MEMORY } from './unsortedTwoSumMemory';
import { formatJsonDisplay } from '@/lib/utils/formatJsonDisplay';
import type { Item } from './types';

const CATEGORY_DESCRIPTIONS = new Set(
  getAllCategories()
    .map((c) => c.description ?? c.summary ?? '')
    .filter((text) => text.length > 0),
);

function catalogProblems() {
  return catalog.items.filter((item) => item.kind === 'problem' && item.pluginId);
}

describe('briefFor — full catalog', () => {
  it('shows the arrival and load arrays behind the busiest-server examples', () => {
    const cases =
      GENERATED_PROBLEM_BRIEFS['prep-design-find-servers-that-handled-most-number-of-requests']
        ?.cases;
    expect(cases?.[0]?.input).toBe('k=3, arrival=[1,2,3,4,5], load=[5,1,4,3,2]');
    expect(cases?.[0]?.output).toBe('[1]');
    expect(cases?.[1]?.input).toBe('k=3, arrival=[1,2,3,4,5,6], load=[4,4,3,1,2,1]');
    expect(cases?.[1]?.output).toBe('[0,2]');
  });

  it('includes the tree when a simulator label only names targets', () => {
    expect(GENERATED_PROBLEM_BRIEFS['prep-trees-path-sum-to-k']?.cases[0]?.input).toBe(
      'tree=[10,5,-3,3,2,null,11], k=8',
    );
    expect(
      GENERATED_PROBLEM_BRIEFS[
        'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another'
      ]?.cases[0]?.input,
    ).toBe('tree=[5,1,2,3,null,6,4], start=3, dest=6');
  });

  it('explains the binary-indexed sample shape used by N-ary tree simulators', () => {
    expect(GENERATED_PROBLEM_BRIEFS['prep-trees-nary-tree-diameter']?.cases[0]?.input).toBe(
      'tree=[1,2,3,4,null,5,null,6] (binary-indexed slots: child indices 2i+1 and 2i+2)',
    );
    expect(
      GENERATED_PROBLEM_BRIEFS['prep-trees-nary-tree-lowest-common-ancestor']?.cases[0]?.input,
    ).toBe(
      'tree=[3,5,1,6,2,0,8,null,null,7,4], a=7, b=4 (binary-indexed slots: child indices 2i+1 and 2i+2)',
    );
  });

  it('shows LCA target values rather than simulator tree indices', () => {
    const first =
      GENERATED_PROBLEM_BRIEFS['prep-trees-lowest-common-ancestor-of-a-binary-tree']?.cases[0];
    expect(first?.input).toBe('tree=[3,5,1,6,2,0,8,null,null,7,4], p=5, q=1');
    expect(first?.output).toBe('LCA = 3');
    expect(first?.note).toContain('p (5) and q (1)');
  });

  it('preserves complete canonical prep recipes regardless of length', () => {
    const approvedOverrides = new Map([
      [
        'prep-math-powx-n',
        'invert for a negative exponent; multiply on set bits; square the base; halve the exponent',
      ],
      [
        'prep-stacks-queues-basic-calculator',
        'scan each whole number with its pending sign; combine unary signs before a number or group; on an opening parenthesis save the outer result and sign; on closing, collapse the inner result; ignore spaces',
      ],
    ]);
    for (const prep of PREP_DATA) {
      expect(GENERATED_PROBLEM_BRIEFS[prep.id]?.recipe, prep.id).toBe(
        approvedOverrides.get(prep.id) ?? prep.memorize,
      );
    }
  });

  it('every catalog problem has two statements and two example cases', () => {
    const items = catalogProblems();
    expect(items.length).toBeGreaterThan(100);

    for (const item of items) {
      const brief = briefFor(item, []);
      expect(brief.statements.length, item.id).toBe(2);
      expect(brief.statements[0]!.trim().length, item.id).toBeGreaterThan(10);
      expect(brief.statements[1]!.trim().length, item.id).toBeGreaterThan(10);
      expect(brief.statements[0], item.id).not.toBe(brief.statements[1]);
      expect(
        brief.pattern?.trim().split(/\s+/).length,
        `${item.id} missing specific pattern`,
      ).toBeGreaterThanOrEqual(2);
      expect(brief.recipe?.trim().length, `${item.id} missing recall recipe`).toBeGreaterThan(8);
      expect(brief.recipe, `${item.id} shows Markdown punctuation`).not.toMatch(/`|\*\*/);
      expect(brief.recipe, `${item.id} has a truncated recall recipe`).not.toMatch(/[:([{]\s*$/);
      expect(
        brief.recipe?.toLowerCase().replace(/[^a-z0-9]+/g, ''),
        `${item.id} recipe only repeats the title`,
      ).not.toBe(item.title.toLowerCase().replace(/[^a-z0-9]+/g, ''));
      expect(brief.pitfall?.trim().length, `${item.id} missing pitfall`).toBeGreaterThan(12);
      expect(brief.points[0]?.kind, item.id).toBe('description');
      expect(brief.points[0]?.text, item.id).toBe(brief.statements[0]);
      const notes = brief.points.find((point) => point.kind === 'notes');
      expect(notes?.text, item.id).toBe(brief.statements[1]);
      expect(brief.constraints?.length, item.id).toBeGreaterThanOrEqual(2);
      expect(
        brief.points.some((point) => point.kind === 'constraints'),
        `${item.id} missing bounds point`,
      ).toBe(true);
      expect(brief.cases.length, item.id).toBeGreaterThanOrEqual(2);
      expect(new Set(brief.cases.map((c) => c.label)).size, item.id).toBe(brief.cases.length);
      expect(
        new Set(
          brief.cases.map((c) =>
            typeof c.input === 'string' ? c.input.trim() : JSON.stringify(c.input),
          ),
        ).size,
        item.id,
      ).toBe(brief.cases.length);

      for (const text of brief.statements) {
        expect(CATEGORY_DESCRIPTIONS.has(text), `${item.id} repeats category blurb`).toBe(false);
        expect(text, `${item.id} shows Markdown punctuation`).not.toMatch(/`|\*\*/);
        expect(text, `${item.id} has malformed terminal punctuation`).not.toMatch(/[:;]\.$/);
        expect(text, `${item.id} contains placeholder copy`).not.toMatch(
          /^(?:read the setup|see .+ pattern|solve [“"])/i,
        );
      }
      for (const point of brief.points) {
        expect(point.text.trim().length, `${item.id}:${point.kind}`).toBeGreaterThan(0);
      }
      for (const c of brief.cases) {
        expect(
          String(c.output ?? '').trim().length,
          `${item.id}:${c.label} missing output`,
        ).toBeGreaterThan(0);
        expect(String(c.output), `${item.id}:${c.label} has a status-only output`).not.toMatch(
          /^(?:done|sorted)$/i,
        );
        expect(
          c.note?.trim().length ?? 0,
          `${item.id}:${c.label} missing an output description`,
        ).toBeGreaterThan(15);
        expect(c.note, `${item.id}:${c.label} shows Markdown punctuation`).not.toMatch(/`|\*\*/);
        expect(brief.statements.includes(c.note!), `${item.id} repeats brief in example`).toBe(
          false,
        );
        expect(
          c.note!.trim(),
          `${item.id}:${c.label} output description only restates the value`,
        ).not.toBe(String(c.output ?? '').trim());
      }
    }
  });

  it('labels plugin-input fallbacks "Example n" and keeps an equation label as the input', () => {
    const item: Item = {
      id: 'fixture-without-authored-cases',
      kind: 'problem',
      title: 'Fixture',
      tags: [],
      status: 'todo',
      prereqs: [],
      courseId: 'test-course',
      topicId: 'test-topic',
      curriculumRole: 'core',
      requiredForCompletion: false,
      skillIds: [],
      learningObjectives: [],
      contentVersion: '1',
    };
    const brief = briefFor(item, [
      { id: 'a', label: 'nums = [1, 2]', value: [1, 2] },
      { id: 'b', label: 'second', value: { x: 1 }, hint: ' note ' },
    ]);
    expect(brief.cases).toEqual([
      { label: 'Example 1', input: 'nums = [1, 2]' },
      { label: 'Example 2', input: formatJsonDisplay({ x: 1 }), note: 'note' },
    ]);
  });

  it('prefers two example cases when the plugin has multiple inputs', () => {
    const withTwoInputs = catalogProblems().filter((item) => {
      const brief = briefFor(item, []);
      return brief.cases.length >= 2;
    });
    expect(withTwoInputs.length).toBeGreaterThan(50);
  });

  it('fills singleton source examples with an authored second walkthrough', () => {
    for (const id of [
      'imp-2-alien-dictionary',
      'prep-design-lru-cache',
      'prep-design-snapshot-array',
    ]) {
      const item = catalog.getItem(id);
      expect(item, id).toBeDefined();
      const brief = briefFor(item!, []);
      expect(brief.cases, id).toHaveLength(2);
      expect(brief.cases[1]?.label, id).not.toBe(brief.cases[0]?.label);
      expect(String(brief.cases[1]?.input).trim(), id).not.toHaveLength(0);
    }
  });
});

describe('statementsFor — spot checks', () => {
  it('max product of subarray uses prep-specific copy', () => {
    const item = catalog.getItem('prep-arrays-max-product-of-subarray');
    expect(item).toBeDefined();
    const [a, b] = statementsFor(item!);
    expect(a).toMatch(/product/i);
    expect(b).toMatch(/max and min|negative/i);
  });

  it('linked-list cycle override keeps Floyd insight', () => {
    const item = catalog.getItem('linked-list-cycle');
    expect(item).toBeDefined();
    const [a, b] = statementsFor(item!);
    expect(a).toMatch(/cycle/i);
    expect(b).toMatch(/fast and slow|pointers/i);
  });

  it('climbing stairs uses DP-specific copy', () => {
    const item = catalog.getItem('climbing-stairs');
    expect(item).toBeDefined();
    const brief = briefFor(item!, []);
    expect(brief.statements[0]).toMatch(/stairs|ways/i);
    expect(brief.statements[1]).toMatch(/dp|previous two/i);
    expect(brief.equation).toBe('dp[i] = dp[i - 1] + dp[i - 2]');
    expect(brief.points.some((point) => point.kind === 'equation')).toBe(true);
    expect(brief.cases.length).toBeGreaterThanOrEqual(1);
  });

  it('reverse array exposes the learning pattern and compact recall recipe', () => {
    const item = catalog.getItem('prep-arrays-reverse-array');
    expect(item).toBeDefined();
    const brief = briefFor(item!, []);
    expect(brief.pattern).toMatch(/two pointers/i);
    expect(brief.recipe).toMatch(/i<j|swap/i);
    expect(brief.equation).toBeUndefined();
    expect(brief.points.map((point) => point.kind).slice(0, 3)).toEqual([
      'description',
      'constraints',
      'notes',
    ]);
    expect(brief.points.some((point) => point.kind === 'recipe')).toBe(true);
    expect(brief.statements[0]!.length).toBeGreaterThan(0);
  });

  it('uses the Memory Hub contract for Unsorted Two Sum without changing Sorted Two Sum', () => {
    const unsorted = catalog.getItem('prep-arrays-two-sum');
    const sorted = catalog.getItem('two-sum-sorted');
    expect(unsorted).toBeDefined();
    expect(sorted).toBeDefined();

    const brief = briefFor(unsorted!, []);
    expect(brief.statements[0]).toBe(UNSORTED_TWO_SUM_MEMORY.recognitionCue);
    expect(brief.statements[1]).toContain(UNSORTED_TWO_SUM_MEMORY.invariant);
    expect(brief.equation).toBe('complement = target - value');
    expect(brief.recipe).toBe(UNSORTED_TWO_SUM_MEMORY.steps.join('; '));
    expect(brief.pitfall).toBe(UNSORTED_TWO_SUM_MEMORY.pitfall);
    expect(GENERATED_PROBLEM_BRIEFS['prep-arrays-two-sum']?.cases[0]).toMatchObject({
      input: '[11,15,2,8,7] → 9',
      output: '[2,4]',
    });
    expect(GENERATED_PROBLEM_BRIEFS['prep-arrays-two-sum']?.cases[1]).toMatchObject({
      input: '[3,2,8,7,4] → 6',
      output: '[1,4]',
    });
    expect(brief.points.map((point) => point.kind)).toEqual([
      'description',
      'constraints',
      'notes',
      'equation',
      'recipe',
      'pitfall',
    ]);

    const sortedBrief = briefFor(sorted!, []);
    expect(GENERATED_PROBLEM_BRIEFS['two-sum-sorted']?.cases[0]).toMatchObject({
      input: '[2,7,11,15] · t=9',
      output: '[1, 2]',
    });
    expect(sortedBrief.statements[0]).not.toBe(UNSORTED_TWO_SUM_MEMORY.recognitionCue);
    expect(sortedBrief.pitfall).not.toBe(UNSORTED_TWO_SUM_MEMORY.pitfall);
  });

  it('number of islands uses graph-specific copy with example output', () => {
    const item = catalog.getItem('number-of-islands');
    expect(item).toBeDefined();
    const brief = briefFor(item!, []);
    expect(brief.statements[0]!.length).toBeGreaterThan(10);
    expect(brief.statements[1]).toMatch(/grid|island|visit|connected|dfs|flood/i);
    expect(brief.cases.some((c) => c.output)).toBe(true);
  });

  it('keeps the level-order tree codec explanation internally consistent', () => {
    const brief = GENERATED_PROBLEM_BRIEFS['prep-trees-serialize-and-deserialize'];

    expect(brief?.statements[1]).toMatch(/level by level.*queued parent/i);
    expect(brief?.recipe).toMatch(/BFS deserialization.*queues/i);
    expect(JSON.stringify(brief)).not.toMatch(/preorder index|recursive index walk/);
  });

  it('binary search brief includes a cautionary watchout point', () => {
    const item = catalog.getItem('binary-search');
    expect(item).toBeDefined();
    const brief = briefFor(item!, []);
    expect(brief.points.some((point) => point.kind === 'pitfall')).toBe(true);
  });

  it('intersection of two sorted arrays exposes curated bound chips', () => {
    const item = catalog.getItem('prep-arrays-find-intersection-of-two-sorted');
    expect(item).toBeDefined();
    const brief = briefFor(item!, []);
    expect(brief.constraints).toEqual([
      '1 ≤ n, m ≤ 10⁴',
      'both arrays sorted ↑',
      '−10⁹ ≤ aᵢ, bⱼ ≤ 10⁹',
    ]);
    expect(brief.points.map((point) => point.kind)).toEqual(
      expect.arrayContaining(['description', 'constraints', 'notes']),
    );
    const bounds = brief.points.find((point) => point.kind === 'constraints');
    expect(bounds?.label).toBe('Bounds');
    expect(bounds?.items).toEqual(brief.constraints);
  });

  it('every catalog problem gets concrete bound chips', () => {
    const weakChip =
      /standard interview|values fit 32|answers fit 32|inputs fit|letters \/ digits \/ symbols|ASCII text/;
    for (const item of catalogProblems()) {
      const brief = briefFor(item, []);
      expect(brief.constraints?.length, item.id).toBeGreaterThanOrEqual(2);
      expect(
        brief.constraints?.every((chip) => chip.trim().length > 0),
        item.id,
      ).toBe(true);
      for (const chip of brief.constraints ?? []) {
        expect(weakChip.test(chip), `${item.id}: weak chip "${chip}"`).toBe(false);
      }
    }
  });

  it('subsets uses backtracking copy with two examples', () => {
    const item = catalog.getItem('subsets');
    expect(item).toBeDefined();
    const brief = briefFor(item!, []);
    expect(brief.statements[0]).toMatch(/subset/i);
    expect(brief.statements[1]).toMatch(/backtrack|branch|include|skip/i);
    expect(brief.cases.length).toBeGreaterThanOrEqual(2);
  });

  it('binary search override includes authored examples', () => {
    const item = catalog.getItem('binary-search');
    expect(item).toBeDefined();
    const brief = briefFor(item!, []);
    expect(brief.statements[0]).toMatch(/sorted|target|index/i);
    expect(brief.cases.length).toBeGreaterThanOrEqual(1);
  });

  it('keeps generated visual verdict labels out of runner fixture data', () => {
    const generatedCases = Object.values(GENERATED_PROBLEM_BRIEFS).flatMap((brief) => brief.cases);
    expect(generatedCases.some((entry) => 'expected' in entry)).toBe(false);

    const palindromeCases = GENERATED_PROBLEM_BRIEFS['prep-strings-is-palindrome']?.cases;
    expect(palindromeCases?.map((entry) => entry.output)).toEqual(['true', 'false']);
    expect(GENERATED_PROBLEM_BRIEFS['prep-strings-is-palindrome']?.runnerCases).toEqual([
      {
        id: 'mixed-case-and-symbols',
        inputId: 'ip1',
        comparator: { kind: 'exact', expected: true },
      },
      {
        id: 'non-palindrome',
        inputId: 'ip2',
        comparator: { kind: 'exact', expected: false },
      },
      {
        id: 'digit-vs-letter',
        inputId: 'ip3',
        comparator: { kind: 'exact', expected: false },
      },
      {
        id: 'no-alphanumerics',
        inputId: 'ip4',
        comparator: { kind: 'exact', expected: true },
      },
    ]);
  });

  it('keeps Valid Palindrome display labels separate from boolean runner fixtures', () => {
    const item = catalog.getItem('valid-palindrome-core');
    expect(item).toBeDefined();

    const brief = briefFor(item!, []);
    expect(brief.cases.map((entry) => entry.output)).toEqual(['palindrome', 'not palindrome']);
    expect(brief.cases.some((entry) => 'expected' in entry)).toBe(false);
    expect(brief.runnerCases.map((runnerCase) => runnerCase.comparator)).toEqual([
      { kind: 'exact', expected: true },
      { kind: 'exact', expected: false },
      { kind: 'exact', expected: false },
      { kind: 'exact', expected: true },
    ]);
  });
});

describe('statementsFor — priority categories', () => {
  const TARGET_CATEGORIES = [
    'arrays',
    'dynamic-programming',
    'graphs',
    'backtracking',
    'binary-search',
  ] as const;

  for (const categoryId of TARGET_CATEGORIES) {
    it(`returns problem-specific statements for every item in ${categoryId}`, () => {
      const category = getCategoryById(categoryId);
      const categoryText = category?.description ?? category?.summary ?? '';
      const items = getItemsForCategory(categoryId, catalog);

      expect(items.length).toBeGreaterThan(0);

      for (const item of items) {
        const [a, b] = statementsFor(item);
        expect(a.trim().length, item.id).toBeGreaterThan(10);
        expect(b.trim().length, item.id).toBeGreaterThan(10);
        expect(a, item.id).not.toBe(b);

        if (categoryText) {
          expect(a, item.id).not.toBe(categoryText);
          expect(b, item.id).not.toBe(categoryText);
        }
      }
    });
  }

  it('resolves curated and tag-fallback problem applications and shape complexity cues', () => {
    expect(problemApplicationFor('two-sum-sorted')).toContain('sorted shelf');
    expect(problemApplicationFor('custom-unknown-id', ['sliding-window'])).toContain(
      'rolling metric',
    );
    expect(problemApplicationFor('custom-unknown-id', ['unknown-tag'])).toBeUndefined();

    const sampleItem = catalog.items[0]!;
    expect(gistComplexityCueFor(sampleItem)).toContain('Target:');
  });
});
