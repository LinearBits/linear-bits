import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PluginMetaEntry } from '@/core/pluginMetaLookup';
import { staticCatalog } from '@/content/staticCatalog';
import { buildProblemDojoDefinition } from './buildProblemDojoDefinition';
import {
  isProblemDojoGameId,
  pluginIdFromProblemDojoGameId,
  problemDojoGameIdForPlugin,
  tryProblemDojoGameIdForPlugin,
} from './problemDojoGameId';
import { PROBLEM_DOJO_LEVEL_KINDS } from './problemDojoTypes';
import {
  getProblemDojoDefinition,
  getProblemDojoDefinitionForPlugin,
  listProblemDojoDefinitions,
  listProblemDojoDescriptors,
} from './problemDojoCatalog';

function uniquePluginIds(): string[] {
  return [
    ...new Set(
      staticCatalog.items.map((item) => item.pluginId?.trim().toLowerCase() ?? '').filter(Boolean),
    ),
  ];
}

const RETIRED_GENERIC_DISTRACTORS = [
  'Ignore the input structure and choose actions at random.',
  'Every intermediate state must already equal the final answer.',
  'Reset all accumulated state before inspecting the next input.',
  'Accept every transition that works for the first sample input.',
  'The solution is correct because it matches one visible example.',
] as const;

describe('problem dojo catalog', () => {
  it('covers every drillable catalog problem exactly once', () => {
    const catalogPluginIds = [
      ...new Set(
        staticCatalog.items
          .filter((item) => item.kind === 'problem' && item.pluginId)
          .map((item) => item.pluginId!.trim().toLowerCase()),
      ),
    ].sort();
    const descriptorPluginIds = listProblemDojoDescriptors()
      .map((descriptor) => descriptor.pluginId)
      .sort();

    expect(descriptorPluginIds).toEqual(catalogPluginIds);
  });

  it('covers every public offline plugin with one stable descriptor and definition', () => {
    const pluginIds = uniquePluginIds();
    const descriptors = listProblemDojoDescriptors();
    const definitions = listProblemDojoDefinitions();

    expect(descriptors).toHaveLength(pluginIds.length);
    expect(definitions).toHaveLength(pluginIds.length);
    expect(new Set(descriptors.map((descriptor) => descriptor.gameId)).size).toBe(pluginIds.length);
    expect(new Set(descriptors.map((descriptor) => descriptor.pluginId)).size).toBe(
      pluginIds.length,
    );

    for (const pluginId of pluginIds) {
      const gameId = `problem:${pluginId}`;
      expect(getProblemDojoDefinition(gameId)?.descriptor.pluginId, pluginId).toBe(pluginId);
      expect(getProblemDojoDefinitionForPlugin(pluginId)?.descriptor.gameId, pluginId).toBe(gameId);
    }
  });

  it('builds the five-stage contract with four unique deterministic options and one answer', () => {
    for (const definition of listProblemDojoDefinitions()) {
      expect(
        definition.levels.map((level) => level.kind),
        definition.descriptor.pluginId,
      ).toEqual(PROBLEM_DOJO_LEVEL_KINDS);
      expect(new Set(definition.levels.map((level) => level.id)).size).toBe(5);
      for (const level of definition.levels) {
        expect(level.options, level.id).toHaveLength(4);
        expect(new Set(level.options.map((option) => option.id)).size, level.id).toBe(4);
        expect(
          new Set(level.options.map((option) => option.label.toLowerCase())).size,
          level.id,
        ).toBe(4);
        expect(
          level.options.filter((option) => option.id === level.answerId),
          level.id,
        ).toHaveLength(1);
      }
      const rebuilt = getProblemDojoDefinition(definition.descriptor.gameId);
      expect(rebuilt?.levels, definition.descriptor.pluginId).toEqual(definition.levels);
    }
  });

  it('materializes problem-specific training copy instead of the retired shared quiz template', () => {
    const definitions = listProblemDojoDefinitions();
    const uniquePrompts = new Map(
      PROBLEM_DOJO_LEVEL_KINDS.map((kind) => [kind, new Set<string>()]),
    );
    const uniqueDistractorSets = new Map(
      PROBLEM_DOJO_LEVEL_KINDS.map((kind) => [kind, new Set<string>()]),
    );

    for (const definition of definitions) {
      for (const level of definition.levels) {
        const answer = level.options.find((option) => option.id === level.answerId)!;
        const distractors = level.options
          .filter((option) => option.id !== level.answerId)
          .map((option) => option.label);
        uniquePrompts.get(level.kind)!.add(level.prompt);
        uniqueDistractorSets.get(level.kind)!.add([...distractors].sort().join('\n'));
        expect(level.prompt, level.id).toContain(definition.descriptor.title);
        for (const retired of RETIRED_GENERIC_DISTRACTORS) {
          expect(distractors, level.id).not.toContain(retired);
        }
        expect(
          distractors.every((choice) => choice.includes(definition.descriptor.title)),
          level.id,
        ).toBe(true);

        if (level.kind === 'invariant') {
          expect(answer.label, level.id).not.toBe(definition.descriptor.summary);
          expect(answer.label, level.id).not.toContain('Preserve this claim:');
        }
        if (level.kind === 'guardrail') {
          expect(answer.label, level.id).not.toContain('visible example');
        }
        if (level.kind === 'proof') {
          expect(answer.label, level.id).toContain(definition.descriptor.timeComplexity);
          expect(answer.label, level.id).toContain(definition.descriptor.spaceComplexity);
          expect(answer.label.toLowerCase(), level.id).toContain('terminates');
        }
      }
    }

    for (const kind of PROBLEM_DOJO_LEVEL_KINDS) {
      expect(uniquePrompts.get(kind)!.size, `${kind} prompt uniqueness`).toBeGreaterThan(
        definitions.length * 0.9,
      );
      expect(
        uniqueDistractorSets.get(kind)!.size,
        `${kind} misconception-set uniqueness`,
      ).toBeGreaterThan(definitions.length * 0.9);
    }
  });

  it('uses only public metadata and stable fallbacks', () => {
    const binarySearch = getProblemDojoDefinitionForPlugin('binary-search')!;
    expect(binarySearch.descriptor.concept).toBeTruthy();

    const sparseMeta: PluginMetaEntry = {
      id: '  Sparse-Fallback  ',
      title: ' ',
      difficulty: 'Easy',
      tags: [],
      summary: '',
      group: 'curated',
    };
    const first = buildProblemDojoDefinition(sparseMeta);
    const second = buildProblemDojoDefinition(sparseMeta);
    expect(first).toEqual(second);
    expect(first.descriptor.gameId).toBe('problem:sparse-fallback');
    expect(first.descriptor.concept).toBe('problem-solving');
    expect(first.descriptor.timeComplexity).toBe('input-dependent time');
    expect(first.descriptor.spaceComplexity).toBe('input-dependent auxiliary space');
    expect(JSON.stringify(first)).not.toMatch(/undefined|null/);
    expect(
      buildProblemDojoDefinition({ ...sparseMeta, title: ' Sparse\n  Fallback ' }).descriptor.title,
    ).toBe('Sparse Fallback');
  });

  it('loads authored 0/1 Knapsack training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-63-0-1-knapsack');
    expect(definition?.descriptor.title).toBe('0/1 Knapsack');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('0/1 Knapsack');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'dp[4][7] is 9',
    );
  });

  it('loads authored Add Binary training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-add-binary');
    expect(definition?.descriptor.title).toBe('Add Binary');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Add Binary');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '"100"',
    );
  });

  it('loads authored Add Spaces training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-streams-io-add-spaces-around-parentheses-in',
    );
    expect(definition?.descriptor.title).toBe('Add Spaces Around Parentheses in a String');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Add Spaces Around Parentheses in a String');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '( a ( b ) c )',
    );
  });

  it('loads authored Add Two Big String Numbers training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-add-two-big-string-numbers');
    expect(definition?.descriptor.title).toBe('Add Two Big String Numbers');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Add Two Big String Numbers');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '"533"',
    );
  });

  it('loads authored Add Two Numbers training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-linked-lists-add-two-numbers');
    expect(definition?.descriptor.title).toBe('Add Two Numbers');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Add Two Numbers');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[7, 0, 8]',
    );
  });

  it('loads authored Alien Dictionary training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-2-alien-dictionary');
    expect(definition?.descriptor.title).toBe('Alien Dictionary');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Alien Dictionary');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'wertf',
    );
  });

  it('loads authored length-k strings training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-28-combination-of-subset-strings');
    expect(definition?.descriptor.title).toBe('All Length-K Strings From a Character Set');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('All Length-K Strings From a Character Set');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'aa, ab, ba, and bb',
    );
  });

  it('loads authored painted-area training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-design-amount-of-new-area-painted-each-day',
    );
    expect(definition?.descriptor.title).toBe('Amount of New Area Painted Each Day');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Amount of New Area Painted Each Day');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[3, 1]',
    );
  });

  it('loads authored Array Manipulation training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-prefix-sum-array-manipulation');
    expect(definition?.descriptor.title).toBe('Array Manipulation');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Array Manipulation');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '10',
    );
  });

  it('loads authored Base 26 Encoding training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-base-26-encoding');
    expect(definition?.descriptor.title).toBe('Base 26 Encoding');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Base 26 Encoding');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '"AB"',
    );
  });

  it('loads authored Basic Calculator training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-stacks-queues-basic-calculator');
    expect(definition?.descriptor.title).toBe('Basic Calculator');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Basic Calculator');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '-4',
    );
  });

  it('loads authored Basic Calculator II training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-basic-calculator-ii');
    expect(definition?.descriptor.title).toBe('Basic Calculator II');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Basic Calculator II');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '7',
    );
  });

  it('loads authored Battleships in a Board training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-matrices-battleships-in-a-board');
    expect(definition?.descriptor.title).toBe('Battleships in a Board');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Battleships in a Board');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '(0, 3)',
    );
  });

  it('loads authored BFS: Shortest Reach training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-0-01-bfs-shortest-reach');
    expect(definition?.descriptor.title).toBe('BFS: Shortest Reach');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('BFS: Shortest Reach');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[6, 6, 12, 18, -1]',
    );
  });

  it('loads authored Binary Search (Recursive) training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('binary-search-recursive');
    expect(definition?.descriptor.title).toBe('Binary Search (Recursive)');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Binary Search (Recursive)');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '5',
    );
  });

  it('loads authored Binary Search Tree Iterator training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-trees-binary-search-tree-iterator');
    expect(definition?.descriptor.title).toBe('Binary Search Tree Iterator');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Binary Search Tree Iterator');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[3, 7, 9, 15, 20]',
    );
  });

  it('loads authored Binary Tree In-Order Iterator training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-streams-io-binary-tree-in-order-iterator',
    );
    expect(definition?.descriptor.title).toBe('Binary Tree In-Order Iterator');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Binary Tree In-Order Iterator');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[4, 2, 5, 1, 6, 3, 7]',
    );
  });

  it('loads authored Binary Tree Maximum Path Sum training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-trees-binary-tree-maximum-path-sum');
    expect(definition?.descriptor.title).toBe('Binary Tree Maximum Path Sum');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Binary Tree Maximum Path Sum');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '42',
    );
  });

  it('loads authored Binary Tree Right Side View training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-trees-binary-tree-right-side-view');
    expect(definition?.descriptor.title).toBe('Binary Tree Right Side View');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Binary Tree Right Side View');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[1, 3, 4]',
    );
  });

  it('loads authored Binary Tree Traversal Iteratively training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-trees-binary-tree-traversal-iteratively',
    );
    expect(definition?.descriptor.title).toBe('Binary Tree Traversal Iteratively');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Binary Tree Traversal Iteratively');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[4, 2, 5, 1, 3]',
    );
  });

  it('loads authored Binary Tree Vertical Order Traversal training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-trees-binary-tree-vertical-order-traversal',
    );
    expect(definition?.descriptor.title).toBe('Binary Tree Vertical Order Traversal');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Binary Tree Vertical Order Traversal');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[3, 15]',
    );
  });

  it('loads authored Binary Tree Zigzag Level Order Traversal training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-trees-binary-tree-zigzag-level-order-traversal',
    );
    expect(definition?.descriptor.title).toBe('Binary Tree Zigzag Level Order Traversal');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Binary Tree Zigzag Level Order Traversal');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[20, 9]',
    );
  });

  it('loads authored Bubble Sort training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('bubble-sort');
    expect(definition?.descriptor.title).toBe('Bubble Sort');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Bubble Sort');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[1, 2, 3, 5, 8, 9]',
    );
  });

  it('loads authored Buildings With an Ocean View training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-stacks-queues-buildings-with-an-ocean-view',
    );
    expect(definition?.descriptor.title).toBe('Buildings With an Ocean View');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Buildings With an Ocean View');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[0, 2, 3]',
    );
  });

  it('loads authored Calculate Infix training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-stacks-queues-calculate-infix');
    expect(definition?.descriptor.title).toBe('Calculate Infix');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Calculate Infix');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '14',
    );
  });

  it('loads authored Calculate Postfix training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-stacks-queues-calculate-postfix');
    expect(definition?.descriptor.title).toBe('Calculate Postfix');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Calculate Postfix');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '9',
    );
  });

  it('loads authored Cartesian Product of Multiple Arrays training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'imp-42-cartesian-product-of-multiple-arrays',
    );
    expect(definition?.descriptor.title).toBe('Cartesian Product of Multiple Arrays');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Cartesian Product of Multiple Arrays');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '(1, 3, 5)',
    );
  });

  it('loads authored original-string encoding training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'imp-57-check-if-an-original-string-exists-given-two-enc',
    );
    expect(definition?.descriptor.title).toBe(
      'Check if an Original String Exists Given Two Encoded Strings',
    );
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain(
      'Check if an Original String Exists Given Two Encoded Strings',
    );
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'ee',
    );
  });

  it('loads authored crossword placement training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-matrices-check-if-word-can-be-placed-in-crossword',
    );
    expect(definition?.descriptor.title).toBe('Check if Word Can Be Placed in Crossword');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Check if Word Can Be Placed in Crossword');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'abc',
    );
  });

  it('loads authored palindrome-stream training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-streams-io-check-palindrome-in-stream',
    );
    expect(definition?.descriptor.title).toBe('Check Palindrome in Stream');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Check Palindrome in Stream');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'abccba',
    );
  });

  it('loads authored cinema-seat training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-cinema-seat-allocation');
    expect(definition?.descriptor.title).toBe('Cinema Seat Allocation');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Cinema Seat Allocation');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'Return 4',
    );
  });

  it('loads authored clean-directories training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-streams-io-clean-directories-recursively',
    );
    expect(definition?.descriptor.title).toBe('Clean Directories Recursively');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Clean Directories Recursively');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'x.txt',
    );
  });

  it('loads authored clone-graph training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-0-02-clone-graph');
    expect(definition?.descriptor.title).toBe('Clone Graph');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Clone Graph');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '5 nodes',
    );
  });

  it('loads authored coin-change training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-59-coin-change');
    expect(definition?.descriptor.title).toBe('Coin Change');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Coin Change');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'dp[6]',
    );
  });

  it('loads authored coin-change-ii training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-60-coin-change-ii');
    expect(definition?.descriptor.title).toBe('Coin Change II');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Coin Change II');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'dp[3][5]',
    );
  });

  it('loads authored combination-sum-ii training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-29-combination-sum-ii');
    expect(definition?.descriptor.title).toBe('Combination Sum II');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Combination Sum II');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[1, 1, 6]',
    );
  });

  it('loads authored combinations training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-27-combinations');
    expect(definition?.descriptor.title).toBe('Combinations');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Combinations');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[3, 4]',
    );
  });

  it('loads authored continuous-subarray-sum training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-prefix-sum-continuous-subarray-sum');
    expect(definition?.descriptor.title).toBe('Continuous Subarray Sum');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Continuous Subarray Sum');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[2, 4]',
    );
  });

  it('loads authored bst-to-sorted-list training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list',
    );
    expect(definition?.descriptor.title).toBe(
      'Convert Binary Search Tree to Sorted Doubly Linked List',
    );
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Convert Binary Search Tree to Sorted Doubly Linked List');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '1.Left = 5',
    );
  });

  it('loads authored tree-to-doubly-list training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-trees-convert-binary-tree-to-doubly',
    );
    expect(definition?.descriptor.title).toBe('Convert Binary Tree to Doubly Linked List');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Convert Binary Tree to Doubly Linked List');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '4 ↔ 3 ↔ 5 ↔ 1 ↔ 2',
    );
  });

  it('loads authored decimal-to-base training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-convert-decimal-to-base-n');
    expect(definition?.descriptor.title).toBe('Convert Decimal to Base N');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Convert Decimal to Base N');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '2D',
    );
  });

  it('loads authored roman-numeral training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-math-convert-integer-to-roman-numeral',
    );
    expect(definition?.descriptor.title).toBe('Convert Integer to Roman Numeral');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Convert Integer to Roman Numeral');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'MCMXCIV',
    );
  });

  it('loads authored sorted-array BST training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-trees-convert-sorted-array-to-bst');
    expect(definition?.descriptor.title).toBe('Convert Sorted Array to BST');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Convert Sorted Array to BST');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'null,-3',
    );
  });

  it('loads authored sorted-list BST training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-trees-convert-sorted-linked-list-to-bst',
    );
    expect(definition?.descriptor.title).toBe('Convert Sorted Linked List to BST');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Convert Sorted Linked List to BST');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[4,2,6,1,3,5,7]',
    );
  });

  it('loads authored atoi training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-convert-string-to-integer');
    expect(definition?.descriptor.title).toBe('Convert String to Integer');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Convert String to Integer');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '-42',
    );
  });

  it('loads authored copy-random-list training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-linked-lists-copy-list-with-random-pointer',
    );
    expect(definition?.descriptor.title).toBe('Copy List With Random Pointer');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Copy List With Random Pointer');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'copy of 2',
    );
  });

  it('loads authored good-nodes training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-trees-count-good-nodes-in-binary-tree',
    );
    expect(definition?.descriptor.title).toBe('Count Good Nodes in Binary Tree');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Count Good Nodes in Binary Tree');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'left leaf 3',
    );
  });

  it('loads authored interval-range training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-intervals-count-intervals-range');
    expect(definition?.descriptor.title).toBe('Count Intervals Range');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Count Intervals Range');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[1,6]',
    );
  });

  it('loads authored set-bits training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-count-set-bits-in-number');
    expect(definition?.descriptor.title).toBe('Count Set Bits in Number');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Count Set Bits in Number');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '1101',
    );
  });

  it('loads authored word-count training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-streams-io-count-words-in-file');
    expect(definition?.descriptor.title).toBe('Count Words in File');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Count Words in File');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'foo',
    );
  });

  it('loads authored add-a-letter training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-strings-count-words-obtained-after-adding-a-letter',
    );
    expect(definition?.descriptor.title).toBe('Count Words Obtained After Adding a Letter');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Count Words Obtained After Adding a Letter');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'acti',
    );
  });

  it('loads authored course-schedule training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-20-course-schedule');
    expect(definition?.descriptor.title).toBe('Course Schedule');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Course Schedule');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[0, 1, 2, 3, 4]',
    );
  });

  it('loads authored critical-connections training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'imp-25-critical-connections-in-a-network',
    );
    expect(definition?.descriptor.title).toBe('Critical Connections in a Network');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Critical Connections in a Network');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '3-4',
    );
  });

  it('loads authored custom-sort training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-strings-custom-sort-string');
    expect(definition?.descriptor.title).toBe('Custom Sort String');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Custom Sort String');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'cbad',
    );
  });

  it('loads authored decode-numbers training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-30-decode-numbers');
    expect(definition?.descriptor.title).toBe('Decode Numbers');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Decode Numbers');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '"l"',
    );
  });

  it('loads authored decode-string training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-stacks-queues-decode-string');
    expect(definition?.descriptor.title).toBe('Decode String');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Decode String');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'accaccacc',
    );
  });

  it('loads authored decode-ways training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-78-decode-ways');
    expect(definition?.descriptor.title).toBe('Decode Ways');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Decode Ways');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '2,26',
    );
  });

  it('loads authored deep-copy-random training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-linked-lists-deep-copy-random-pointers',
    );
    expect(definition?.descriptor.title).toBe('Deep Copy Random Pointers');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Deep Copy Random Pointers');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'clone of 7',
    );
  });

  it('loads authored delete-every-kth training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-linked-lists-delete-every-kth-node-in-dll',
    );
    expect(definition?.descriptor.title).toBe('Delete Every Kth Node in DLL');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Delete Every Kth Node in DLL');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '1, 3, 5',
    );
  });

  it('loads authored delete-node training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-linked-lists-delete-node');
    expect(definition?.descriptor.title).toBe('Delete Node');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Delete Node');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '4, 1, 9',
    );
  });

  it('loads authored in-memory file system training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-design-design-in-memory-file-system',
    );
    expect(definition?.descriptor.title).toBe('Design In-Memory File System');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Design In-Memory File System');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'hello world',
    );
  });

  it('loads authored parking-system training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-design-design-parking-system');
    expect(definition?.descriptor.title).toBe('Design Parking System');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Design Parking System');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'true, true, false, false',
    );
  });

  it('loads authored tic-tac-toe training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-design-design-tic-tac-toe');
    expect(definition?.descriptor.title).toBe('Design Tic-Tac-Toe');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Design Tic-Tac-Toe');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '0, 0, 0, 0, 1',
    );
  });

  it('loads authored detect-cycle training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-23-detect-cycle');
    expect(definition?.descriptor.title).toBe('Detect Cycle');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Detect Cycle');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '2→0',
    );
  });

  it('loads authored detect-loop training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-linked-lists-detect-loop');
    expect(definition?.descriptor.title).toBe('Linked List Cycle II');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Linked List Cycle II');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'value 2',
    );
  });

  it('loads authored detect-squares training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-design-detect-squares');
    expect(definition?.descriptor.title).toBe('Detect Squares');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Detect Squares');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '1 × 1 × 1',
    );
  });

  it('loads authored detonate-bombs training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-16-detonate-the-maximum-bombs');
    expect(definition?.descriptor.title).toBe('Detonate the Maximum Bombs');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Detonate the Maximum Bombs');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'stays intact',
    );
  });

  it('loads authored diagonal-traverse training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-matrices-diagonal-traverse');
    expect(definition?.descriptor.title).toBe('Diagonal Traverse');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Diagonal Traverse');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '2, 4, 7',
    );
  });

  it('loads authored dictionary-and-spell training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-design-dictionary-and-spell');
    expect(definition?.descriptor.title).toBe('Dictionary and Spell');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Dictionary and Spell');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'card',
    );
  });

  it('loads authored add-parentheses training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'imp-39-different-ways-to-add-parentheses',
    );
    expect(definition?.descriptor.title).toBe('Different Ways to Add Parentheses');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Different Ways to Add Parentheses');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '0, 2',
    );
  });

  it('loads authored nearest-stores training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-intervals-distance-of-nearest-stores',
    );
    expect(definition?.descriptor.title).toBe('Distance of Nearest Stores');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Distance of Nearest Stores');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '2, 5',
    );
  });

  it('loads authored distinct-subsequences training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-76-distinct-subsequences');
    expect(definition?.descriptor.title).toBe('Distinct Subsequences');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Distinct Subsequences');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'Return 5',
    );
  });

  it('loads authored sparse-dot training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-design-dot-product-of-two-sparse-vectors',
    );
    expect(definition?.descriptor.title).toBe('Dot Product of Two Sparse Vectors');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Dot Product of Two Sparse Vectors');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '2×4',
    );
  });

  it('loads authored draw-skyline training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-intervals-draw-skyline');
    expect(definition?.descriptor.title).toBe('Draw Skyline');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Draw Skyline');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '(1,3) (2,4) (8,0)',
    );
  });

  it('loads authored equal-sum-arrays training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
    );
    expect(definition?.descriptor.title).toBe('Equal Sum Arrays With Minimum Number of Operations');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Equal Sum Arrays With Minimum Number of Operations');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'Three gains of 5',
    );
  });

  it('loads authored exclusive-time training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-design-exclusive-time-of-functions');
    expect(definition?.descriptor.title).toBe('Exclusive Time of Functions');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Exclusive Time of Functions');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[3, 4]',
    );
  });

  it('loads authored add-operators training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-31-expression-add-operators');
    expect(definition?.descriptor.title).toBe('Expression Add Operators');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Expression Add Operators');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '1*2*3',
    );
  });

  it('loads authored expression-tree training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-design-design-an-expression-tree-with-evaluate-function',
    );
    expect(definition?.descriptor.title).toBe('Design an Expression Tree With Evaluate Function');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Design an Expression Tree With Evaluate Function');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '14',
    );
  });

  it('loads authored factorial training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-factorial-number');
    expect(definition?.descriptor.title).toBe('Factorial Number');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Factorial Number');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '120',
    );
  });

  it('loads authored fibonacci training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-math-fibonacci-number');
    expect(definition?.descriptor.title).toBe('Fibonacci Number');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Fibonacci Number');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '13',
    );
  });

  it('loads authored fill-ones training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-matrices-fill-rows-and-columns-with-1s',
    );
    expect(definition?.descriptor.title).toBe('Fill Rows and Columns With 1s');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Fill Rows and Columns With 1s');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '5 ones',
    );
  });

  it('loads authored bookcase training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-62-filling-bookcase-shelves');
    expect(definition?.descriptor.title).toBe('Filling Bookcase Shelves');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Filling Bookcase Shelves');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'dp[7] is 6',
    );
  });

  it('loads authored recipes training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'imp-15-find-all-possible-recipes-from-given-supplies',
    );
    expect(definition?.descriptor.title).toBe('Find All Possible Recipes From Given Supplies');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find All Possible Recipes From Given Supplies');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'bread, sandwich',
    );
  });

  it('loads authored subset-words training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-strings-find-all-subset-words');
    expect(definition?.descriptor.title).toBe('Find All Subset Words');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find All Subset Words');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '["abc", "aab"]',
    );
  });

  it('loads authored anagram-index training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-strings-find-anagram-substring-indices',
    );
    expect(definition?.descriptor.title).toBe('Find Anagram Substring Indices');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Anagram Substring Indices');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[0, 6]',
    );
  });

  it('loads authored find-replace training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-strings-find-and-replace-in-string');
    expect(definition?.descriptor.title).toBe('Find and Replace in String');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find and Replace in String');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'eeebffff',
    );
  });

  it('loads authored degree training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('imp-22-find-degree-of-vertex');
    expect(definition?.descriptor.title).toBe('Find Degree of Vertex');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Degree of Vertex');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'deg(2) = 4',
    );
  });

  it('loads authored node-distance training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-trees-find-distance-of-two-nodes');
    expect(definition?.descriptor.title).toBe('Find Distance of Two Nodes in a Binary Tree');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Distance of Two Nodes in a Binary Tree');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '1 and 2',
    );
  });

  it('loads authored distinct-palindrome training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-tries-find-distinct-palindromic-sub',
    );
    expect(definition?.descriptor.title).toBe('Find Distinct Palindromic Substrings');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Distinct Palindromic Substrings');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '"a", "aba", and "b"',
    );
  });

  it('loads authored duplicate-missing training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-arrays-find-duplicate-and-missing');
    expect(definition?.descriptor.title).toBe('Find Duplicate and Missing');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Duplicate and Missing');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '2 is the duplicate and 3 is the missing',
    );
  });

  it('loads authored duplicate-number training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-arrays-find-duplicate-number');
    expect(definition?.descriptor.title).toBe('Find the Duplicate Number');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find the Duplicate Number');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'entrance is 2',
    );
  });

  it('loads authored large-files training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-streams-io-find-files-size-larger-than-5m',
    );
    expect(definition?.descriptor.title).toBe('Find Files Size Larger Than 5M');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Files Size Larger Than 5M');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'root/big.bin, root/huge.zip',
    );
  });

  it('loads authored first-last training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'imp-53-find-first-and-last-position-of-element-in-sorte',
    );
    expect(definition?.descriptor.title).toBe(
      'Find First and Last Position of Element in Sorted Array',
    );
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find First and Last Position of Element in Sorted Array');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[3, 4]',
    );
  });

  it('loads authored first-unique training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-strings-find-first-unique-character',
    );
    expect(definition?.descriptor.title).toBe('First Unique Character in a String');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('First Unique Character in a String');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'n appears once',
    );
  });

  it('loads authored list-intersection training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-linked-lists-find-intersection-of-two-lists',
    );
    expect(definition?.descriptor.title).toBe('Find Intersection of Two Lists');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Intersection of Two Lists');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'node 8',
    );
  });

  it('loads authored sorted-intersection training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-arrays-find-intersection-of-two-sorted',
    );
    expect(definition?.descriptor.title).toBe('Find Intersection of Two Sorted Arrays');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Intersection of Two Sorted Arrays');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[2, 5]',
    );
  });

  it('loads authored k-closest training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-hash-maps-find-k-closest-to-center');
    expect(definition?.descriptor.title).toBe('Find K Closest to Center');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find K Closest to Center');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '(0, 1) and (-2, 2)',
    );
  });

  it('loads authored kth-largest training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-hash-maps-find-kth-largest');
    expect(definition?.descriptor.title).toBe('Kth Largest Element in an Array');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Kth Largest Element in an Array');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'value that lands there is 5',
    );
  });

  it('loads authored bst-kth training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-trees-find-kth-largest-in-bst');
    expect(definition?.descriptor.title).toBe('Find Kth Largest in BST');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Kth Largest in BST');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'then 8',
    );
  });

  it('loads authored stream-kth training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-streams-io-find-kth-largest-in-stream',
    );
    expect(definition?.descriptor.title).toBe('Find Kth Largest in Stream');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Kth Largest in Stream');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[4, 4, 5]',
    );
  });

  it('loads authored leaves training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-trees-find-leaves-of-binary-tree');
    expect(definition?.descriptor.title).toBe('Find Leaves of Binary Tree');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Leaves of Binary Tree');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[4, 3]',
    );
  });

  it('loads authored nary-lca training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-trees-nary-tree-lowest-common-ancestor',
    );
    expect(definition?.descriptor.title).toBe('N-ary Tree Lowest Common Ancestor');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('N-ary Tree Lowest Common Ancestor');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'Return 2',
    );
  });

  it('loads authored majority training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin('prep-arrays-find-majority-element');
    expect(definition?.descriptor.title).toBe('Find Majority Element');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Find Majority Element');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      'last 2 replaces it',
    );
  });

  it('loads authored window-max training outside the free catalog', () => {
    const definition = getProblemDojoDefinitionForPlugin(
      'prep-stacks-queues-find-max-in-sliding-window',
    );
    expect(definition?.descriptor.title).toBe('Sliding Window Maximum');
    const recognize = definition?.levels.find((level) => level.kind === 'recognize');
    expect(recognize?.prompt).toContain('Sliding Window Maximum');
    expect(recognize?.options.find((option) => option.id === recognize.answerId)?.label).toContain(
      '[3, 3, 5, 5]',
    );
  });

  it('parses only canonical typed problem game ids', () => {
    expect(problemDojoGameIdForPlugin(' Binary-Search ')).toBe('problem:binary-search');
    expect(tryProblemDojoGameIdForPlugin('')).toBeNull();
    expect(isProblemDojoGameId('problem:binary-search')).toBe(true);
    expect(isProblemDojoGameId('problem:Binary-Search')).toBe(false);
    expect(isProblemDojoGameId('binary-search')).toBe(false);
    expect(pluginIdFromProblemDojoGameId('problem:binary-search')).toBe('binary-search');
    expect(pluginIdFromProblemDojoGameId('problem:')).toBeNull();
    expect(() => problemDojoGameIdForPlugin('  ')).toThrow(TypeError);
  });

  it('keeps production content free of React and store imports', () => {
    const files = [
      './problemDojoGameId.ts',
      './problemDojoTypes.ts',
      './problemDojoTraining.ts',
      './authoredProblemDojos.ts',
      './buildProblemDojoDefinition.ts',
      './loadProblemDojoDefinition.ts',
      './problemDojoCatalog.ts',
    ];
    for (const file of files) {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(source, file).not.toMatch(/from ['"]react['"]/);
      expect(source, file).not.toMatch(/@\/store\//);
    }
  });
});
