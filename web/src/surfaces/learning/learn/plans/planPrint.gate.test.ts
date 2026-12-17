/**
 * Printable packs use published API rows and start with the reference method.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content';

const pluginState = vi.hoisted(() => ({
  plugin: null as null | {
    code?: { lang: string; file: string; text: string; role?: 'primary' | 'alternative' };
    extraCode?: { lang: string; file: string; text: string; role?: 'primary' | 'alternative' }[];
    inputs?: unknown[];
    meta?: { timeComplexity?: string; spaceComplexity?: string };
  },
}));
const contentState = vi.hoisted(() => ({
  problem: null as null | {
    solutions: Array<{
      language: string;
      file: string;
      code: string;
      isPrimary: boolean;
    }>;
  },
  solutionsStatus: 200,
}));

vi.mock('@/core/registry', () => ({ loadPlugin: async () => pluginState.plugin }));
vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: async () => contentState.problem,
  pullProblemSolutions: async (problemId: string) =>
    contentState.solutionsStatus === 200
      ? {
          ok: true as const,
          status: 200,
          data: {
            problemId,
            solutions: contentState.problem?.solutions ?? [],
            recorded: true,
          },
        }
      : {
          ok: false as const,
          status: contentState.solutionsStatus,
          error: 'solution views unavailable',
        },
}));
vi.mock('@/content/problemBriefs', () => ({
  briefFor: () => ({
    statements: ['Statement one.', 'Statement two.'],
    points: [],
    cases: [],
    runnerCases: [],
  }),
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

import { preparePlanPrint } from './planPrint';

const item = { id: 'p1', pluginId: 'p1', title: 'P1', tags: [] } as unknown as Item;

const primary = {
  lang: 'go',
  file: 'solution.go',
  text: 'func solve() {}',
  role: 'primary' as const,
};
const alternate = {
  lang: 'go',
  file: 'variants/brute-force.go',
  text: 'func brute() {}',
  role: 'alternative' as const,
};

describe('preparePlanPrint solution selection', () => {
  beforeEach(() => {
    runnerSupport.loaded.clear();
    pluginState.plugin = null;
    contentState.problem = null;
    contentState.solutionsStatus = 200;
  });

  it('prints the authoritative server row instead of bundled plugin source', async () => {
    pluginState.plugin = { code: primary, inputs: [], meta: {} };
    contentState.problem = {
      solutions: [
        {
          language: 'go',
          file: 'solution.go',
          code: 'func untestedReplacement() {}',
          isPrimary: true,
        },
      ],
    };

    const plan = await preparePlanPrint({ title: 'Pack', items: [item] });

    expect(plan.problems[0]?.code?.text).toBe('func untestedReplacement() {}');
  });

  it('prints the reference method when alternatives are also published', async () => {
    pluginState.plugin = { code: primary, extraCode: [alternate], inputs: [], meta: {} };
    contentState.problem = {
      solutions: [
        { language: 'go', file: 'solution.go', code: primary.text, isPrimary: true },
        { language: 'go', file: alternate.file, code: alternate.text, isPrimary: false },
      ],
    };
    const plan = await preparePlanPrint({ title: 'Pack', items: [item] });
    expect(plan.problems[0]?.code?.text).toBe('func solve() {}');
  });

  it('keeps the reference method when the API returns an alternative first', async () => {
    contentState.problem = {
      solutions: [
        { language: 'go', file: alternate.file, code: alternate.text, isPrimary: false },
        { language: 'go', file: primary.file, code: primary.text, isPrimary: false },
      ],
    };
    const plan = await preparePlanPrint({ title: 'Pack', items: [item] });
    expect(plan.problems[0]?.code?.file).toBe('solution.go');
  });

  it('prints the published alternative when no reference method is available', async () => {
    pluginState.plugin = { extraCode: [alternate], inputs: [], meta: {} };
    contentState.problem = {
      solutions: [{ language: 'go', file: alternate.file, code: alternate.text, isPrimary: false }],
    };
    const plan = await preparePlanPrint({ title: 'Pack', items: [item] });
    expect(plan.problems[0]?.code?.text).toBe('func brute() {}');
  });

  it('omits code when the recorded solutions endpoint is unavailable', async () => {
    contentState.solutionsStatus = 503;
    contentState.problem = {
      solutions: [
        { language: 'go', file: 'solution.go', code: 'func solve() {}', isPrimary: true },
      ],
    };
    const plan = await preparePlanPrint({ title: 'Pack', items: [item] });
    expect(plan.problems[0]?.code).toBeUndefined();
  });
});
