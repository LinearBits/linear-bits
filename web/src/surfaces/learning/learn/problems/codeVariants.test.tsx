/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { PracticeAccessContext } from '@/surfaces/learning/learn/premium/practiceAccess';

const billing = vi.hoisted(() => ({
  mounted: false,
  meError: false,
  effectivePlanId: '',
  subscriptionStatus: '',
  isAdmin: false,
  includeMe: false,
  me: null as null | { plan_id?: string },
}));
const auth = vi.hoisted(() => ({
  loading: false,
  userId: '',
  isAnonymous: true,
  profile: null as null | {
    plan_id?: string;
    subscription_status?: string;
    current_period_end?: string | null;
  },
}));
const contentState = vi.hoisted(() => ({
  unreachable: false,
  pulls: 0,
  solutionPulls: 0,
  problem: null as null | {
    locked?: boolean;
    proSolutionLanguages?: string[];
    solutions: Array<{
      language: string;
      file: string;
      code: string;
      isPrimary?: boolean;
      sortOrder?: number;
    }>;
    solutionMeta?: Array<{
      language: string;
      file: string;
      starterCode?: string;
      isPrimary?: boolean;
      sortOrder?: number;
    }>;
  },
  solutionsView: null as null | {
    problemId: string;
    solutions: Array<{
      language: string;
      file: string;
      code: string;
      isPrimary?: boolean;
      sortOrder?: number;
    }>;
    recorded: boolean;
  },
}));
const storage = vi.hoisted(() => new Map<string, string>());
const runnerSupport = vi.hoisted(() => ({
  settled: true,
  ready: Promise.resolve() as Promise<void>,
  allowedLangs: null as null | string[],
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.mounted
      ? {
          meError: billing.meError,
          effectivePlanId: billing.effectivePlanId,
          subscriptionStatus: billing.subscriptionStatus,
          isAdmin: billing.isAdmin,
          ...(billing.includeMe ? { me: billing.me } : {}),
        }
      : undefined,
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => auth,
  useAuth: () => auth,
}));
vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: async () => contentState.problem,
  pullContentProblemResult: async () => {
    contentState.pulls += 1;
    return contentState.unreachable
      ? { ok: false, status: 0, error: 'Network error' }
      : { ok: true, status: 200, data: contentState.problem };
  },
  pullProblemSolutions: async () => {
    contentState.solutionPulls += 1;
    return contentState.solutionsView
      ? { ok: true, status: 200, data: contentState.solutionsView }
      : { ok: false, status: 404, error: 'not found' };
  },
  invalidateContentProblem: () => {},
  clearContentProblemCache: () => {},
  pullContentCheckpointResult: async () => ({ ok: true, status: 200, data: null }),
  pullContentItemResult: async () => ({ ok: true, status: 200, data: null }),
  pullContentProblemBrief: async () => contentState.problem,
}));

vi.mock('@/store/persistence/storage', () => ({
  readStorageText: (key: string) => storage.get(key) ?? null,
  writeStorageText: (key: string, value: string) => void storage.set(key, value),
  removeStorageValue: (key: string) => void storage.delete(key),
}));

vi.mock('@/store/user-prefs', () => ({
  useProgrammingLanguage: () => ['go', vi.fn()] as const,
}));

vi.mock('@/lib/run/verifiedLanguages', () => ({
  filterRunnerVerifiedVariants: (_problemId: string, variants: Array<{ lang?: string }>) => {
    if (!runnerSupport.settled) return [];
    if (runnerSupport.allowedLangs) {
      return variants.filter((variant) => runnerSupport.allowedLangs!.includes(variant.lang ?? ''));
    }
    return variants;
  },
  runnerVariantSupportReady: () => runnerSupport.ready,
}));

import { clearContentBodyCaches } from '@/platform/api/contentBodyCache';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { codeVariants } from '@/domain/learn/codeVariants';
import {
  codeVariantApproachLabel,
  codeVariantDisplayLabel,
  codeVariantIdentity,
  codeVariantMethodLabel,
  HeaderLangTabs,
  LangTabs,
  preferredVariantIndex,
  solutionCodeVariants,
  useCodeVariantSelection,
  useProblemCodeVariants,
} from './codeVariants';

describe('codeVariants', () => {
  it('gives each approach a stable identity and an unambiguous display label', () => {
    const variant = { lang: 'go', file: 'two-sum-hash-map.go', text: 'func twoSum() {}' };

    expect(codeVariantIdentity(variant)).toBe('go:two-sum-hash-map.go');
    expect(codeVariantMethodLabel(variant)).toBe('Two Sum Hash Map');
    expect(codeVariantDisplayLabel(variant)).toBe('Go · Two Sum Hash Map');
  });

  it('title-cases nested variant filenames for method labels', () => {
    expect(
      codeVariantMethodLabel({
        lang: 'go',
        file: 'variants/per-index-complement-search.go',
      }),
    ).toBe('Per Index Complement Search');
  });

  it('uses explicit approach metadata instead of a transport filename', () => {
    const variant = {
      lang: 'go',
      file: 'solution.go',
      approachId: 'hash-map',
      approachLabel: 'Hash map',
      text: 'func twoSum() {}',
    };

    expect(codeVariantIdentity(variant)).toBe('go:hash-map');
    expect(codeVariantDisplayLabel(variant)).toBe('Go · Hash map');
  });

  it('uses the same reference and alternate names in every solution control', () => {
    const reference = { lang: 'go', file: 'solution.go' };
    const alternate = { lang: 'go', file: 'variants/main.go' };

    expect(codeVariantApproachLabel(reference)).toBe('Reference');
    expect(codeVariantDisplayLabel(reference)).toBe('Go · Reference');
    expect(codeVariantApproachLabel(alternate, 1)).toBe('Method 2');
    expect(codeVariantDisplayLabel(alternate, 1)).toBe('Go · Method 2');
  });

  it('names the approach when switching languages would switch algorithms', () => {
    const variants = [
      { lang: 'go', file: 'solution.go', approachLabel: 'Hash map', role: 'primary' as const },
      {
        lang: 'python',
        file: 'variants/brute-force.py',
        approachLabel: 'Brute force',
      },
    ];
    const { unmount } = render(<LangTabs variants={variants} active={0} onPick={() => {}} />);
    expect(
      screen.getByRole('combobox', { name: 'Solution language · Go · Hash map' }),
    ).toBeTruthy();
    const optionLabels = screen.getAllByRole('option').map((option) => option.textContent ?? '');
    expect(optionLabels.some((label) => label.includes('Go · Hash map'))).toBe(true);
    expect(optionLabels.some((label) => label.includes('Python · Brute force'))).toBe(true);

    unmount();
    render(<HeaderLangTabs variants={variants} active={1} onPick={() => {}} />);
    expect(
      screen.getByRole('combobox', { name: 'Solution language · Python · Brute force' }),
    ).toBeTruthy();
  });

  it('keeps solution languages and removes Go test-only files from the Run selector', () => {
    expect(
      codeVariants({
        code: { lang: 'go', text: 'func solve() {}', file: 'solution.go' },
        extraCode: [
          {
            lang: 'go',
            text: 'import "testing"\nfunc TestSolve(t *testing.T) {}',
            file: 'solution_test.go',
          },
          { lang: 'python', text: 'def solve(): pass', file: 'solution.py' },
        ],
      }),
    ).toEqual([
      { lang: 'go', text: 'func solve() {}', file: 'solution.go' },
      { lang: 'python', text: 'def solve(): pass', file: 'solution.py' },
    ]);
  });

  it('maps backend solutions in primary and sort order', () => {
    expect(
      solutionCodeVariants([
        { language: 'java', file: 'Solution.java', code: 'class Solution {}', sortOrder: 2 },
        {
          language: 'python',
          file: 'solution.py',
          code: 'def solve(): pass',
          isPrimary: true,
          sortOrder: 1,
        },
      ]),
    ).toEqual([
      { lang: 'python', file: 'solution.py', text: 'def solve(): pass', role: 'primary' },
      { lang: 'java', file: 'Solution.java', text: 'class Solution {}' },
    ]);
  });

  it('resolves the global preference by language instead of per-page index', () => {
    const variants = [{ lang: 'go' }, { lang: 'java' }, { lang: 'python' }];

    expect(preferredVariantIndex(variants, 'go')).toBe(0);
    expect(preferredVariantIndex(variants, 'java')).toBe(1);
    expect(preferredVariantIndex(variants, 'python')).toBe(2);
    // Missing preferred lang → first supported preference language (Go).
    expect(preferredVariantIndex([{ lang: 'go' }, { lang: 'python' }], 'java')).toBe(0);
  });

  it('opens the reference approach before an earlier alternate in the preferred language', () => {
    const variants = [
      { lang: 'go', file: 'solution.go', role: 'primary' as const },
      { lang: 'python', file: 'variants/brute-force.py', role: 'alternative' as const },
      { lang: 'python', file: 'solution.py' },
    ];

    expect(preferredVariantIndex(variants, 'python')).toBe(2);
    expect(preferredVariantIndex(variants, 'java')).toBe(0);
    expect(preferredVariantIndex(variants.slice(1, 2), 'python')).toBe(0);
  });
});

describe('useProblemCodeVariants extra-solutions gate', () => {
  const source = {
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
        lang: 'go',
        file: 'variants/brute-force.go',
        text: 'func brute() {}',
        approachId: 'brute-force',
        approachLabel: 'Brute force',
        role: 'alternative' as const,
      },
    ],
  };

  beforeEach(() => {
    billing.mounted = false;
    billing.meError = false;
    billing.effectivePlanId = '';
    billing.subscriptionStatus = '';
    billing.isAdmin = false;
    billing.includeMe = false;
    billing.me = null;
    auth.userId = '';
    auth.isAnonymous = true;
    auth.profile = null;
    contentState.unreachable = false;
    contentState.solutionPulls = 0;
    contentState.solutionsView = null;
    contentState.problem = {
      solutions: [
        {
          language: 'go',
          file: 'solution.go',
          code: 'live go',
          isPrimary: true,
          sortOrder: 1,
        },
        {
          language: 'go',
          file: 'variants/brute-force.go',
          code: 'live brute force',
          isPrimary: false,
          sortOrder: 2,
        },
      ],
      proSolutionLanguages: ['java', 'python'],
    };
    storage.clear();
    runnerSupport.settled = true;
    runnerSupport.ready = Promise.resolve();
    runnerSupport.allowedLangs = null;
    auth.loading = false;
  });

  it('does not read the solution body while auth is still resolving', async () => {
    auth.loading = true;
    const pulls = contentState.pulls;
    const view = renderHook(() => useProblemCodeVariants('two-sum', source));
    await act(async () => {
      await Promise.resolve();
    });
    expect(contentState.pulls).toBe(pulls);

    auth.loading = false;
    view.rerender();
    await waitFor(() => expect(contentState.pulls).toBe(pulls + 1));
  });

  it('does not refetch the solution body when billing has not loaded and the profile already holds the plan', async () => {
    billing.mounted = true;
    billing.includeMe = true;
    billing.me = null;
    billing.effectivePlanId = 'free';
    billing.subscriptionStatus = 'none';
    auth.userId = 'learner-1';
    auth.isAnonymous = false;
    auth.profile = { plan_id: 'pro', subscription_status: 'active' };
    const { result, rerender } = renderHook(() => useProblemCodeVariants('two-sum', source));
    await waitFor(() => expect(result.current.resolved).toBe(true));
    const pulls = contentState.pulls;

    billing.me = { plan_id: 'pro' };
    billing.effectivePlanId = 'pro';
    billing.subscriptionStatus = 'active';
    rerender();

    expect(result.current.resolved).toBe(true);
    expect(contentState.pulls).toBe(pulls);
  });

  it('does not refetch the solution body when billing could not be read and the profile still holds the plan', async () => {
    billing.mounted = true;
    billing.effectivePlanId = 'pro';
    billing.subscriptionStatus = 'active';
    auth.userId = 'learner-1';
    auth.isAnonymous = false;
    auth.profile = { plan_id: 'pro', subscription_status: 'active' };
    const { result, rerender } = renderHook(() => useProblemCodeVariants('two-sum', source));
    await waitFor(() => expect(result.current.resolved).toBe(true));
    const pulls = contentState.pulls;

    billing.meError = true;
    billing.effectivePlanId = 'free';
    billing.subscriptionStatus = 'none';
    rerender();

    expect(result.current.resolved).toBe(true);
    expect(contentState.pulls).toBe(pulls);
  });

  it('refetches the solution body when cached bodies are dropped', async () => {
    contentState.problem = { solutions: [] };
    const { result } = renderHook(() => useProblemCodeVariants('two-sum', source));
    await waitFor(() => expect(result.current.resolved).toBe(true));
    expect(result.current.variants).toEqual([]);
    const pulls = contentState.pulls;

    contentState.problem = {
      solutions: [
        {
          language: 'go',
          file: 'solution.go',
          code: 'unlocked',
          isPrimary: true,
          sortOrder: 1,
        },
      ],
    };
    act(() => {
      clearContentBodyCaches();
    });

    await waitFor(() =>
      expect(result.current.variants.map((variant) => variant.text)).toEqual(['unlocked']),
    );
    expect(contentState.pulls).toBeGreaterThan(pulls);
  });

  it('recomputes a cold-load empty list when runner support finishes loading', async () => {
    let release = () => {};
    runnerSupport.settled = false;
    runnerSupport.ready = new Promise<void>((resolve) => {
      release = () => {
        runnerSupport.settled = true;
        resolve();
      };
    });
    const { result } = renderHook(() => useProblemCodeVariants('two-sum', source));

    expect(result.current.variants).toEqual([]);
    expect(result.current.resolved).toBe(false);
    release();
    await waitFor(() => expect(result.current.variants).toHaveLength(2));
    expect(result.current.resolved).toBe(true);
  });

  it('falls back to live API solutions once runner support settles if the viewer’s only unlocked language is not in the runner shard', async () => {
    runnerSupport.allowedLangs = ['go', 'python'];
    contentState.problem = {
      solutions: [
        {
          language: 'java',
          file: 'Solution.java',
          code: 'class Solution { boolean isPalindrome(String s) { return true; } }',
          isPrimary: true,
          sortOrder: 2,
        },
      ],
      proSolutionLanguages: ['go', 'python'],
    };

    const { result } = renderHook(() => useProblemCodeVariants('valid-palindrome-core', source));

    await waitFor(() => expect(result.current.resolved).toBe(true));
    expect(result.current.variants.map((variant) => variant.file)).toEqual(['Solution.java']);
    expect(result.current.proSolutionLanguages).toEqual(['go', 'python']);
  });

  it('serves only Go source and paid language names to a guest', async () => {
    const { result } = renderHook(() => useProblemCodeVariants('two-sum', source));
    await waitFor(() =>
      expect(result.current.variants.map((variant) => variant.file)).toEqual([
        'solution.go',
        'variants/brute-force.go',
      ]),
    );
    expect(result.current.proSolutionLanguages).toEqual(['java', 'python']);
  });

  it('uses published API rows, including alternatives, without bundled source', async () => {
    contentState.problem = {
      solutions: [
        { language: 'go', file: 'solution.go', code: 'live go', isPrimary: true, sortOrder: 1 },
        {
          language: 'go',
          file: 'variants/two-pass.go',
          code: 'live two pass',
          isPrimary: false,
          sortOrder: 2,
        },
      ],
    };
    const { result } = renderHook(() => useProblemCodeVariants('two-sum', source));

    await waitFor(() => expect(result.current.problem).not.toBeNull());
    expect(result.current.variants.map((variant) => variant.text)).toEqual([
      'live go',
      'live two pass',
    ]);
    expect(result.current.variants.some((variant) => variant.text.includes('func solve'))).toBe(
      false,
    );
  });

  it('withholds every server solution when the surrounding item is read-tier locked', async () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        {children}
      </PracticeAccessContext.Provider>
    );
    const { result } = renderHook(() => useProblemCodeVariants('two-sum', source), { wrapper });

    await waitFor(() => expect(result.current.problem).not.toBeNull());
    expect(result.current.variants).toEqual([]);
  });

  it('keeps published methods available while billing is unreadable', async () => {
    billing.mounted = true;
    billing.meError = true;
    const { result } = renderHook(() => useProblemCodeVariants('two-sum', source));
    await waitFor(() => expect(result.current.variants).toHaveLength(2));
  });

  it('returns no source when the gated API is unavailable even if a plugin carries a canary', async () => {
    contentState.problem = null;
    const { result } = renderHook(() => useProblemCodeVariants('paid-problem', source));

    await waitFor(() => expect(result.current.resolved).toBe(true));
    expect(result.current.problem).toBeNull();
    expect(result.current.variants).toEqual([]);
    // An answered-but-empty read is not an outage — the studio may say "not ready".
    expect(result.current.unreachable).toBe(false);
  });

  it('flags a failed read as unreachable and recovers the source on retry', async () => {
    contentState.unreachable = true;
    const { result } = renderHook(() => useProblemCodeVariants('two-sum', source));

    await waitFor(() => expect(result.current.resolved).toBe(true));
    expect(result.current.variants).toEqual([]);
    expect(result.current.unreachable).toBe(true);

    contentState.unreachable = false;
    contentState.solutionPulls = 0;
    contentState.solutionsView = null;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.variants).toHaveLength(2));
    expect(result.current.unreachable).toBe(false);
  });

  it('falls a stored alternate selection back safely once the alternate is gone', () => {
    storage.set(STORAGE_KEYS.CODE_VARIANT('two-sum'), 'go:brute-force');
    const primaryChain = [
      { lang: 'go', file: 'solution.go', text: 'func solve() {}', approachId: 'primary' },
      { lang: 'python', file: 'solution.py', text: 'def solve(): pass', approachId: 'primary' },
    ];

    const { result } = renderHook(() => useCodeVariantSelection(primaryChain, 'two-sum'));

    expect(result.current.active).toBe(0);
    expect(storage.has(STORAGE_KEYS.CODE_VARIANT('two-sum'))).toBe(false);
  });

  it('restores a selected method after solution rows finish loading', () => {
    const variants = [
      { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
      { lang: 'go', file: 'variants/prefix-suffix.go', text: 'func solve() {}' },
    ];
    const key = STORAGE_KEYS.CODE_VARIANT('two-sum');
    storage.set(key, codeVariantIdentity(variants[1]!));

    const { result, rerender, unmount } = renderHook(
      ({ loaded, ready }: { loaded: number; ready: boolean }) =>
        useCodeVariantSelection(variants.slice(0, loaded), 'two-sum', 'guest', ready),
      { initialProps: { loaded: 0, ready: false } },
    );
    expect(storage.get(key)).toBe(codeVariantIdentity(variants[1]!));
    rerender({ loaded: 1, ready: false });
    expect(result.current.active).toBe(0);
    expect(storage.get(key)).toBe(codeVariantIdentity(variants[1]!));
    rerender({ loaded: 2, ready: true });
    expect(result.current.active).toBe(1);
    unmount();

    const reopened = renderHook(() => useCodeVariantSelection(variants, 'two-sum', 'guest'));
    expect(reopened.result.current.active).toBe(1);
  });

  it('resolves /solutions automatically for signed-in learners when /problems returns solutionMeta only', async () => {
    auth.userId = 'signed-in-learner';
    auth.isAnonymous = false;
    contentState.problem = {
      solutions: [],
      solutionMeta: [
        {
          language: 'go',
          file: 'solution.go',
          starterCode: 'package main\nfunc twoSum() {}',
          isPrimary: true,
          sortOrder: 1,
        },
      ],
    };

    const { result } = renderHook(() => useProblemCodeVariants('meta-only-signed-in'));

    await waitFor(() => expect(result.current.resolved).toBe(true));
    expect(contentState.solutionPulls).toBe(1);
    expect(result.current.variants).toEqual([
      expect.objectContaining({
        lang: 'go',
        file: 'solution.go',
        text: '',
        starterCode: 'package main\nfunc twoSum() {}',
      }),
    ]);
  });

  it('resolves /solutions automatically for guests when /problems returns solutionMeta only', async () => {
    auth.userId = '';
    auth.isAnonymous = true;
    contentState.problem = {
      solutions: [],
      solutionMeta: [
        {
          language: 'go',
          file: 'solution.go',
          starterCode: 'package main\nfunc twoSum() {}',
          isPrimary: true,
          sortOrder: 1,
        },
      ],
    };
    contentState.solutionsView = {
      problemId: 'meta-only-guest',
      solutions: [
        {
          language: 'go',
          file: 'solution.go',
          code: 'func twoSum() int { return 42 }',
          isPrimary: true,
          sortOrder: 1,
        },
      ],
      recorded: false,
    };

    const { result } = renderHook(() => useProblemCodeVariants('meta-only-guest'));

    await waitFor(() => expect(result.current.resolved).toBe(true));
    expect(contentState.solutionPulls).toBe(1);
    expect(result.current.variants[0]?.text).toBe('func twoSum() int { return 42 }');
  });
});
