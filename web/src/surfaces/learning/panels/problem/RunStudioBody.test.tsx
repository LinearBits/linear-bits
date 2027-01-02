/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { RunnerCase } from '@/core/types';
import { suiteCaseMarker } from '@/lib/run/harness/suiteMarkers';

const judgeSupport = vi.hoisted(() => ({ contentVersion: null as string | null }));
vi.mock('@/lib/run/verifiedLanguages', () => ({
  filterRunnerVerifiedVariants: (_problemId: string, variants: unknown[]) => variants,
  runnerJudgeSupports: (_problemId: string, contentVersion: string) =>
    judgeSupport.contentVersion === contentVersion,
  runnerVariantSupportLoaded: () => true,
  runnerVariantSupportReady: () => Promise.resolve(),
}));

const billingHold = vi.hoisted(() => ({ unread: false }));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () => {
      if (billingHold.unread) return { me: null, meError: false };
      return actual.useOptionalEntitlements();
    },
  };
});

const runMock = vi.fn();
const clearMock = vi.fn();
const runCodeMock = vi.hoisted(() => vi.fn());
const persistenceMocks = vi.hoisted(() => ({
  recordRunPassed: vi.fn(),
  recordLearningEvent: vi.fn(),
}));
const runnerAvailability = vi.hoisted(() => ({
  runnable: null as boolean | null,
  disabledReason:
    'Code execution for Go is unavailable here. You can still edit and study the solution.',
}));
const runnerState = vi.hoisted(() => ({
  running: false,
  result: null as null | {
    ok: boolean;
    exitCode: number | null;
    stdout: string;
    stderr: string;
    error?: string;
    timeMs: number;
    engine: string;
    denied?: {
      reason: 'insufficient' | 'signin' | 'unavailable';
      message: string;
      cost?: number;
      balance?: number;
      allowance?: number;
      periodEnd?: string;
    };
  },
}));
const suiteState = vi.hoisted(() => ({ contentVersion: '1' }));
const buildProgramCalls = vi.hoisted(() => ({ count: 0 }));
const codeStudioState = vi.hoisted(() => {
  type Variant = {
    lang: string;
    file: string;
    text: string;
    approachId?: string;
    approachLabel?: string;
    role?: 'primary' | 'alternative';
  };
  return {
    reference: 'package main\n\nfunc main() {}\n',
    code: { lang: 'go', file: 'solution.go', text: 'package main\n\nfunc main() {}\n' } as Variant,
    active: 0,
    theme: 'light' as const,
    variants: [
      { lang: 'go', file: 'solution.go', text: 'package main\n\nfunc main() {}\n' },
    ] as Variant[],
    setActive: vi.fn(),
    // The provider's answer for the practice source; only not 'ready' under keepPage.
    sourceState: 'ready' as 'ready' | 'loading' | 'failed',
    retrySource: vi.fn(),
  };
});
const sharedCodeStudio = vi.hoisted(() => ({ available: false, providerRenders: vi.fn() }));
const canvasState = vi.hoisted(() => ({
  item: {
    id: 'two-sum',
    title: 'Two Sum',
    description: 'Find the target pair.',
    tags: ['array'],
    skillIds: ['hash-map'],
    contentVersion: '1',
    difficulty: 'Easy',
    gist: 'Return the indices of the two numbers that add up to target.',
  },
  plugin: {
    inputs: [{ id: 'example-1', label: 'Example 1', value: { values: [2, 7], target: 9 } }],
    meta: {
      id: 'two-sum',
      title: 'Two Sum',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(n)',
    },
  },
  inputId: 'example-1',
  setInputId: vi.fn(),
  selectedPatternLessonId: null as string | null,
}));
const briefState = vi.hoisted(() => ({
  cases: [] as Array<{
    label: string;
    input: unknown;
    output?: unknown;
  }>,
  runnerCases: [] as RunnerCase[],
  statements: ['Find two indices whose values sum to the target.'] as string[],
  points: [
    {
      kind: 'description' as const,
      label: 'Ask',
      text: 'Find two indices whose values sum to the target.',
    },
  ],
  pattern: 'Hash map' as string | undefined,
}));

const puzzleState = vi.hoisted(() => ({ hasReassemble: true }));

vi.mock('@/lib/run', async () => {
  const actual = await vi.importActual<typeof import('@/lib/run')>('@/lib/run');
  const types =
    await vi.importActual<typeof import('@/lib/run/runnerTypes')>('@/lib/run/runnerTypes');
  return {
    ...actual,
    useCodeRunner: () => ({
      running: runnerState.running,
      result: runnerState.result,
      run: runMock,
      clear: clearMock,
    }),
    // The suite asserts Run behaviour, not deployment discovery. `unknown`
    // leaves the build-time gate in charge and skips GET /__runner/status.
    useRunnableLang: (lang?: string) => ({
      runnable: runnerAvailability.runnable ?? types.runnableLang(lang),
      disabledReason:
        runnerAvailability.runnable === false
          ? runnerAvailability.disabledReason
          : types.runDisabledReason(lang),
    }),
    runCode: runCodeMock,
    buildRunnableProgram: (...args: Parameters<typeof actual.buildRunnableProgram>) => {
      buildProgramCalls.count += 1;
      return actual.buildRunnableProgram(...args);
    },
  };
});

vi.mock('@/store/workspace', () => ({
  useWorkspaceAppearance: () => ({ themePreset: 'default' }),
  useOptionalWorkspaceNavigation: () => null,
}));

/** Coach tab is gated on `ai_coach`; opt in per-test when asserting that tab. */
const aiCoachState = vi.hoisted(() => ({ available: false }));
vi.mock('@/surfaces/learning/learn/ai/AiCoachPanel', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/learning/learn/ai/AiCoachPanel')>(
    '@/surfaces/learning/learn/ai/AiCoachPanel',
  );
  return actual;
});
vi.mock('@/surfaces/learning/learn/ai/useAiCoachAvailable', () => ({
  useAiCoachAvailable: () => aiCoachState.available,
}));

/** Site flag defaults on in tests so Debug machinery stays exercised; flip off to assert the kill switch. */
const featureFlagState = vi.hoisted(() => ({ debug_trace: true }));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string, fallback = true) =>
    key === 'debug_trace' ? featureFlagState.debug_trace : fallback,
  useFeatureGate: () => (flags: readonly string[]) =>
    flags.every((key) => (key === 'debug_trace' ? featureFlagState.debug_trace : true)),
}));

const writeStorageJson = vi.hoisted(() => vi.fn());
const writeStorageText = vi.hoisted(() => vi.fn());

vi.mock('@/store/persistence/storage', () => ({
  readStorageJson: (key: string, fallback: unknown) => {
    if (key.includes(':run-recall-draft:')) return codeStudioState.reference || fallback;
    return fallback;
  },
  writeStorageJson,
  tryWriteStorageJson: (key: string, value: unknown) => {
    writeStorageJson(key, value);
    return true;
  },
  readStorageText: () => null,
  writeStorageText,
  tryWriteStorageText: (key: string, value: string) => {
    writeStorageText(key, value);
    return true;
  },
  removeStorageValue: () => undefined,
  tryRemoveStorageValue: () => true,
}));

// The results pane mounts the post-accept solution review, which reads the
// progress store for whether the suite has ever confirmed this solution.
vi.mock('@/store/persistence/progress', () => ({
  recordRunPassed: persistenceMocks.recordRunPassed,
  useProgress: () => ({ stats: {}, mistakes: [] }),
  progressSnapshot: () => ({ stats: {}, mistakes: [] }),
  statFor: () => ({}),
  useProblemStat: () => ({}),
}));

// A graded suite run posts a submission; keep the test off the network.
vi.mock('@/surfaces/learning/learn/submissions/submissionsClient', () => ({
  notifySubmissionHistory: vi.fn(),
  submissionsApi: { record: vi.fn(async () => true), list: vi.fn(), detail: vi.fn() },
}));
vi.mock('@/store/persistence/learningEventQueue', () => ({
  recordLearningEvent: persistenceMocks.recordLearningEvent,
}));
// An accepted suite asks the server to rank its runtime; same rule as above.
vi.mock('@/platform/api/runtimePercentile', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createRuntimePercentileApi: () => ({ read: async () => null }),
}));

vi.mock('@/surfaces/learning/learn/studio/CodeStudio', () => ({
  CodeStudioProvider: ({ children }: { children: React.ReactNode }) => {
    sharedCodeStudio.providerRenders();
    return <>{children}</>;
  },
}));
vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => codeStudioState,
  useCodeStudioContentOptional: () => (sharedCodeStudio.available ? codeStudioState : null),
  // The Run bar offers the assemble puzzles only when this problem's source can
  // be cut into pieces; flip `hasReassemble` to exercise both branches.
  useCodeStudioPhase: () => puzzleState,
}));

// The puzzle workspace itself is a heavy shared drill (dnd-kit + its own
// stylesheets); the Run stage only owns entering it, so it stays stubbed.
vi.mock('./run-studio/RunPuzzleStage', () => ({
  RunPuzzleStage: ({ drill }: { drill: string }) => (
    <div data-testid="run-puzzle-stage">Puzzle: {drill}</div>
  ),
}));

vi.mock('@/surfaces/learning/learn/studio/components/assemble/assembleModeContext', () => ({
  AssembleModeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  const { difficultyTone } = await vi.importActual<typeof import('@linearbits/design/ui/tone')>(
    '@linearbits/design/ui/tone',
  );
  return {
    ...actual,
    difficultyTone,
    EmptyState: ({ title }: { title: string }) => <div>{title}</div>,
    useCanvasStatic: () => canvasState,
    useCanvasActions: () => ({ openPatternLesson: vi.fn() }),
  };
});

vi.mock('@/lib/canvas/canvasContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/canvas/canvasContext')>()),
  useCanvasStatic: () => canvasState,
}));

vi.mock('@/surfaces/learning/panels/PanelNodeHeader', () => ({
  PanelNodeHeader: () => <div>header</div>,
}));

vi.mock('@/surfaces/learning/learn/studio/components/typealong', () => ({
  TypeAlongSessionCanvas: ({ onNext, nextLabel }: { onNext?: () => void; nextLabel?: string }) => (
    <section data-testid="typealong-canvas">
      Guided typing
      {onNext ? (
        <button tabIndex={0} type="button" onClick={onNext}>
          {nextLabel}
        </button>
      ) : null}
    </section>
  ),
  TypeAlongHudRail: () => <div data-testid="typealong-hud">Guide controls</div>,
}));

vi.mock('@/shell/ErrorBoundary', () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/code/CodeMirrorEditor', () => ({
  CodeMirrorEditor: ({
    value,
    onChange,
    languageAutocomplete,
    solutionGhost,
    solutionCode,
    lineDecorations,
  }: {
    value: string;
    onChange: (value: string) => void;
    languageAutocomplete?: boolean;
    solutionGhost?: boolean;
    solutionCode?: string;
    lineDecorations?: Map<number, string>;
  }) => (
    <textarea
      data-testid="editor"
      aria-label="Code editor"
      data-language-autocomplete={languageAutocomplete ? 'on' : 'off'}
      data-ghost={solutionGhost ? 'on' : 'off'}
      data-solution={solutionCode ? 'yes' : 'no'}
      data-decorations={
        lineDecorations ? [...lineDecorations].map(([line, cls]) => `${line}:${cls}`).join(',') : ''
      }
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

vi.mock('@/components/code', () => ({
  CodeMirrorEditor: ({
    value,
    onChange,
    languageAutocomplete,
    solutionGhost,
    solutionCode,
    lineDecorations,
  }: {
    value: string;
    onChange: (value: string) => void;
    languageAutocomplete?: boolean;
    solutionGhost?: boolean;
    solutionCode?: string;
    lineDecorations?: Map<number, string>;
  }) => (
    <textarea
      data-testid="editor"
      aria-label="Code editor"
      data-language-autocomplete={languageAutocomplete ? 'on' : 'off'}
      data-ghost={solutionGhost ? 'on' : 'off'}
      data-solution={solutionCode ? 'yes' : 'no'}
      // Surfaced so the debug spotlight and the reference diff are assertable.
      data-decorations={
        lineDecorations ? [...lineDecorations].map(([line, cls]) => `${line}:${cls}`).join(',') : ''
      }
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
  HighlightedCode: ({ code }: { code: string }) => <pre data-testid="highlighted">{code}</pre>,
}));

vi.mock('@/content/problemBriefs', () => ({
  briefFor: () => ({
    cases: briefState.cases,
    runnerCases: briefState.runnerCases,
    statements: briefState.statements,
    points: briefState.points,
    pattern: briefState.pattern,
  }),
}));

vi.mock('@/content/runtimeProblemBriefs', () => ({
  briefFor: () => ({
    cases: briefState.cases,
    runnerCases: briefState.runnerCases,
    statements: briefState.statements,
    points: briefState.points,
    pattern: briefState.pattern,
  }),
}));

vi.mock('@/content/gists', () => ({
  gistFor: () => 'Find two indices that sum to the target.',
}));

vi.mock('@/content/staticCatalog', () => ({
  staticCatalog: {
    getItem: () => ({ contentVersion: suiteState.contentVersion }),
  },
}));

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const emptyCatalog = {
    items: [],
    getItem: () => ({ contentVersion: suiteState.contentVersion }),
    adjacent: () => ({ prev: null, next: null }),
  };
  return {
    ...actual,
    // An empty live catalog reads as the build-time count.
    useLiveCatalog: () => emptyCatalog,
    getLiveCatalog: () => emptyCatalog,
    getLiveCatalogSource: () => 'static',
    isLiveCatalogReady: () => true,
  };
});

vi.mock('@/components/shared/nodeui', () => ({
  PanelBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// Entitled by default so the trace tests exercise the machinery; individual
// tests flip this to assert the Pro gate.
// `debug_trace` answers separately: it is on the Free plan in the seeded
// catalog, so a viewer without Pro still holds it.
const premiumState = { allowed: true, debugTrace: true };
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/premiumFeatures')>();
  return {
    ...actual,
    usePremiumFeature: (feature: string) => ({
      allowed: feature === 'debug_trace' ? premiumState.debugTrace : premiumState.allowed,
      loading: false,
      resolved: true,
      minPlan: 'pro' as const,
    }),
  };
});

vi.mock('@/surfaces/learning/learn/premium/PremiumFeatureUpsell', () => ({
  PremiumFeatureUpsell: ({ title }: { title: string }) => <div role="note">{title}</div>,
}));

// The run meter's wallet. Unmetered by default — most of this file exercises a
// viewer who is never charged — and flipped per test to assert the price, the
// refusal, and the unlimited plan that must see neither.
const tokenState = vi.hoisted(() => ({
  available: false,
  unlimited: false,
  balance: 0,
  prices: { code_run: 1, debug_trace: 3 } as Record<string, number | undefined>,
  refresh: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    identityResolved: true,
    ready: true,
    loading: false,
    errored: false,
    signedIn: tokenState.available,
    available: tokenState.available,
    unlimited: tokenState.unlimited,
    balance: tokenState.balance,
    allowance: 1000,
    cap: 3000,
    periodEnd: new Date('2026-10-01T12:00:00Z'),
    costOf: (action: string) => tokenState.prices[action] ?? null,
    canAfford: (action: string) =>
      tokenState.unlimited || (tokenState.prices[action] ?? 0) <= tokenState.balance,
    isUnlocked: () => false,
    spend: () => Promise.resolve({ ok: false as const, reason: 'unavailable' as const, error: '' }),
    refresh: tokenState.refresh,
    noteCharged: tokenState.refresh,
  }),
}));

// Item access for this problem. Open by default; flipped to assert the full wall.
const accessState = vi.hoisted(() => ({
  current: { state: 'open' } as
    { state: 'open' } | { state: 'locked'; reason: 'sign-in' | 'plan'; read?: boolean },
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return { ...actual, useCatalogItemAccess: () => accessState.current };
});
const codeRunAccess = vi.hoisted(() => ({
  planName: 'Pro',
  allowed: true,
  debugAllowed: true,
  needsSignIn: false,
  pending: false,
  quota: {
    signedIn: true,
    loading: false,
    ready: true,
    unlimited: true,
    none: false,
    limit: 0,
    remaining: 0,
    resetsAt: null as Date | null,
    exhausted: false,
    refresh: async () => undefined,
  },
  requestRun: vi.fn(() => true),
  requestDebug: vi.fn(() => true),
}));
vi.mock('@/surfaces/learning/learn/premium/useCodeRunAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/useCodeRunAccess')>()),
  useCodeRunAccess: () => codeRunAccess,
}));
vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', () => ({
  PracticeLockedNotice: ({ drill }: { drill?: string }) => (
    <div data-testid="practice-locked-notice">{drill} is locked</div>
  ),
}));

import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  abandonPersistedDraftWrites,
  flushPersistedDraftWritesForTests,
} from '@/store/persistence/persistedDraftWriteQueue';
import { RunStudioBody } from './RunStudioBody';

describe('RunStudioBody testcase runner', () => {
  beforeEach(() => {
    sharedCodeStudio.available = false;
    sharedCodeStudio.providerRenders.mockReset();
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
    vi.stubEnv('VITE_PISTON_LANGUAGES', 'go,python,java,typescript');
    featureFlagState.debug_trace = true;
    premiumState.allowed = true;
    premiumState.debugTrace = true;
    billingHold.unread = false;
    tokenState.available = false;
    tokenState.unlimited = false;
    tokenState.balance = 0;
    tokenState.prices = { code_run: 1, debug_trace: 3 };
    tokenState.refresh.mockClear();
    accessState.current = { state: 'open' };
    runMock.mockReset();
    clearMock.mockReset();
    runCodeMock.mockReset();
    runCodeMock.mockResolvedValue({
      ok: true,
      exitCode: 0,
      stdout: '[0,1]\n',
      stderr: '',
      timeMs: 4,
      engine: 'piston',
    });
    writeStorageJson.mockReset();
    writeStorageText.mockReset();
    // The draft write queue is module-level state; a value left pending would
    // leak into the next case's reads.
    abandonPersistedDraftWrites();
    persistenceMocks.recordRunPassed.mockReset();
    persistenceMocks.recordLearningEvent.mockReset();
    runnerAvailability.runnable = null;
    runnerState.running = false;
    runnerState.result = null;
    suiteState.contentVersion = '1';
    judgeSupport.contentVersion = null;
    canvasState.item.id = 'two-sum';
    canvasState.item.title = 'Two Sum';
    canvasState.item.contentVersion = '1';
    canvasState.plugin.inputs = [
      { id: 'example-1', label: 'Example 1', value: { values: [2, 7], target: 9 } },
    ];
    delete (canvasState.plugin as { code?: unknown }).code;
    delete (canvasState.plugin as { extraCode?: unknown }).extraCode;
    canvasState.inputId = 'example-1';
    briefState.cases = [
      {
        label: 'Example 1',
        input: { values: [2, 7], target: 9 },
        output: [0, 1],
      },
    ];
    briefState.runnerCases = [
      {
        id: 'example-1-check',
        inputId: 'example-1',
        comparator: { kind: 'exact', expected: [0, 1] },
      },
    ];
    codeStudioState.reference = 'package main\n\nfunc main() {}\n';
    codeStudioState.code = {
      lang: 'go',
      file: 'solution.go',
      text: 'package main\n\nfunc main() {}\n',
    };
    codeStudioState.active = 0;
    codeStudioState.theme = 'light';
    codeStudioState.variants = [
      { lang: 'go', file: 'solution.go', text: 'package main\n\nfunc main() {}\n' },
    ];
    codeStudioState.setActive.mockReset();
    codeStudioState.sourceState = 'ready';
    codeStudioState.retrySource.mockReset();
    window.history.replaceState({}, '', '/learn/studio');
  });

  // Every editor switch and action lives in one popover off the bar's gear.
  const openTools = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Editor settings' }));
  };

  // Debug, guided typing and the assemble puzzles live behind the launch group's
  // dropdown; only Run and Run-all stay on the bar.
  const openRunMenu = () => {
    fireEvent.click(screen.getByRole('button', { name: 'More run options' }));
  };

  const startFresh = () => {
    openTools();
    fireEvent.click(screen.getByRole('button', { name: /start recall/i }));
  };

  it('offers Submit for the published initial suite and hides it after a version change', () => {
    judgeSupport.contentVersion = '1';
    canvasState.item.contentVersion = '1.0.0';
    const body = (
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />
    );
    const { rerender } = render(body);
    expect(screen.getByRole('button', { name: /submit for verified grading/i })).toBeTruthy();

    canvasState.item.contentVersion = '1.0.1';
    rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );
    expect(screen.queryByRole('button', { name: /submit for verified grading/i })).toBeNull();
  });

  it('uses the surrounding solution state without mounting a second provider', async () => {
    sharedCodeStudio.available = true;
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(await screen.findByTestId('editor')).toBeTruthy();
    expect(sharedCodeStudio.providerRenders).not.toHaveBeenCalled();
  });

  it('closes run options when the selected problem changes', async () => {
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    await screen.findByTestId('editor');
    openRunMenu();
    expect(screen.getByRole('menu', { name: 'More run options' })).toBeTruthy();

    canvasState.item.id = 'another-problem';
    canvasState.item.title = 'Another Problem';
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.queryByRole('menu', { name: 'More run options' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'More run options' }).getAttribute('aria-expanded'),
    ).toBe('false');
  });

  it('toggles language autocomplete and ghost independently and persists both', async () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const editor = await screen.findByTestId('editor');
    expect(editor.getAttribute('data-language-autocomplete')).toBe('on');
    expect(editor.getAttribute('data-ghost')).toBe('off');
    expect(editor.getAttribute('data-solution')).toBe('yes');

    openTools();
    const languageToggle = screen.getByRole('button', { name: /language completions/i });
    expect(languageToggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(languageToggle);
    expect(languageToggle.getAttribute('aria-pressed')).toBe('false');
    expect(editor.getAttribute('data-language-autocomplete')).toBe('off');
    expect(editor.getAttribute('data-ghost')).toBe('off');
    expect(writeStorageJson).toHaveBeenCalledWith(STORAGE_KEYS.RUN_AUTOCOMPLETE, false);

    const ghostToggle = screen.getByRole('button', { name: /ghost assist/i });
    expect(ghostToggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(ghostToggle);
    expect(ghostToggle.getAttribute('aria-pressed')).toBe('true');
    expect(editor.getAttribute('data-ghost')).toBe('on');
    expect(editor.getAttribute('data-language-autocomplete')).toBe('off');
    expect(writeStorageJson).toHaveBeenCalledWith(STORAGE_KEYS.RUN_GHOST, true);

    fireEvent.click(languageToggle);
    expect(languageToggle.getAttribute('aria-pressed')).toBe('true');
    expect(editor.getAttribute('data-language-autocomplete')).toBe('on');
    expect(writeStorageJson).toHaveBeenCalledWith(STORAGE_KEYS.RUN_AUTOCOMPLETE, true);

    fireEvent.click(ghostToggle);
    expect(ghostToggle.getAttribute('aria-pressed')).toBe('false');
    expect(editor.getAttribute('data-ghost')).toBe('off');
    expect(writeStorageJson).toHaveBeenCalledWith(STORAGE_KEYS.RUN_GHOST, false);
  });

  it('keeps Completions and Ghost accessible when the toolbar is narrow', () => {
    render(
      <RunStudioBody headerProps={{} as never} hideHeader headerDensity="compact" narrowBody />,
    );

    openTools();
    expect(screen.getByRole('button', { name: /language completions/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /ghost assist/i })).toBeTruthy();
  });

  it('exposes the migrated editor, display, reference, and timer tools', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openTools();
    for (const name of [
      'Format',
      'Smart indent',
      'Align =',
      'Fold all',
      'Expand',
      'Vim',
      'Wrap',
      'Reference',
      'Harness',
      'Start timer',
    ]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: /increase editor font size/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /normal lines/i })).toBeTruthy();
  });

  it('opens the editor settings popover from the bar and closes it on Escape', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    // Closed: the gear is on the bar and the panel is not in the tree, so the
    // editor keeps its full width.
    const solution = screen.getByRole('region', { name: /solution workspace/i });
    expect(within(solution).getByRole('button', { name: 'Editor settings' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Editor settings' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: /editor/i })).toBeNull();

    openTools();
    const panel = screen.getByRole('dialog', { name: 'Editor settings' });
    expect(within(panel).getByRole('button', { name: 'Wrap' })).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Reference' })).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Format' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Editor settings' })).toBeNull();
  });

  it('closes the editor settings on Escape without leaving focus mode', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /enter focus mode/i }));
    openTools();
    const panel = screen.getByRole('dialog', { name: 'Editor settings' });

    // From inside the portalled panel: the capture-phase handler must consume
    // the key before the stage's own Escape handler drops focus mode.
    fireEvent.keyDown(within(panel).getByRole('button', { name: 'Wrap' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Editor settings' })).toBeNull();
    expect(screen.getByRole('button', { name: /exit focus mode/i })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /testcase runner/i })).toBeNull();
  });

  it('closes the editor settings after a one-shot action but not after a switch', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openTools();
    fireEvent.click(screen.getByRole('button', { name: 'Wrap' }));
    expect(screen.getByRole('dialog', { name: 'Editor settings' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Format' }));
    expect(screen.queryByRole('dialog', { name: 'Editor settings' })).toBeNull();
  });

  it('toggles the solve timer from the bar', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Start timer' }));
    const timer = screen.getByRole('button', { name: 'Pause timer' });
    expect(timer.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(timer);
    expect(screen.getByRole('button', { name: 'Start timer' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('runs the complete authored suite and reports per-case status', async () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );
    // A graded suite must NOT carry the practice-only warning.
    expect(screen.queryByTestId('run-practice-only-note')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /run all testcases/i }));

    await waitFor(() => {
      expect(runCodeMock).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Suite passed')).toBeTruthy();
    });
    expect(screen.getByRole('tab', { name: /example 1/i }).getAttribute('data-status')).toBe(
      'passed',
    );
    expect(screen.getByLabelText('Test suite results').textContent).toContain('1/1');
  });

  it('matches structured true and false Valid Palindrome fixtures instead of visual verdict labels', async () => {
    canvasState.item.id = 'valid-palindrome-core';
    canvasState.item.title = 'Valid Palindrome';
    codeStudioState.reference = 'package main\nfunc isPalindrome(s string) bool { return true }\n';
    codeStudioState.code = { lang: 'go', file: 'solution.go', text: codeStudioState.reference };
    codeStudioState.variants = [codeStudioState.code];
    canvasState.plugin.inputs = [
      { id: 'ip1', label: 'Example 1', value: { values: [1], target: 1 } },
      { id: 'ip2', label: 'Example 2', value: { values: [2], target: 2 } },
    ];
    canvasState.inputId = 'ip1';
    briefState.cases = [
      {
        label: 'Example 1',
        input: '{"s":"Ab_a!"}',
        output: 'palindrome',
      },
      {
        label: 'Example 2',
        input: '{"s":"race"}',
        output: 'not palindrome',
      },
    ];
    briefState.runnerCases = [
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
    ];
    runCodeMock.mockResolvedValueOnce({
      ok: true,
      exitCode: 0,
      stdout: [
        suiteCaseMarker(0, 'BEGIN'),
        'true',
        suiteCaseMarker(0, 'END'),
        suiteCaseMarker(1, 'BEGIN'),
        'false',
        suiteCaseMarker(1, 'END'),
        '',
      ].join('\n'),
      stderr: '',
      timeMs: 4,
      engine: 'piston',
    });

    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /run all testcases/i }));

    await waitFor(() => {
      expect(screen.getByText('2/2 passed')).toBeTruthy();
    });
    expect(screen.queryByText('Output differs')).toBeNull();
  });

  it('provides a distraction-free focus mode without losing the Run actions', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /enter focus mode/i }));

    expect(screen.queryByRole('region', { name: /testcase runner/i })).toBeNull();
    // The editor keeps its own settings gear; only the panel stays closed.
    expect(screen.queryByRole('dialog', { name: 'Editor settings' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Editor settings' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /run all testcases/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /exit focus mode/i }));
    expect(screen.getByRole('region', { name: /testcase runner/i })).toBeTruthy();
  });

  it('keeps guided Type-along inside Run and restores the authored draft', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Code editor' }), {
      target: { value: 'package main\n\nfunc main() { println("draft") }\n' },
    });
    openRunMenu();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /guided typing workspace/i }));

    expect(screen.getByTestId('typealong-canvas')).toBeTruthy();
    expect(screen.getByTestId('typealong-hud')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Code editor' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^run code$/i })).toBeNull();
    expect(screen.queryByRole('region', { name: /testcase runner/i })).toBeNull();
    expect(persistenceMocks.recordRunPassed).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /return to code/i }));

    expect(
      (screen.getByRole('textbox', { name: 'Code editor' }) as HTMLTextAreaElement).value,
    ).toContain('println("draft")');
    expect(screen.getByRole('region', { name: /testcase runner/i })).toBeTruthy();
  });

  it('opens legacy Practice Type-along links in the Run Guide workspace', () => {
    window.history.replaceState(
      {},
      '',
      '/learn/studio?item=two-sum&tab=practice&drill=type&focus=problem',
    );

    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.getByTestId('typealong-canvas')).toBeTruthy();
    expect(window.location.search).toContain('tab=run');
    expect(window.location.search).not.toContain('tab=practice');
  });

  it('starts with the testcase console open on a wide screen and folds it away', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const toggle = screen.getByRole('button', { name: /testcases & results/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('textbox', { name: /selected testcase input/i })).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('textbox', { name: /selected testcase input/i })).toBeNull();
  });

  it('starts with the testcase console folded where there is no room for it', () => {
    const width = window.innerWidth;
    window.innerWidth = 390;
    try {
      render(
        <RunStudioBody
          headerProps={{} as never}
          hideHeader
          headerDensity="compact"
          narrowBody={false}
        />,
      );
      expect(
        screen.getByRole('button', { name: /testcases & results/i }).getAttribute('aria-expanded'),
      ).toBe('false');
    } finally {
      window.innerWidth = width;
    }
  });

  it('labels worked outcomes without presenting them as verified assertions', () => {
    briefState.runnerCases = [];
    briefState.cases = [
      {
        label: 'Example 1',
        input: { values: [2, 7], target: 9 },
        output: [1, 2],
      },
    ];
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const suiteButton = screen.getByRole('button', { name: 'No automatic checks' });
    expect((suiteButton as HTMLButtonElement).disabled).toBe(true);
    expect(suiteButton.textContent).toContain('No checks');
    expect(screen.getByText(/automatic checks are unavailable/i)).toBeTruthy();
    expect(screen.getAllByText('Worked-example outcome').length).toBeGreaterThan(0);
    // Said before the first run: nothing here can attest, so the learner is told
    // up front rather than after a green suite quietly fails to mark a solve.
    expect(screen.getByTestId('run-practice-only-note').textContent).toMatch(
      /completion isn’t tracked/,
    );

    runnerState.result = {
      ok: true,
      exitCode: 0,
      stdout: '[1,2]\n',
      stderr: '',
      timeMs: 4,
      engine: 'test',
    };
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.queryByText('Expected result')).toBeNull();
    expect(screen.queryByText('Not provided')).toBeNull();
  });

  it('shows the problem in the first workspace column and hides it in focus mode', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.getByRole('complementary', { name: 'Problem' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Two Sum' })).toBeTruthy();
    expect(
      screen.getByText('Return the indices of the two numbers that add up to target.'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /focus/i }));
    expect(screen.queryByRole('complementary', { name: 'Problem' })).toBeNull();
  });

  it('keeps the solution and runner in labelled responsive columns', () => {
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const problem = screen.getByRole('complementary', { name: 'Problem' });
    const solution = screen.getByRole('region', { name: /solution workspace/i });
    const runner = screen.getByRole('region', { name: /testcase runner/i });
    const workspace = solution.parentElement;

    expect(workspace?.classList.contains('tal-run__workspace')).toBe(true);
    expect(workspace?.getAttribute('data-layout')).toBe('rows');
    expect(workspace?.children.item(0)).toBe(problem);
    // Each pane is followed by the divider that resizes it.
    expect(workspace?.children.item(1)).toBe(
      screen.getByRole('separator', { name: 'Resize problem column' }),
    );
    expect(workspace?.children.item(2)).toBe(solution);
    expect(workspace?.children.item(3)).toBe(
      screen.getByRole('separator', { name: 'Resize testcase console' }),
    );
    expect(workspace?.children.item(4)).toBe(runner);
    expect(within(solution).getByRole('textbox', { name: /code editor/i })).toBeTruthy();
    expect(within(solution).getByRole('button', { name: 'Run code' })).toBeTruthy();
    // No fourth pane: editor settings are a popover off the tool rail.
    expect(workspace?.children).toHaveLength(5);
    expect(within(solution).getByRole('button', { name: 'Editor settings' })).toBeTruthy();
    expect(screen.queryByRole('complementary', { name: /editor/i })).toBeNull();
    expect(within(runner).getByRole('textbox', { name: /selected testcase input/i })).toBeTruthy();
    expect(within(solution).getByRole('button', { name: 'Code outline' })).toBeTruthy();
    expect(within(solution).queryByRole('button', { name: 'Hide study tools' })).toBeNull();
    expect(within(solution).queryByRole('button', { name: 'Show study tools' })).toBeNull();

    view.rerender(
      <RunStudioBody headerProps={{} as never} hideHeader headerDensity="compact" narrowBody />,
    );

    expect(
      screen
        .getByRole('region', { name: /solution workspace/i })
        .parentElement?.getAttribute('data-layout'),
    ).toBe('stacked');
  });

  it('labels and selects distinct methods in the same language', () => {
    codeStudioState.variants = [
      {
        lang: 'go',
        file: 'solution.go',
        approachId: 'brute-force',
        approachLabel: 'Brute force',
        text: 'package main\nfunc bruteForce() {}',
      },
      {
        lang: 'go',
        file: 'solution.go',
        approachId: 'hash-map',
        approachLabel: 'Hash map',
        text: 'package main\nfunc hashMap() {}',
      },
      {
        lang: 'python',
        file: 'solution.py',
        approachId: 'hash-map',
        approachLabel: 'Hash map',
        text: 'def solve(): pass',
      },
    ];
    codeStudioState.code = codeStudioState.variants[0]!;
    codeStudioState.reference = codeStudioState.code.text;

    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const selector = screen.getByRole('combobox', { name: 'Solution method' });
    expect(selector.textContent).toContain('Go · Brute force');
    expect(selector.textContent).toContain('Go · Hash map');
    expect(selector.textContent).toContain('Python · Hash map');

    fireEvent.change(screen.getByRole('textbox', { name: 'Code editor' }), {
      target: { value: 'package main\nfunc bruteForce() { println("draft") }' },
    });
    // Coalesced now: the buffer rides the shared draft write queue instead of a
    // synchronous per-keystroke setItem, and is JSON-encoded on the way out.
    flushPersistedDraftWritesForTests();
    expect(writeStorageText).toHaveBeenCalledWith(
      STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go:brute-force'),
      JSON.stringify('package main\nfunc bruteForce() { println("draft") }'),
    );

    fireEvent.change(selector, { target: { value: '1' } });
    expect(codeStudioState.setActive).toHaveBeenCalledWith(1);
  });

  it('names the selected alternative in the source peek', () => {
    const alternate = {
      lang: 'go',
      file: 'variants/per-index-complement-search.go',
      approachLabel: 'Per index complement search',
      role: 'alternative' as const,
      text: 'func twoSum() { /* search each suffix */ }',
    };
    codeStudioState.variants = [
      { lang: 'go', file: 'solution.go', text: 'func twoSum() { /* two pointers */ }' },
      alternate,
    ];
    codeStudioState.active = 1;
    codeStudioState.code = alternate;
    codeStudioState.reference = alternate.text;

    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openTools();
    const settings = screen.getByRole('dialog', { name: 'Editor settings' });
    fireEvent.click(within(settings).getByRole('button', { name: 'Method source' }));

    const source = screen.getByRole('complementary', {
      name: 'Per index complement search solution source',
    });
    expect(within(source).getByRole('tab', { name: 'Method' })).toBeTruthy();
    expect(within(source).queryByRole('tab', { name: 'Reference' })).toBeNull();
    fireEvent.click(within(source).getByRole('tab', { name: 'Compare' }));
    expect(
      within(source).getByRole('list', {
        name: 'Line diff between Per index complement search and reference method',
      }),
    ).toBeTruthy();
    expect(
      within(source).getByText(/Added lines are from Per index complement search/),
    ).toBeTruthy();
  });

  it('exposes expected output from the input pane Output peek', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const peek = screen.getByRole('button', { name: /show expected output/i });
    expect(peek).toBeTruthy();
    expect((peek as HTMLButtonElement).disabled).toBe(false);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip.textContent).toContain('Expected output');
    expect(tooltip.textContent).toContain('0');
    expect(tooltip.textContent).toContain('1');
  });

  it('omits the panel header and keeps run controls as top chrome', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.queryByText('header')).toBeNull();
    expect(screen.getByRole('toolbar', { name: /run controls/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^run code$/i })).toBeTruthy();
  });

  it('names the deployment when Run is withheld because the sandbox is missing', () => {
    runnerAvailability.runnable = false;
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const launch = screen.getAllByRole('button', { name: runnerAvailability.disabledReason });
    expect(launch.length).toBeGreaterThanOrEqual(1);
    for (const button of launch) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
      expect(button.getAttribute('title')).toBe(runnerAvailability.disabledReason);
    }
    expect(screen.getByText(runnerAvailability.disabledReason)).toBeTruthy();
    expect(screen.queryByText(/Run this case with/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^run code$/i })).toBeNull();
  });

  it('fails closed when an answer-free starter cannot be derived', () => {
    codeStudioState.reference = 'the published answer';
    codeStudioState.code = { ...codeStudioState.code, text: codeStudioState.reference };
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    startFresh();

    expect(screen.getByText('Starter unavailable')).toBeTruthy();
    expect(screen.getByText('The published answer was not loaded')).toBeTruthy();
  });

  describe('without a practice source', () => {
    const renderWithoutSource = () => {
      codeStudioState.reference = '';
      render(
        <RunStudioBody
          headerProps={{} as never}
          hideHeader
          headerDensity="compact"
          narrowBody={false}
        />,
      );
    };

    // Under `keepPage` the stage mounts before the solution has arrived, so an
    // empty reference is not yet a problem with nothing to run.
    it('says the source is loading rather than that there is nothing to run', () => {
      codeStudioState.sourceState = 'loading';
      renderWithoutSource();

      expect(screen.getByText(/Preparing practice/)).toBeTruthy();
      expect(screen.queryByText('Nothing to run')).toBeNull();
    });

    it('offers Try again when the source failed to load', () => {
      codeStudioState.sourceState = 'failed';
      renderWithoutSource();

      expect(screen.getByText(/Practice code couldn’t load/)).toBeTruthy();
      expect(screen.queryByText('Nothing to run')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
      expect(codeStudioState.retrySource).toHaveBeenCalledTimes(1);
    });

    it('still says there is nothing to run once a ready source is empty', () => {
      renderWithoutSource();

      expect(screen.getByText('Nothing to run')).toBeTruthy();
      expect(screen.queryByText(/Preparing practice/)).toBeNull();
      expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
    });
  });

  it('collapses testcase details with a single toggle', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const toggle = screen.getByRole('button', { name: /testcases & results/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('textbox', { name: /selected testcase input/i })).toBeTruthy();

    // Click to collapse
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('textbox', { name: /selected testcase input/i })).toBeNull();
    expect(screen.queryByRole('tablist', { name: 'Input testcases' })).toBeNull();
    const runner = screen.getByRole('region', { name: /testcase runner/i });
    expect(within(runner).getByRole('status').textContent).toContain('Ready');
  });

  it('does not rebuild the runnable program on every keystroke', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const editor = screen.getByTestId('editor');
    buildProgramCalls.count = 0;
    for (const suffix of ['a', 'ab', 'abc']) {
      fireEvent.change(editor, {
        target: { value: `package main\n\nfunc solve() string { return "${suffix}" }` },
      });
    }
    // Assembling the program means several regex scans over the whole draft.
    expect(buildProgramCalls.count).toBe(0);

    // …and the run still compiles the live draft, never a debounced snapshot.
    fireEvent.click(screen.getByRole('button', { name: /^run code$/i }));
    expect(runMock).toHaveBeenCalledWith(
      expect.objectContaining({ code: expect.stringContaining('"abc"') }),
    );
  });

  it('opens I/O when Run is clicked so output is visible', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const toggle = screen.getByRole('button', { name: /testcases & results/i });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /^run code$/i }));

    expect(runMock).toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: /testcases & results/i }).getAttribute('aria-expanded'),
    ).toBe('true');
    expect(screen.getByRole('textbox', { name: /selected testcase input/i })).toBeTruthy();
  });

  it('does not grant completion by running the prefilled reference solution', () => {
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^run code$/i }));
    runnerState.result = {
      ok: true,
      exitCode: 0,
      stdout: '[0,1]\n',
      stderr: '',
      timeMs: 4,
      engine: 'test',
    };
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(persistenceMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(persistenceMocks.recordLearningEvent).not.toHaveBeenCalled();
  });

  it('distinguishes a successful process from a matching testcase result', () => {
    runnerState.result = {
      ok: true,
      exitCode: 0,
      stdout: '[9,9]\n',
      stderr: '',
      timeMs: 4,
      engine: 'test',
    };

    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    // Exit 0 is not a pass: the verdict reads on both the run chip and the IO status.
    expect(screen.getAllByText('Wrong answer').length).toBeGreaterThan(0);
    expect(screen.getByText('Expected result')).toBeTruthy();
  });

  it('reads a sandbox kill as a time limit rather than an ordinary failed exit', () => {
    // What Piston leaves behind after run_timeout kills the program: no exit code,
    // no output, no diagnostics. Previously this rendered as "Exit ?" / "No output".
    runnerState.result = {
      ok: false,
      exitCode: null,
      stdout: '',
      stderr: '',
      timeMs: 3000,
      engine: 'piston',
    };

    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.getAllByText('Time limit exceeded').length).toBeGreaterThan(0);
    expect(screen.getByText(/running too long/i)).toBeTruthy();
    expect(screen.queryByText('No output')).toBeNull();
  });

  it('remaps a compile error onto the learner’s own line and offers a jump', async () => {
    runnerState.result = {
      ok: false,
      exitCode: 2,
      stdout: '',
      // The harness prepends a package clause and an import block, so the runner's
      // line 6 is the learner's line 2 — a line they could never have found.
      stderr: './main.go:6:2: undefined: total',
      timeMs: 30,
      engine: 'piston',
    };

    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Code editor' }), {
      target: {
        value:
          'func twoSum(values []int, target int) []int {\n\ttotal := 0\n\treturn []int{total, target}\n}\n',
      },
    });

    expect(screen.getAllByText('Compile error').length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Go to line 2' })).toBeTruthy());
    expect(screen.getByText('./main.go:2:2: undefined: total')).toBeTruthy();
    expect(screen.getByText('Runner output as reported')).toBeTruthy();
  });

  it('does not grant completion for a cosmetic edit of the prefilled solution', () => {
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Code editor' }), {
      target: { value: 'package main\n\nfunc main() {} // cosmetic edit\n' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^run code$/i }));
    runnerState.result = {
      ok: true,
      exitCode: 0,
      stdout: '[0,1]\n',
      stderr: '',
      timeMs: 4,
      engine: 'test',
    };
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(persistenceMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(persistenceMocks.recordLearningEvent).not.toHaveBeenCalled();
  });

  it('does not grant completion from a local-only canonical run', () => {
    codeStudioState.reference = 'package main\n\nfunc main() {\n println("reference")\n}\n';
    codeStudioState.code = { ...codeStudioState.code, text: codeStudioState.reference };
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    startFresh();
    fireEvent.change(screen.getByRole('textbox', { name: 'Code editor' }), {
      target: {
        value:
          'package main\n\nfunc main() {\n values := []int{2, 7}\n target := 9\n for index, value := range values {\n  if value == target { println(index) }\n }\n}\n',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /^run code$/i }));
    runnerState.result = {
      ok: true,
      exitCode: 0,
      stdout: '[0,1]\n',
      stderr: '',
      timeMs: 4,
      engine: 'test',
    };
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(persistenceMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(persistenceMocks.recordLearningEvent).not.toHaveBeenCalled();
  });

  it('refuses completion when published content is newer than the bundled canonical suite', () => {
    canvasState.item.contentVersion = '2';
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    startFresh();
    fireEvent.change(screen.getByRole('textbox', { name: 'Code editor' }), {
      target: {
        value:
          'package main\n\nfunc main() {\n values := []int{2, 7}\n target := 9\n for index, value := range values {\n  if value == target { println(index) }\n }\n}\n',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /^run code$/i }));
    runnerState.result = {
      ok: true,
      exitCode: 0,
      stdout: '[0,1]\n',
      stderr: '',
      timeMs: 4,
      engine: 'test',
    };
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.getByText(/completion evidence is paused/i)).toBeTruthy();
    expect(persistenceMocks.recordRunPassed).not.toHaveBeenCalled();
    expect(persistenceMocks.recordLearningEvent).not.toHaveBeenCalled();
  });

  const GO_TWO_SUM = [
    'func twoSum(nums []int, target int) []int {',
    '\tseen := make(map[int]int)',
    '\tfor i, v := range nums {',
    '\t\tneed := target - v',
    '\t\tif at, ok := seen[need]; ok {',
    '\t\t\treturn []int{at, i}',
    '\t\t}',
    '\t\tseen[v] = i',
    '\t}',
    '\treturn nil',
    '}',
  ].join('\n');

  const useTwoSumDraft = () => {
    codeStudioState.reference = GO_TWO_SUM;
    codeStudioState.code = { lang: 'go', file: 'solution.go', text: GO_TWO_SUM };
    codeStudioState.variants = [{ lang: 'go', file: 'solution.go', text: GO_TWO_SUM }];
  };

  it('enters debug mode, records an instrumented trace, and steps through it', async () => {
    useTwoSumDraft();
    runCodeMock.mockResolvedValue({
      ok: true,
      exitCode: 0,
      stdout: [
        '__DBG__{"l":1,"v":{"nums":[2,7],"target":9}}',
        '__DBG__{"l":2,"v":{"nums":[2,7],"target":9,"seen":{}}}',
        '__DBG__{"l":6,"v":{"nums":[2,7],"target":9,"seen":{"2":0},"need":7}}',
        '[0,1]',
        '',
      ].join('\n'),
      stderr: '',
      timeMs: 5,
      engine: 'piston',
    });
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openRunMenu();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Debug workspace' }));
    await waitFor(() => expect(screen.getByText('3 steps')).toBeTruthy());

    // The debug run executed the instrumented program, not the raw draft.
    const debugCall = runCodeMock.mock.calls.at(-1)?.[0] as { code: string };
    expect(debugCall.code).toContain('__runnerDbg(');

    // Step forward: variable inspector follows the trace.
    expect(screen.getByText('1/3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next step (→)' }));
    expect(screen.getByText('2/3')).toBeTruthy();
    expect(screen.getByText('seen')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Last step (End)' }));
    expect(screen.getByText('3/3')).toBeTruthy();
    expect(screen.getByText('need')).toBeTruthy();

    // Program output is separated from the trace sentinels. The same value
    // also appears on the problem brief, so read it from the debug block.
    const programOutput = screen.getByText('Program output').closest('.tal-run__debug-output');
    expect(programOutput?.textContent).toContain('[0,1]');

    // Exit restores the normal Code workspace.
    fireEvent.click(screen.getByRole('button', { name: 'Exit debug mode' }));
    expect(screen.queryByLabelText('Debug trace')).toBeNull();
    expect(screen.getByRole('button', { name: 'Run code' })).toBeTruthy();
  });

  it('records a trace for an account with no Pro entitlement', async () => {
    // Debug tracing follows the `debug_trace` flag, which the Free plan holds:
    // an account without Pro still gets the workspace and the recording.
    premiumState.allowed = false;
    useTwoSumDraft();
    runCodeMock.mockResolvedValue({
      ok: true,
      exitCode: 0,
      stdout: [
        '__DBG__{"l":1,"v":{"nums":[2,7],"target":9}}',
        '__DBG__{"l":2,"v":{"nums":[2,7],"target":9,"seen":{}}}',
        '__DBG__{"l":6,"v":{"nums":[2,7],"target":9,"seen":{"2":0},"need":7}}',
        '[0,1]',
        '',
      ].join('\n'),
      stderr: '',
      timeMs: 5,
      engine: 'piston',
    });
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openRunMenu();
    expect(screen.queryByRole('menuitemradio', { name: /locked/i })).toBeNull();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Debug workspace' }));

    await waitFor(() => expect(screen.getByText('3 steps')).toBeTruthy());
    expect(screen.queryByText(/Pro feature/)).toBeNull();
  });

  it('asks for the plan instead of opening the Debug workspace when debug_trace is held', () => {
    premiumState.debugTrace = false;
    useTwoSumDraft();
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openRunMenu();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Debug workspace (locked)' }));

    expect(screen.queryByRole('button', { name: 'Exit debug mode' })).toBeNull();
    expect(runCodeMock).not.toHaveBeenCalled();
  });

  it('will not start a trace the wallet cannot cover', () => {
    tokenState.available = true;
    // Enough for a run, not for a three-token trace.
    tokenState.balance = 1;
    useTwoSumDraft();
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openRunMenu();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^Debug workspace/ }));

    expect(screen.getByTestId('run-out-of-tokens').textContent).toContain(
      'Running code costs 3 tokens, and 1 token left cannot cover it.',
    );
    expect(runCodeMock).not.toHaveBeenCalled();
  });

  it('hides the Debug workspace when the debug_trace site flag is off', () => {
    featureFlagState.debug_trace = false;
    useTwoSumDraft();
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openRunMenu();
    expect(screen.queryByRole('menuitemradio', { name: /Debug workspace/ })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Debug' })).toBeNull();
  });

  it('never offers a locked methods row, whatever the old entitlement says', () => {
    // The Run menu does not sell an alternative method separately.
    premiumState.allowed = false;
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.queryByRole('combobox', { name: /solution method/i })).toBeNull();
    expect(screen.queryByText(/Locked ·/)).toBeNull();
    expect(screen.queryByText('Alternative solutions are a Pro feature')).toBeNull();
  });

  it('prices Run for a metered account and shows nothing to an unlimited plan', () => {
    tokenState.available = true;
    tokenState.balance = 40;
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.getByRole('button', { name: 'Run code, costs 1 token' })).toBeTruthy();

    // Unlimited plans are never shown a price at all.
    tokenState.unlimited = true;
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );
    expect(screen.getByRole('button', { name: 'Run code' })).toBeTruthy();
  });

  it('offers guests sign-in for hosted runs from the Run toolbar', () => {
    codeRunAccess.allowed = false;
    codeRunAccess.needsSignIn = true;
    codeRunAccess.requestRun.mockReturnValue(false);
    try {
      render(
        <RunStudioBody
          headerProps={{} as never}
          hideHeader
          headerDensity="compact"
          narrowBody={false}
        />,
      );

      expect(screen.getByText('Sign in to use hosted code execution')).toBeTruthy();
      const run = screen.getByRole('button', {
        name: 'Run code on LinearBits, sign in to continue',
      });
      expect(run.textContent).toContain('Sign in');
      fireEvent.click(run);
      expect(codeRunAccess.requestRun).toHaveBeenCalled();
      expect(runMock).not.toHaveBeenCalled();
    } finally {
      codeRunAccess.allowed = true;
      codeRunAccess.needsSignIn = false;
      codeRunAccess.requestRun.mockReset();
      codeRunAccess.requestRun.mockReturnValue(true);
    }
  });

  it('keeps the Run page open but turns Run into the Pro prompt for a locked viewer', () => {
    codeRunAccess.allowed = false;
    codeRunAccess.requestRun.mockReturnValue(false);
    try {
      render(
        <RunStudioBody
          headerProps={{} as never}
          hideHeader
          headerDensity="compact"
          narrowBody={false}
        />,
      );

      expect(screen.getByTestId('code-run-lock').textContent).toContain(
        'Hosted code execution is included in Pro',
      );
      const run = screen.getByRole('button', { name: 'Run code, requires Pro' });
      expect(run.hasAttribute('disabled')).toBe(false);
      fireEvent.click(run);
      expect(codeRunAccess.requestRun).toHaveBeenCalled();
      expect(runMock).not.toHaveBeenCalled();
    } finally {
      codeRunAccess.allowed = true;
      codeRunAccess.requestRun.mockReset();
      codeRunAccess.requestRun.mockReturnValue(true);
    }
  });

  it('keeps free Run available when the billing plan is still loading', () => {
    tokenState.available = true;
    tokenState.prices = {};
    billingHold.unread = true;
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const run = screen.getByRole('button', { name: 'Run code' });
    expect(run.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByTestId('run-wallet-pending')).toBeNull();
  });

  it('does not price a sandbox run while the plan has not loaded', () => {
    tokenState.available = true;
    tokenState.balance = 40;
    billingHold.unread = true;
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const held = screen.getAllByRole('button', { name: /checking your plan/i });
    const run = held.find((button) => button.className.includes('tal-run__run-button'));
    expect(run).toBeTruthy();
    for (const button of held) {
      expect(button.textContent).not.toMatch(/token/i);
      expect(button.hasAttribute('disabled')).toBe(true);
    }
    fireEvent.click(run!);
    expect(runCodeMock).not.toHaveBeenCalled();
  });

  it('refuses a run the wallet cannot cover and offers Pro instead of running it', () => {
    tokenState.available = true;
    tokenState.balance = 0;
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^Run code/ }));

    expect(screen.getByTestId('run-out-of-tokens').textContent).toContain(
      'Running code costs 1 token, and you have 0 left.',
    );
    expect(screen.getByRole('button', { name: 'Become Pro' })).toBeTruthy();
    expect(runMock).not.toHaveBeenCalled();
  });

  it('answers a refused run with the wallet, not with a runner error', () => {
    tokenState.available = true;
    tokenState.balance = 0;
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    // What runCode() resolves with when the debit was refused: it never reached
    // the sandbox, so the learner's code did not fail.
    runnerState.result = {
      ok: false,
      exitCode: null,
      stdout: '',
      stderr: '',
      error: 'You are out of tokens for this month.',
      timeMs: 0,
      engine: 'piston',
      denied: {
        reason: 'insufficient',
        message: 'You are out of tokens for this month.',
        cost: 1,
        balance: 0,
        allowance: 1000,
        periodEnd: '2026-10-01T12:00:00.000Z',
      },
    };
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.getByTestId('run-out-of-tokens')).toBeTruthy();
    // Dropped rather than painted as a verdict on the learner's program.
    expect(clearMock).toHaveBeenCalled();
  });

  it('surfaces instrumentation failures instead of tracing func main', async () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openRunMenu();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Debug workspace' }));
    await waitFor(() => expect(screen.getByText('Trace failed')).toBeTruthy());
    expect(screen.getByText(/plain solution function/i)).toBeTruthy();
    expect(runCodeMock).not.toHaveBeenCalled();
  });

  it('drops a Case Lab edge preset into the Custom testcase', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Case lab' }));
    fireEvent.click(screen.getByRole('button', { name: 'Empty' }));

    const custom = screen.getByLabelText('Custom testcase input') as HTMLTextAreaElement;
    expect(custom.value).toContain('"values": []');
    expect(screen.getByRole('tab', { name: /custom/i }).getAttribute('aria-selected')).toBe('true');
  });

  it('closes Case Lab when the selected problem changes', () => {
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Case lab' }));
    expect(screen.getByRole('dialog', { name: 'Case lab' })).toBeTruthy();

    canvasState.item.id = 'another-problem';
    canvasState.item.title = 'Another Problem';
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    expect(screen.queryByRole('dialog', { name: 'Case lab' })).toBeNull();
  });

  it('records finished runs into the run history popover', async () => {
    const view = render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^run code$/i }));
    runnerState.result = {
      ok: true,
      exitCode: 0,
      stdout: '[0,1]\n',
      stderr: '',
      timeMs: 12,
      engine: 'piston',
    };
    view.rerender(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Run history' }));
    const panel = await screen.findByRole('dialog', { name: 'Run history' });
    await waitFor(() => expect(within(panel).getByText('Example 1')).toBeTruthy());
    expect(within(panel).getByText(/12ms/)).toBeTruthy();
    const historyWrite = writeStorageJson.mock.calls.find(([key]) =>
      String(key).includes('run-history'),
    );
    expect(historyWrite).toBeTruthy();
  });

  it('diffs the draft against the reference from the reference peek', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    openTools();
    fireEvent.click(screen.getByRole('button', { name: /^reference$/i }));
    fireEvent.click(screen.getByRole('tab', { name: 'Diff' }));
    expect(screen.getByText(/matches the reference line for line/i)).toBeTruthy();
  });

  describe('run console', () => {
    const renderRun = () =>
      render(
        <RunStudioBody
          headerProps={{} as never}
          hideHeader
          headerDensity="compact"
          narrowBody={false}
        />,
      );

    it('keeps the verdict readable from whichever inspector tab is open', () => {
      aiCoachState.available = true;
      try {
        renderRun();

        // The pill lives in the console head, outside the tab panel, so switching
        // tabs never costs the learner the answer to "did it pass?".
        const verdict = screen.getByRole('status');
        expect(verdict.textContent).toContain('Ready');

        fireEvent.click(screen.getByRole('tab', { name: 'Coach' }));
        expect(screen.getByRole('tab', { name: 'Coach' }).getAttribute('aria-selected')).toBe(
          'true',
        );
        expect(screen.getByRole('status').textContent).toContain('Ready');
        // One tab panel at a time — the result pane is unmounted, not just hidden.
        expect(screen.queryByText(/Run this case with/)).toBeNull();

        fireEvent.click(screen.getByRole('tab', { name: 'Result' }));
        expect(screen.getByText(/Run this case with/)).toBeTruthy();
      } finally {
        aiCoachState.available = false;
      }
    });

    it('keeps study tools when the testcase column is collapsed', () => {
      renderRun();

      fireEvent.click(screen.getByRole('button', { name: 'Collapse testcase panel' }));
      expect(screen.queryByRole('textbox', { name: /selected testcase input/i })).toBeNull();
      expect(screen.getByRole('button', { name: 'Code outline' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Enter focus mode' })).toBeTruthy();
      expect(screen.getByRole('region', { name: /testcase runner/i })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Testcases & results' }));
      expect(screen.getByRole('textbox', { name: /selected testcase input/i })).toBeTruthy();
    });

    it('keeps the verdict on the console dock while the console is collapsed', () => {
      renderRun();

      fireEvent.click(screen.getByRole('button', { name: 'Collapse testcase panel' }));
      const runner = screen.getByRole('region', { name: /testcase runner/i });
      expect(within(runner).getByRole('status').textContent).toContain('Ready');
      // No shortcut legend: the keys sit on the Run button and its menu rows.
      expect(screen.queryByRole('list', { name: 'Keyboard shortcuts' })).toBeNull();
    });

    it('collapses the input pane so a long result can use the column', () => {
      renderRun();

      expect(screen.getByRole('textbox', { name: 'Selected testcase input' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /collapse the input pane/i }));
      expect(screen.queryByRole('textbox', { name: 'Selected testcase input' })).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /expand the input pane/i }));
      expect(screen.getByRole('textbox', { name: 'Selected testcase input' })).toBeTruthy();
    });

    it('spotlights the traced line in the editor when the tab is opened directly', async () => {
      useTwoSumDraft();
      runCodeMock.mockResolvedValue({
        ok: true,
        exitCode: 0,
        stdout: ['__DBG__{"l":2,"v":{"seen":{}}}', '[0,1]', ''].join('\n'),
        stderr: '',
        timeMs: 5,
        engine: 'piston',
      });
      renderRun();

      // Opening the Debug tab is a second way into the trace — the editor has to
      // follow the step from there too, not only from the Debug workspace.
      fireEvent.click(screen.getByRole('tab', { name: 'Debug' }));
      fireEvent.click(screen.getByRole('button', { name: /record every step/i }));

      await waitFor(() =>
        expect(screen.getByTestId('editor').getAttribute('data-decorations')).toContain(
          'cm-run-debug-line',
        ),
      );
    });

    it('shows the trace beside the testcases instead of replacing them', async () => {
      useTwoSumDraft();
      renderRun();

      openRunMenu();
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'Debug workspace' }));

      // Debug used to take over the whole second column; now it is a tab, and
      // entering it selects that tab while the testcases stay in view.
      await waitFor(() =>
        expect(screen.getByRole('tab', { name: 'Debug' }).getAttribute('aria-selected')).toBe(
          'true',
        ),
      );
      expect(screen.getByRole('region', { name: /testcase runner/i })).toBeTruthy();
      expect(screen.getByRole('tablist', { name: 'Input testcases' })).toBeTruthy();
    });
  });

  describe('locked viewers', () => {
    const renderRun = () =>
      render(
        <RunStudioBody
          headerProps={{} as never}
          hideHeader
          headerDensity="compact"
          narrowBody={false}
        />,
      );

    beforeEach(() => {
      accessState.current = { state: 'locked', reason: 'sign-in' };
    });

    it('replaces the complete runner with the item wall', () => {
      renderRun();

      expect(screen.getByTestId('run-studio-locked')).toBeTruthy();
      expect(screen.getByTestId('practice-locked-notice').textContent).toContain('Run');
      expect(screen.queryByRole('button', { name: /^run code$/i })).toBeNull();
      expect(screen.queryByRole('textbox', { name: 'Code editor' })).toBeNull();
      expect(runMock).not.toHaveBeenCalled();
      expect(runCodeMock).not.toHaveBeenCalled();
      expect(persistenceMocks.recordRunPassed).not.toHaveBeenCalled();
    });

    it('keeps a direct puzzle deep link behind the same wall', () => {
      window.history.replaceState({}, '', '/learn/studio?item=two-sum&tab=run&drill=puzzle');
      renderRun();

      expect(screen.queryByTestId('run-puzzle-stage')).toBeNull();
      expect(screen.getByTestId('run-studio-locked')).toBeTruthy();
      expect(screen.queryByRole('textbox', { name: 'Code editor' })).toBeNull();
    });

    it('shows readable editor with Pro-locked Run button for read-tier Pro preview', () => {
      accessState.current = { state: 'locked', read: true, reason: 'plan' };
      renderRun();

      expect(screen.queryByTestId('run-studio-locked')).toBeNull();
      expect(screen.getByRole('textbox', { name: 'Code editor' })).toBeTruthy();
      const runBtn = screen.getByRole('button', { name: /run code, requires pro/i });
      expect(runBtn).toBeTruthy();
      expect(runBtn.textContent).toContain('Pro');
      fireEvent.click(runBtn);
      expect(screen.getByTestId('practice-locked-notice')).toBeTruthy();
      expect(runMock).not.toHaveBeenCalled();
      expect(runCodeMock).not.toHaveBeenCalled();
    });

    it('marks every Pro-held control on a read-tier preview with the small lock, keeping glyphs and clicks', () => {
      accessState.current = { state: 'locked', read: true, reason: 'plan' };
      codeStudioState.reference = '';
      renderRun();

      const run = screen.getByRole('button', { name: /run code, requires pro/i });
      expect(run.querySelector('svg.lucide-play')).not.toBeNull();
      expect(run.querySelector('[data-pro-lock="lock"]')).not.toBeNull();

      const dock = screen.getByRole('toolbar', { name: 'Code studio actions' });
      const peek = within(dock).getByRole('button', { name: 'Quick peek solution (locked)' });
      expect(peek.hasAttribute('disabled')).toBe(false);
      expect(peek.querySelector('svg.lucide-book-open')).not.toBeNull();
      expect(peek.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
      fireEvent.click(peek);
      expect(screen.getByTestId('practice-locked-notice')).toBeTruthy();

      openRunMenu();
      for (const name of ['Debug workspace (locked)', 'Guided typing workspace (locked)']) {
        const row = screen.getByRole('menuitemradio', { name });
        expect(row.querySelector('[data-pro-lock="lock"]'), name).not.toBeNull();
      }
    });

    it('populates a complete runnable function skeleton by default on read-tier preview when server reference is withheld', () => {
      accessState.current = { state: 'locked', read: true, reason: 'plan' };
      canvasState.item.id = 'three-sum-core';
      canvasState.item.title = '3Sum';
      codeStudioState.reference = '';
      codeStudioState.code = { ...codeStudioState.code, text: '' };
      renderRun();

      const editor = screen.getByRole('textbox', { name: 'Code editor' }) as HTMLTextAreaElement;
      expect(editor.value).toContain('func threeSum');
      expect(editor.value).toContain('// TODO: implement threeSum');
      expect(editor.value).toContain('return result');
      expect(screen.queryByText('Starter unavailable')).toBeNull();
    });
  });

  it('keeps study tools and settings on the rail and code actions in the bar', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    const rail = screen.getByRole('toolbar', { name: 'Code studio actions' });
    expect(within(rail).getByRole('button', { name: 'Quick peek solution' })).toBeTruthy();
    expect(within(rail).getByRole('group', { name: 'Study tools' })).toBeTruthy();
    expect(within(rail).getByRole('button', { name: 'Editor settings' })).toBeTruthy();

    const bar = screen.getByRole('toolbar', { name: 'Run controls' });
    for (const name of ['Format code', 'Reset to starter code', 'Enter focus mode', 'Run code']) {
      expect(within(bar).getByRole('button', { name }), name).toBeTruthy();
    }
  });

  it('runs a command from the palette, by keyboard alone', async () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Code editor' }), { key: 'F1' });
    const search = screen.getByRole('combobox', { name: 'Search run commands' });
    fireEvent.change(search, { target: { value: 'harness' } });
    fireEvent.keyDown(search, { key: 'Enter' });

    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Generated harness' })).toBeTruthy(),
    );
    expect(screen.queryByRole('dialog', { name: 'Run commands' })).toBeNull();
  });

  it('runs a course program with the original stdin transcript', () => {
    const stdin = '4\nkai 30\nada 45\nbo 30\nzed 12\n';
    canvasState.item.id = 'ext-go-leaderboard';
    canvasState.inputId = 'example';
    Object.assign(canvasState.plugin.inputs[0]!, { id: 'example', value: stdin });
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^run code$/i }));
    expect(runMock).toHaveBeenCalledWith(expect.objectContaining({ stdin }));
  });

  it('keeps an input as a testcase of the learner’s own', () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add testcase' }));
    expect(screen.getByRole('tab', { name: /^My case 1/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    const input = screen.getByRole('textbox', { name: 'Custom testcase input' });
    fireEvent.change(input, { target: { value: '{"nums":[1,1],"target":2}' } });
    fireEvent.click(screen.getByRole('button', { name: /^run code$/i }));
    expect(runMock).toHaveBeenCalledWith(
      expect.objectContaining({ stdin: '{"nums":[1,1],"target":2}' }),
    );
  });

  it('asks before Reset replaces a long draft', async () => {
    render(
      <RunStudioBody
        headerProps={{} as never}
        hideHeader
        headerDensity="compact"
        narrowBody={false}
      />,
    );
    const longDraft = 'package main\n\nfunc solve() int {\n\tx := 1\n\treturn x\n}';
    fireEvent.change(await screen.findByTestId('editor'), { target: { value: longDraft } });
    const confirmSpy = vi.fn(() => false);
    vi.stubGlobal('confirm', confirmSpy);
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Reset to starter code' }));
      expect(confirmSpy).toHaveBeenCalledWith('The starter replaces the code in your editor.');
      await act(async () => {});
      expect((screen.getByTestId('editor') as HTMLTextAreaElement).value).toBe(longDraft);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  describe('assemble puzzle workspace', () => {
    afterEach(() => {
      puzzleState.hasReassemble = true;
    });

    it('enters the puzzle from the run menu and keeps the testcases in view', () => {
      render(
        <RunStudioBody
          headerProps={{} as never}
          hideHeader
          headerDensity="compact"
          narrowBody={false}
        />,
      );

      openRunMenu();
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'Assemble puzzle workspace' }));

      expect(screen.getByTestId('run-puzzle-stage').textContent).toContain('blocks');
      expect(screen.queryByRole('textbox', { name: 'Code editor' })).toBeNull();
      expect(screen.getByRole('region', { name: /testcase runner/i })).toBeTruthy();
      // The chip is the way back, and it says which workspace it is leaving.
      expect(
        screen.getByRole('button', { name: /leave puzzle and return to the code workspace/i }),
      ).toBeTruthy();
    });

    it('opens straight onto the chosen drill', () => {
      render(
        <RunStudioBody
          headerProps={{} as never}
          hideHeader
          headerDensity="compact"
          narrowBody={false}
        />,
      );

      openRunMenu();
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'Fill blanks puzzle' }));

      expect(screen.getByTestId('run-puzzle-stage').textContent).toContain('blanks');
      expect(writeStorageJson).toHaveBeenCalledWith(STORAGE_KEYS.RUN_PUZZLE_DRILL, 'blanks');
    });

    it('offers no puzzle when the source cannot be cut into pieces', () => {
      puzzleState.hasReassemble = false;
      render(
        <RunStudioBody
          headerProps={{} as never}
          hideHeader
          headerDensity="compact"
          narrowBody={false}
        />,
      );

      openRunMenu();
      expect(screen.queryByRole('menuitemradio', { name: /assemble puzzle/i })).toBeNull();
      expect(screen.queryByRole('menuitemradio', { name: /fill blanks/i })).toBeNull();
      // The workspaces that do not depend on puzzle pieces are still offered.
      expect(screen.getByRole('menuitemradio', { name: 'Code workspace' })).toBeTruthy();
    });
  });
});
