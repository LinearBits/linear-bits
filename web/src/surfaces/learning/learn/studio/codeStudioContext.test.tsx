/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Frame, ProblemPlugin } from '@/core';
import type { Item } from '@/content';
import { useWorkspaceNavigation, WorkspaceProvider } from '@/store/workspace';
import { CanvasStaticProvider, CanvasFrameProvider } from '@/surfaces/collaboration/canvas';
import { recordAttempt, resetProgress } from '@/store/persistence';
import { flushPersistedDraftWritesForTests } from '@/store/persistence/draftPersistence';
import type { CodeStudioPhase } from '@/store/user-prefs';
import { CodeStudioBody, CodeStudioProvider, SharedCodeStudioProvider } from './CodeStudio';
import { RecallPane } from './components/RecallPane';
import {
  useCodeStudioClockLabel,
  useCodeStudioContent,
  useCodeStudioDraft,
  useCodeStudioEditor,
  useCodeStudioPhase,
} from './hooks/useCodeStudio';

const recallAttempt = vi.hoisted(() => ({ invalidate: vi.fn() }));
const accessGate = vi.hoisted(() => ({
  value: { state: 'open' } as
    | { state: 'open' }
    | { state: 'resolving' }
    | { state: 'locked'; reason: 'plan'; read?: boolean },
}));

vi.mock('@/store/study/runRecallAttempt', () => ({
  invalidateRunRecallAttempt: recallAttempt.invalidate,
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return {
    ...actual,
    useCatalogItemAccess: () => accessGate.value,
  };
});

const ctxProblem = vi.hoisted(() => ({
  id: 'ctx-test',
  title: 'Context test',
  difficulty: 'easy',
  tags: [],
  quiz: [],
  solutions: [
    {
      language: 'javascript',
      file: 'solution.js',
      code: 'function solve() { return 42; }',
      role: 'primary',
      isPrimary: true,
    },
  ],
}));

vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: vi.fn().mockResolvedValue(ctxProblem),
  pullContentProblemResult: vi.fn().mockResolvedValue({ ok: true, status: 200, data: ctxProblem }),
  invalidateContentProblem: vi.fn(),
}));

vi.mock('@/lib/run/verifiedLanguages', () => ({
  filterRunnerVerifiedVariants: (_problemId: string, variants: unknown[]) => variants,
  runnerVariantSupportReady: () => Promise.resolve(),
}));

const sourceGate = vi.hoisted(() => ({
  status: 'available' as 'available' | 'unavailable' | 'unknown',
}));
vi.mock('@/lib/run/problemSourceAvailability', () => ({
  getProblemSourceAvailability: () => sourceGate.status,
  resolveProblemSourceAvailability: async () => sourceGate.status === 'available',
  prefetchProblemSourceAvailability: vi.fn(),
  problemSourceLookupId: (item: { id: string; pluginId?: string }) =>
    item.pluginId?.trim() || item.id.trim(),
}));

const stubPlugin = {
  meta: { id: 'ctx-test', title: 'Ctx Test' },
  tabs: [],
  wires: {},
  inputs: [{ id: 'a', label: 'Example 1', value: {} }],
  record: () => [{ move: { type: 'INIT', caption: 'Start' }, state: {} }],
  View: () => null,
  code: { text: 'function solve() { return 42; }', lang: 'javascript' },
  quiz: [{ q: 'Pick one', choices: [{ label: 'A', correct: true }], explain: 'Because.' }],
} as unknown as ProblemPlugin<any, any>;

const stubItem: Item = {
  id: 'ctx-test',
  kind: 'problem',
  title: 'Context test',
  difficulty: 'Easy',
  tags: [],
  status: 'todo',
  prereqs: [],
  courseId: '',
  topicId: '',
  curriculumRole: 'practice',
  requiredForCompletion: true,
  skillIds: ['test'],
  learningObjectives: ['Solve it.'],
  contentVersion: 'v1',
  locked: false,
};

const stubPlayer = {
  index: 0,
  total: 1,
  isPlaying: false,
  next: () => {},
  prev: () => {},
  reset: () => {},
  togglePlay: () => {},
  goTo: () => {},
  speed: 1,
  setSpeed: () => {},
  loopStart: null,
  loopEnd: null,
  setLoopStart: () => {},
  setLoopEnd: () => {},
  clearLoop: () => {},
  breakpoints: new Set<number>(),
  toggleBreakpoint: () => {},
  bookmarks: new Map<number, string>(),
  setBookmark: () => {},
  removeBookmark: () => {},
  reversed: false,
  toggleReverse: () => {},
};

const stubFrame: Frame<any> = {
  move: { type: 'INIT', note: 'start', caption: 'Start' },
  state: {},
};

const providerProps = { phaseLock: undefined as CodeStudioPhase | undefined };

function NavigationNoticeProbe() {
  const { problemSourceNotice } = useWorkspaceNavigation();
  return <output data-testid="problem-source-notice">{problemSourceNotice?.itemTitle}</output>;
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider>
      <NavigationNoticeProbe />
      <CanvasStaticProvider
        value={{
          plugin: stubPlugin,
          item: stubItem,
          inputId: 'a',
          setInputId: () => {},
          customInput: null,
          setCustomInput: () => {},
          inputFrameCounts: new Map(),
          selectedNode: null,
          setSelectedNode: () => {},
        }}
      >
        <CanvasFrameProvider
          value={{
            frames: [stubFrame],
            player: stubPlayer,
            frame: stubFrame,
            changedKeys: [],
          }}
        >
          <CodeStudioProvider
            {...(providerProps.phaseLock ? { phaseLock: providerProps.phaseLock } : {})}
          >
            {children}
          </CodeStudioProvider>
        </CanvasFrameProvider>
      </CanvasStaticProvider>
    </WorkspaceProvider>
  );
}

async function renderStudioHook<Result>(callback: () => Result) {
  const rendered = renderHook(callback, { wrapper });
  // The problem payload lands through the query layer, which paints on the next task.
  await waitFor(() => expect(rendered.result.current).not.toBeNull());
  return rendered;
}

describe('CodeStudio context slices', () => {
  beforeEach(() => {
    sourceGate.status = 'available';
    accessGate.value = { state: 'open' };
    recallAttempt.invalidate.mockReset();
  });

  it('invalidates the exact Run attempt when the reference is visible or copied', async () => {
    const { result } = await renderStudioHook(() => ({
      content: useCodeStudioContent(),
      editor: useCodeStudioEditor(),
    }));

    await waitFor(() =>
      expect(recallAttempt.invalidate).toHaveBeenCalledWith(
        'ctx-test',
        'javascript:solution.js',
        'code-studio-reference',
      ),
    );
    recallAttempt.invalidate.mockClear();
    await act(async () => result.current.editor.copyRef());
    expect(recallAttempt.invalidate).toHaveBeenCalledWith(
      'ctx-test',
      'javascript:solution.js',
      'code-studio-copy',
    );
  });

  it('content slice exposes reference and variants', async () => {
    const { result } = await renderStudioHook(() => useCodeStudioContent());
    expect(result.current.reference).toContain('return 42');
    expect(result.current.variants.length).toBeGreaterThan(0);
  });

  it('phase slice exposes only Structure and Recall', async () => {
    const { result } = await renderStudioHook(() => useCodeStudioPhase());
    expect(result.current.phaseSeq).toEqual(['recall']);
    expect('hasQuiz' in result.current).toBe(false);
  });

  it('draft slice exposes draft string', async () => {
    const { result } = await renderStudioHook(() => useCodeStudioDraft());
    expect(typeof result.current.draft).toBe('string');
    expect(typeof result.current.score).toBe('number');
  });

  it('editor slice exposes editor prefs', async () => {
    const { result } = await renderStudioHook(() => useCodeStudioEditor());
    expect(typeof result.current.editorPrefs.vim).toBe('boolean');
    expect(typeof result.current.copyRef).toBe('function');
    expect(result.current.draftViewRef.current).toBeNull();
    expect(result.current.formatBothRef.current).toBeNull();
    expect(result.current.foldBothRef.current).toBeNull();
  });

  it('keeps the problem page mounted while practice code is still resolving', async () => {
    sourceGate.status = 'unknown';
    render(
      <WorkspaceProvider>
        <CanvasStaticProvider
          value={{
            plugin: stubPlugin,
            item: stubItem,
            inputId: 'a',
            setInputId: () => {},
            customInput: null,
            setCustomInput: () => {},
            inputFrameCounts: new Map(),
            selectedNode: null,
            setSelectedNode: () => {},
          }}
        >
          <CodeStudioProvider keepPage>
            <span>studio child</span>
          </CodeStudioProvider>
        </CanvasStaticProvider>
      </WorkspaceProvider>,
    );

    expect(screen.getByText('studio child')).toBeTruthy();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('studio child')).toBeTruthy();
    expect(screen.queryByText(/Preparing practice/)).toBeNull();
  });

  it('still leaves the studio when the problem has no source, even while the page is kept during load', async () => {
    sourceGate.status = 'unavailable';
    render(
      <WorkspaceProvider>
        <NavigationNoticeProbe />
        <CanvasStaticProvider
          value={{
            plugin: stubPlugin,
            item: stubItem,
            inputId: 'a',
            setInputId: () => {},
            customInput: null,
            setCustomInput: () => {},
            inputFrameCounts: new Map(),
            selectedNode: null,
            setSelectedNode: () => {},
          }}
        >
          <CodeStudioProvider keepPage>
            <span>studio child</span>
          </CodeStudioProvider>
        </CanvasStaticProvider>
      </WorkspaceProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('problem-source-notice').textContent).toBe('Context test'),
    );
    expect(screen.queryByText('studio child')).toBeNull();
  });

  it('removes the studio surface and reports a missing source instead of rendering it', async () => {
    sourceGate.status = 'unavailable';
    render(<span>studio child</span>, { wrapper });

    await waitFor(() =>
      expect(screen.getByTestId('problem-source-notice').textContent).toBe('Context test'),
    );
    expect(screen.queryByText('studio child')).toBeNull();
    expect(screen.queryByText('No source for this problem.')).toBeNull();
  });

  it('keeps a verified problem open when practice code fails to load', async () => {
    const { pullContentProblemResult } = await import('@/platform/api/contentApi');
    vi.mocked(pullContentProblemResult).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ...ctxProblem, solutions: [] },
    });

    render(<span>studio child</span>, { wrapper });

    await waitFor(() => expect(screen.getByText(/Practice code couldn’t load/)).toBeTruthy());
    expect(screen.getByTestId('problem-source-notice').textContent).toBe('');
    expect(screen.queryByText('studio child')).toBeNull();
  });

  it('uses the catalog item query on the first read while runner support resolves', async () => {
    sourceGate.status = 'unknown';
    stubItem.id = 'imported-twin';
    stubItem.pluginId = 'ctx-test';
    const { pullContentProblemResult } = await import('@/platform/api/contentApi');
    vi.mocked(pullContentProblemResult).mockClear();

    try {
      render(<span>studio child</span>, { wrapper });
      await waitFor(() =>
        expect(pullContentProblemResult).toHaveBeenCalledWith('ctx-test', 'imported-twin'),
      );
    } finally {
      sourceGate.status = 'available';
      stubItem.id = 'ctx-test';
      delete stubItem.pluginId;
    }
  });

  it('keeps a locked verified problem on the studio instead of saying it is not ready', async () => {
    stubItem.locked = true;
    accessGate.value = { state: 'locked', reason: 'plan', read: true };
    const { pullContentProblemResult } = await import('@/platform/api/contentApi');
    vi.mocked(pullContentProblemResult).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ...ctxProblem, solutions: [] },
    });

    try {
      render(<span>studio child</span>, { wrapper });

      await waitFor(() => expect(screen.getByText('studio child')).toBeTruthy());
      expect(screen.getByTestId('problem-source-notice').textContent).toBe('');
      expect(screen.queryByText(/Practice code couldn’t load/)).toBeNull();
    } finally {
      stubItem.locked = false;
      accessGate.value = { state: 'open' };
    }
  });

  it('shows retry when an entitled viewer has a stale locked catalog row', async () => {
    stubItem.locked = true;
    const { pullContentProblemResult } = await import('@/platform/api/contentApi');
    vi.mocked(pullContentProblemResult).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ...ctxProblem, solutions: [] },
    });

    try {
      render(<span>studio child</span>, { wrapper });

      await waitFor(() => expect(screen.getByText(/Practice code couldn’t load/)).toBeTruthy());
      expect(screen.getByTestId('problem-source-notice').textContent).toBe('');
      expect(screen.queryByText('studio child')).toBeNull();
    } finally {
      stubItem.locked = false;
    }
  });
});

function renderKept(children: ReactNode) {
  return render(
    <WorkspaceProvider>
      <CanvasStaticProvider
        value={{
          plugin: stubPlugin,
          item: stubItem,
          inputId: 'a',
          setInputId: () => {},
          customInput: null,
          setCustomInput: () => {},
          inputFrameCounts: new Map(),
          selectedNode: null,
          setSelectedNode: () => {},
        }}
      >
        <CodeStudioProvider keepPage>{children}</CodeStudioProvider>
      </CanvasStaticProvider>
    </WorkspaceProvider>,
  );
}

// `keepPage` keeps the two columns up instead of withholding them, so the panes
// themselves have to say what the missing solution is: still on its way, or
// failed. Reading either as "this problem has no solution" is the false claim.
describe('CodeStudio panes under keepPage while the solution loads or fails', () => {
  beforeEach(() => {
    sourceGate.status = 'available';
    accessGate.value = { state: 'open' };
  });

  const pullMock = async () => {
    const { pullContentProblemResult } = await import('@/platform/api/contentApi');
    return vi.mocked(pullContentProblemResult);
  };
  const offline = { ok: false as const, status: 0, error: 'offline' };

  it('says the solution is loading instead of claiming there is none', async () => {
    (await pullMock()).mockReturnValueOnce(new Promise<never>(() => {}));
    renderKept(<RecallPane />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText(/Preparing practice/)).toBeTruthy();
    expect(screen.queryByText('No source')).toBeNull();
  });

  it('tells the learner the content service is unreachable and lets them retry', async () => {
    const pull = await pullMock();
    pull.mockResolvedValueOnce(offline);
    renderKept(<RecallPane />);

    await waitFor(() => expect(screen.getByText(/Practice code couldn’t load/)).toBeTruthy());
    expect(screen.queryByText('No source')).toBeNull();
    expect(screen.queryByText('This problem has no solution to recall.')).toBeNull();

    // Try again re-reads the solution: the pane goes back to loading.
    pull.mockReturnValueOnce(new Promise<never>(() => {}));
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => expect(pull).toHaveBeenCalledTimes(2));
    expect(screen.getByText(/Preparing practice/)).toBeTruthy();
    expect(screen.queryByText(/Practice code couldn’t load/)).toBeNull();
  });

  it('gives the code panel the same states instead of an empty editor', async () => {
    const pull = await pullMock();
    pull.mockReturnValueOnce(new Promise<never>(() => {}));
    const view = renderKept(<CodeStudioBody />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/Preparing practice/)).toBeTruthy();
    view.unmount();

    pull.mockResolvedValueOnce(offline);
    renderKept(<CodeStudioBody />);
    await waitFor(() => expect(screen.getByText(/Practice code couldn’t load/)).toBeTruthy());
    expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy();
  });

  it('does not call a read-tier locked problem offline: its panes keep their own lock states', async () => {
    accessGate.value = { state: 'locked', reason: 'plan', read: true };
    (await pullMock()).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ...ctxProblem, solutions: [] },
    });
    renderKept(<RecallPane />);

    await waitFor(() => expect(screen.queryByText(/Preparing practice/)).toBeNull());
    expect(screen.queryByText(/Practice code couldn’t load/)).toBeNull();
    expect(screen.getByText('No source')).toBeTruthy();
  });
});

describe('CodeStudio content slice identity', () => {
  beforeEach(() => {
    sourceGate.status = 'available';
    accessGate.value = { state: 'open' };
    resetProgress();
  });

  it('stays the same object across recall keystrokes and other problems’ progress', async () => {
    const { result } = await renderStudioHook(() => ({
      content: useCodeStudioContent(),
      draft: useCodeStudioDraft(),
    }));
    await waitFor(() => expect(result.current.content.reference).toContain('return 42'));
    const before = result.current.content;

    await act(async () => {
      result.current.draft.persistDraft('function solve() {');
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });
    expect(result.current.draft.draft).toBe('function solve() {');
    expect(result.current.content).toBe(before);

    act(() => recordAttempt('some-other-problem', true));
    expect(result.current.content).toBe(before);
  });

  it('exposes this problem’s streak and follows its writes', async () => {
    const { result } = await renderStudioHook(() => useCodeStudioContent());
    await waitFor(() => expect(result.current.reference).toContain('return 42'));
    expect(result.current.streak).toBe(0);

    act(() => recordAttempt('ctx-test', true));
    expect(result.current.streak).toBe(1);
  });
});

describe('CodeStudio shared provider', () => {
  beforeEach(() => {
    sourceGate.status = 'available';
    accessGate.value = { state: 'open' };
  });

  // The problem stage keeps the Understand book mounted under the Run canvas.
  // Each surface used to start its own provider, so a method picked in one was
  // not the one the other showed.
  it('hands side-by-side keepPage surfaces one studio state instead of one each', async () => {
    const seen: Record<string, ReturnType<typeof useCodeStudioContent>> = {};
    const drafts: Record<string, ReturnType<typeof useCodeStudioDraft>> = {};
    function Probe({ name }: { name: string }) {
      seen[name] = useCodeStudioContent();
      drafts[name] = useCodeStudioDraft();
      return null;
    }
    render(
      <WorkspaceProvider>
        <CanvasStaticProvider
          value={{
            plugin: stubPlugin,
            item: stubItem,
            inputId: 'a',
            setInputId: () => {},
            customInput: null,
            setCustomInput: () => {},
            inputFrameCounts: new Map(),
            selectedNode: null,
            setSelectedNode: () => {},
          }}
        >
          <SharedCodeStudioProvider item={stubItem}>
            <CodeStudioProvider keepPage>
              <Probe name="book" />
            </CodeStudioProvider>
            <CodeStudioProvider keepPage>
              <Probe name="canvas" />
            </CodeStudioProvider>
            <CodeStudioProvider keepPage phaseLock="recall">
              <Probe name="locked" />
            </CodeStudioProvider>
            {/* Play mode and the Build/Code panels mount a plain provider. */}
            <CodeStudioProvider>
              <Probe name="own" />
            </CodeStudioProvider>
          </SharedCodeStudioProvider>
        </CanvasStaticProvider>
      </WorkspaceProvider>,
    );

    await waitFor(() => expect(seen.book?.reference).toContain('return 42'));
    expect(seen.canvas).toBe(seen.book);
    // A phase-locked panel, and a provider without `keepPage`, keep their own.
    expect(seen.locked).not.toBe(seen.book);
    await waitFor(() => expect(seen.own?.reference).toContain('return 42'));
    expect(seen.own).not.toBe(seen.book);
    expect(drafts.own!.persistDraft).not.toBe(drafts.book!.persistDraft);

    await act(async () => {
      drafts.canvas!.persistDraft('function solve() {');
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });
    expect(drafts.book!.draft).toBe('function solve() {');
  });
});

describe('CodeStudio recall clock', () => {
  beforeEach(() => {
    sourceGate.status = 'available';
    accessGate.value = { state: 'open' };
  });

  it('ticks its own slice without re-rendering the draft, phase, content or editor consumers', async () => {
    const renders = { slices: 0, clock: 0 };
    const seen = { draft: null as ReturnType<typeof useCodeStudioDraft> | null, label: '' };
    function SliceProbe() {
      useCodeStudioContent();
      useCodeStudioPhase();
      useCodeStudioEditor();
      seen.draft = useCodeStudioDraft();
      renders.slices += 1;
      return null;
    }
    function ClockProbe() {
      seen.label = useCodeStudioClockLabel();
      renders.clock += 1;
      return null;
    }
    render(
      <>
        <SliceProbe />
        <ClockProbe />
      </>,
      { wrapper },
    );
    await waitFor(() => expect(seen.draft).not.toBeNull());

    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      act(() => seen.draft!.setTimerRunning(true));
      const draftBefore = seen.draft;
      const slicesBefore = renders.slices;
      const clockBefore = renders.clock;

      for (let tick = 0; tick < 3; tick++) act(() => vi.advanceTimersByTime(1_000));

      expect(seen.label).toBe('00:03');
      expect(renders.clock).toBe(clockBefore + 3);
      expect(renders.slices).toBe(slicesBefore);
      expect(seen.draft).toBe(draftBefore);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('CodeStudio draft across loading and phases', () => {
  beforeEach(() => {
    sourceGate.status = 'available';
    accessGate.value = { state: 'open' };
    providerProps.phaseLock = undefined;
    flushPersistedDraftWritesForTests();
    window.localStorage.clear();
  });

  it('scores the draft while the provider still sits on Structure', async () => {
    providerProps.phaseLock = 'reassemble';
    const { result } = await renderStudioHook(() => ({
      content: useCodeStudioContent(),
      phase: useCodeStudioPhase(),
      draft: useCodeStudioDraft(),
    }));
    await waitFor(() => expect(result.current.content.reference).toContain('return 42'));
    act(() => result.current.draft.persistDraft('function solve() { return 42; }'));
    await waitFor(() => expect(result.current.draft.score).toBeGreaterThan(0));
    expect(result.current.phase.phase).toBe('reassemble');
  });
});
