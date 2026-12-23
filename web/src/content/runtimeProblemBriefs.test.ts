import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { Item } from './types';
import type { SampleInput } from '@/core/types';
import {
  briefFor,
  casesFromInputs,
  installPublicBriefLookup,
  isThinReadStatement,
  statementsFor,
} from './runtimeProblemBriefs';
import { publicBriefIn } from './readTierPublicBriefLookup';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { formatJsonDisplay } from '@/lib/utils/formatJsonDisplay';
import { READ_TIER_PUBLIC_BRIEFS } from './_generated/readTierPublicBriefs';
import { PROBLEM_GISTS } from './gists';

function fixtureItem(id: string): Item {
  return {
    id,
    kind: 'problem',
    title: id,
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
}

function fixtureInputs(ids: string[]): SampleInput[] {
  return ids.map((id) => ({ id, label: id, value: null }));
}

const briefRuntime = createTestRuntime();
installPublicBriefLookup((item) => publicBriefIn(READ_TIER_PUBLIC_BRIEFS, item), briefRuntime);

// This module is what `vite.config.ts` aliases `@/content/problemBriefs` to in
// every production build, so anything asserted here is asserted about the
// artifact that actually ships — not the dev-mode authored module.
describe('casesFromInputs', () => {
  const inputs: SampleInput[] = [
    { id: 'a', label: 'nums = [1, 2]', value: [1, 2], hint: ' note ' },
    { id: 'b', label: '  ', value: { x: 1 } },
    { id: 'c', label: 'third', value: 3 },
  ];

  it('caps at two rows, keeps equation labels verbatim, trims notes and lets the caller label rows', () => {
    expect(casesFromInputs(inputs, (label, index) => label || `Example ${index + 1}`)).toEqual([
      { label: 'nums = [1, 2]', input: 'nums = [1, 2]', note: 'note' },
      { label: 'Example 2', input: formatJsonDisplay({ x: 1 }) },
    ]);
    expect(
      casesFromInputs(inputs, (_, index) => `Example ${index + 1}`).map((c) => c.label),
    ).toEqual(['Example 1', 'Example 2']);
  });
});

describe('isThinReadStatement', () => {
  it('rejects pattern chips and Find-the-slug placeholders', () => {
    expect(
      isThinReadStatement("Stack (push res+sign on '(')", "Stack (push res+sign on '(')"),
    ).toBe(true);
    expect(
      isThinReadStatement('Find the basic calculator.', undefined, [
        'prep-stacks-queues-basic-calculator',
        'Basic Calculator',
      ]),
    ).toBe(true);
    expect(isThinReadStatement('Find the pair in sorted order.')).toBe(false);
    expect(
      isThinReadStatement(
        'Evaluate a string arithmetic expression that uses +, −, parentheses, and spaces.',
      ),
    ).toBe(false);
  });
});

describe('statementsFor', () => {
  const summary = 'XOR + math';
  const gist = 'Given an array of n distinct numbers from 0 to n, return the missing one.';

  it('leads with the reviewed gist, never the technique teaser in summary', () => {
    const item = { ...fixtureItem('missing-number'), summary };
    expect(statementsFor(item, { gist, summary })[0]).toBe(gist);
    expect(statementsFor({ ...item, gist }, { summary })[0]).toBe(gist);
  });

  it('falls back to the summary when there is no gist', () => {
    const item = { ...fixtureItem('missing-number'), summary };
    expect(statementsFor(item, {})[0]).toBe(summary);
  });
});

describe('runtimeProblemBriefs — production brief shim', () => {
  it('gives every Free-24 item real runner comparators, not a shape-only stub', () => {
    expect(FREE_PRACTICE_ITEM_IDS.length).toBe(24);
    for (const id of FREE_PRACTICE_ITEM_IDS) {
      const brief = briefFor(fixtureItem(id), fixtureInputs(['placeholder']));
      expect(brief.runnerCases.length, id).toBeGreaterThan(0);
      for (const runnerCase of brief.runnerCases) {
        expect(runnerCase.comparator.kind, `${id}/${runnerCase.id}`).not.toBe('predicate');
      }
      // A real worked example, not the shape-shim's label/input-only case.
      expect(brief.cases.length, id).toBeGreaterThan(0);
      expect(brief.cases[0]?.output, id).not.toBeUndefined();
    }
  });

  it('keeps shape-only runner comparators for a non-free item', () => {
    const brief = briefFor(fixtureItem('not-a-free-item'), fixtureInputs(['a', 'b']));
    expect(brief.runnerCases.length).toBe(2);
    for (const runnerCase of brief.runnerCases) {
      expect(runnerCase.comparator.kind).toBe('predicate');
      expect((runnerCase.comparator as { predicate?: string }).predicate).toBe('any-json');
    }
    // Live plugin inputs stay display-only; expected outputs come from the
    // public slice only when those inputs are withheld.
    expect(brief.cases.every((c) => c.output === undefined)).toBe(true);
  });

  it('restores the authored pattern in the production brief without bundling the recipe', () => {
    const brief = briefFor(fixtureItem('two-sum-sorted'), [], {}, briefRuntime);

    expect(brief.pattern).toBe('Opposing two pointers');
    expect(brief.statements[1]).toMatch(/pointer|sorted/i);
    expect(brief.recipe).toBeUndefined();
  });

  it('restores public I/O and a task statement for Basic Calculator on the read tier', () => {
    const brief = briefFor(
      {
        ...fixtureItem('prep-stacks-queues-basic-calculator'),
        title: 'Basic Calculator',
        pluginId: 'prep-stacks-queues-basic-calculator',
      },
      [],
      { summary: "Stack (push res+sign on '(')", pattern: "Stack (push res+sign on '(')" },
      briefRuntime,
    );
    expect(brief.statements[0]).toBe(PROBLEM_GISTS['prep-stacks-queues-basic-calculator']);
    expect(brief.statements[0]).toMatch(/^Given a string s holding a valid expression\b/);
    expect(brief.statements[1]).not.toBe('Use the examples to verify each state change.');
    expect(brief.statements.join(' ')).not.toMatch(/scan each number with its pending sign/i);
    expect(brief.recipe).toBeUndefined();
    expect(brief.cases).toEqual([
      { label: 'Example 1', input: '{\n  "s": "(1+(4+5+2)-3)"\n}', output: '= 9' },
      { label: 'Example 2', input: '{\n  "s": "1-(2+3)"\n}', output: '= -4' },
    ]);
    expect(brief.cases.every((entry) => !('note' in entry))).toBe(true);
    expect(brief.runnerCases).toEqual([]);
    expect(brief.constraints).toEqual(['1 ≤ |s| ≤ 3·10⁵', 'digits, +, −, spaces, ()']);
    expect(brief.points.some((point) => point.kind === 'constraints')).toBe(true);
  });

  it('ships pattern names without recipes, example notes, or runner comparators', () => {
    expect(Object.keys(READ_TIER_PUBLIC_BRIEFS).length).toBeGreaterThan(300);
    for (const [id, entry] of Object.entries(READ_TIER_PUBLIC_BRIEFS)) {
      expect(Object.keys(entry).sort(), id).toEqual(['cases', 'pattern', 'statements']);
      expect(entry.pattern.trim(), id).not.toBe('');
      expect(
        entry.cases.every((item) => !('note' in item)),
        id,
      ).toBe(true);
    }
  });

  it('never regresses to zero runner cases for a Free-24 item with real inputs', () => {
    // Guards against a future edit accidentally dropping the free-practice
    // lookup and silently falling through to the shape-only path.
    const brief = briefFor(fixtureItem('prep-arrays-two-sum'), []);
    expect(brief.runnerCases.length).toBeGreaterThan(0);
  });
});
