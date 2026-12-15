/**
 * The mobile deck reads published solutions from the API and starts on the
 * reference approach. Plugin loading is mocked here — deckModel.test.ts covers
 * the real catalog paths.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, Topic } from '@/content/types';

const contentState = vi.hoisted(() => ({
  problem: null as null | {
    solutions: Array<{
      language: string;
      file: string;
      code: string;
      isPrimary: boolean;
    }>;
  },
}));

const pluginFixture = {
  meta: { id: 'p1', title: 'P1', static: true },
  inputs: [],
  quiz: [
    {
      prompt: 'winnable',
      choices: [{ label: 'yes', correct: true }, { label: 'no' }],
      explain: 'ok',
    },
    // No correct choice: unwinnable — must never be dealt.
    { prompt: 'unwinnable', choices: [{ label: 'a' }, { label: 'b' }], explain: 'broken' },
  ],
  code: {
    lang: 'go',
    file: 'solution.go',
    text: 'func solve() {}',
    approachId: 'primary',
    approachLabel: 'Hash map',
    role: 'primary' as const,
  },
  extraCode: [
    {
      lang: 'python',
      file: 'solution.py',
      text: 'def solve(): pass',
      approachId: 'primary',
      approachLabel: 'Hash map',
      role: 'primary' as const,
    },
    {
      lang: 'java',
      file: 'variants/brute-force.java',
      text: 'class Solution {}',
      approachId: 'brute-force',
      approachLabel: 'Brute force',
      role: 'alternative' as const,
    },
  ],
};

vi.mock('@/core/registry', () => ({ loadPlugin: async () => pluginFixture }));
vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: async () => contentState.problem,
}));
// Runner support default-denies until its shard "arrives" a macrotask later, so
// a filter that runs before awaiting runnerVariantSupportReady sees no variants.
const runnerSupport = vi.hoisted(() => ({ loaded: new Set<string>() }));
vi.mock('@/lib/run/verifiedLanguages', () => ({
  runnerVariantSupportReady: (problemId: string) =>
    new Promise<void>((resolve) =>
      setTimeout(() => {
        runnerSupport.loaded.add(problemId);
        resolve();
      }, 0),
    ),
  filterRunnerVerifiedVariants: (problemId: string, variants: unknown[]) =>
    runnerSupport.loaded.has(problemId) ? variants : [],
}));

import { buildDeck } from './deckModel';

const item = { id: 'p1', pluginId: 'p1', title: 'P1', tags: [] } as unknown as Item;
const topic = { id: 't1', title: 'Topic', courseId: 'alg', items: [item] } as unknown as Topic;

describe('buildDeck solution selection', () => {
  beforeEach(() => {
    runnerSupport.loaded.clear();
    contentState.problem = {
      solutions: [
        {
          language: 'go',
          file: 'solution.go',
          code: 'func solve() {}',
          isPrimary: true,
        },
        {
          language: 'python',
          file: 'solution.py',
          code: 'def solve(): pass',
          isPrimary: true,
        },
        {
          language: 'java',
          file: 'variants/brute-force.java',
          code: 'class Solution {}',
          isPrimary: false,
        },
      ],
    };
  });

  it('starts on the reference approach when the preferred language only has an alternative', async () => {
    const deck = await buildDeck(topic, 'java');
    expect(deck.blocks[0]?.code?.file).toBe('solution.go');
  });

  it('honors reference-approach language ports', async () => {
    const deck = await buildDeck(topic, 'python');
    expect(deck.blocks[0]?.code?.file).toBe('solution.py');
  });

  it('stays on the reference approach when an alternative arrives first', async () => {
    const [go, python, alternative] = contentState.problem!.solutions;
    contentState.problem!.solutions = [alternative!, go!, python!];
    const deck = await buildDeck(topic, 'java');
    expect(deck.blocks[0]?.code?.file).toBe('solution.go');
    expect(deck.blocks[0]?.code?.lang).toBe('go');
  });

  it('deals the published alternative when it is the only solution', async () => {
    contentState.problem = {
      solutions: [
        {
          language: 'java',
          file: 'variants/brute-force.java',
          code: 'class Solution {}',
          isPrimary: false,
        },
      ],
    };
    const deck = await buildDeck(topic, 'java');
    expect(deck.blocks[0]?.code?.file).toBe('variants/brute-force.java');
    expect(deck.blocks[0]?.code?.lang).toBe('java');
  });

  it('never falls back to bundled authored source when the API returns no solutions', async () => {
    contentState.problem = { solutions: [] };

    const deck = await buildDeck(topic, 'go');

    expect(deck.blocks[0]?.code).toBeUndefined();
  });

  it('never deals legacy quiz cards', async () => {
    const deck = await buildDeck(topic);
    expect(deck.blocks[0]?.cards.some((card) => (card as { kind: string }).kind === 'quiz')).toBe(
      false,
    );
    expect(deck.blocks[0]?.quizCount).toBe(0);
  });
});
