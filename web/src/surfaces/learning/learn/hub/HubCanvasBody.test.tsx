// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { act, cleanup, render as rtlRender, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import type { Item } from '@/content';
import type { CatalogItemAccessState } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import type { HubCanvasBodyProps } from './HubCanvasContext';

const mocks = vi.hoisted(() => ({
  access: { state: 'open' } as CatalogItemAccessState,
  prefetchStudioItem: vi.fn(),
  studioProblemCanvas: vi.fn(
    (_props: {
      onLayoutReady?: (() => void) | undefined;
      onStageChange?: ((stage: string) => void) | undefined;
    }) => null,
  ),
  prefetchLearnDashboard: vi.fn(async () => ({
    LearnDashboard: () => <div data-testid="learn-dashboard" />,
  })),
  studioProblemBookImport: vi.fn(async () => ({
    StudioProblemProviders: ({ children }: { children: ReactNode }) => <>{children}</>,
    StudioProblemBook: () => (
      <div data-testid="problem-studio-book">
        <button tabIndex={0} type="button" className="snippet-run-float">
          Open Run workspace
        </button>
      </div>
    ),
  })),
  useProblemBrief: vi.fn((_item: unknown, _inputs: readonly unknown[]) => ({
    brief: undefined,
    retry: () => {},
  })),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async () => {
  const actual = await vi.importActual<
    typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')
  >('@/surfaces/learning/learn/premium/CatalogItemGate');
  return { ...actual, useCatalogItemAccess: () => mocks.access };
});

vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', () => ({
  PracticeLockedNotice: ({ drill }: { drill?: string }) => (
    <div data-testid="practice-locked">{drill}</div>
  ),
}));

// Keeps the checkpoint surface (and the dashboard chunk behind it) out of the run.
vi.mock('@/surfaces/learning/learn/studio/prefetchStudioSurfaces', () => {
  const React = require('react') as typeof import('react');
  return {
    checkpointSurfaceImport: async () => ({
      CheckpointSurface: () => <div data-testid="checkpoint-surface" />,
    }),
    lessonSurfaceImport: async () => ({ LessonSurface: () => null }),
    studioProblemCanvasImport: async () => ({
      StudioProblemCanvas: ({
        onLayoutReady,
        onStageChange,
      }: {
        onLayoutReady?: () => void;
        onStageChange?: (stage: string) => void;
      }) => {
        React.useEffect(() => {
          onLayoutReady?.();
        }, [onLayoutReady]);
        mocks.studioProblemCanvas({ onLayoutReady, onStageChange });
        return React.createElement('div', { 'data-testid': 'problem-studio-canvas' });
      },
    }),
    prefetchRunStage: () => {},
    prefetchStudioItem: mocks.prefetchStudioItem,
    studioProblemBookImport: () => mocks.studioProblemBookImport(),
  };
});

vi.mock('@/shell/prefetchHubChunks', async () => {
  const { lazy } = await import('react');
  return {
    LearnDashboard: lazy(() =>
      mocks.prefetchLearnDashboard().then((m) => ({ default: m.LearnDashboard })),
    ),
    PlansSurface: () => null,
    StudioGallery: () => null,
    prefetchPlansSurface: async () => ({}),
  };
});

vi.mock('@/surfaces/learning/sync/useProblemBrief', () => ({
  useProblemBrief: mocks.useProblemBrief,
}));

const { CheckpointBranch, HubCanvasBody } = await import('./HubCanvasBody');
const { HubCanvasBodyProvider } = await import('./HubCanvasContext');

const item = {
  id: 'arrays-checkpoint',
  kind: 'quiz',
  title: 'Arrays checkpoint',
  tags: [],
  status: 'todo',
  prereqs: [],
} as unknown as Item;

afterEach(() => {
  cleanup();
  testRuntime.dispose();
  testRuntime = createTestRuntime();
  mocks.access = { state: 'open' };
  mocks.prefetchStudioItem.mockClear();
  mocks.studioProblemCanvas.mockClear();
});

describe('checkpoint branch', () => {
  it('renders the checkpoint for a viewer who may practise', async () => {
    render(<CheckpointBranch item={item} />);

    expect(await screen.findByTestId('checkpoint-surface')).toBeTruthy();
    expect(screen.queryByTestId('practice-locked')).toBeNull();
  });

  // Checkpoints are server-graded and mint certificates: unlike a problem,
  // there is no locked form of one to show instead.
  it('walls a locked viewer instead of letting the checkpoint render', async () => {
    mocks.access = { state: 'locked', reason: 'sign-in' };
    render(<CheckpointBranch item={item} />);

    expect(await screen.findByTestId('practice-locked')).toBeTruthy();
    expect(screen.queryByTestId('checkpoint-surface')).toBeNull();
  });
});

describe('dashboard page', () => {
  // The dashboard is a lazy chunk so problem and lesson deep links never load it.
  it('loads the dashboard through the shared hub prefetch only when it is the page', async () => {
    const value = { item, problemFocused: false } as unknown as HubCanvasBodyProps;
    const view = render(
      <HubCanvasBodyProvider value={value}>
        <HubCanvasBody pageId="quiz" />
      </HubCanvasBodyProvider>,
    );
    expect(mocks.prefetchLearnDashboard).not.toHaveBeenCalled();

    view.rerender(
      <HubCanvasBodyProvider value={value}>
        <HubCanvasBody pageId="dashboard" />
      </HubCanvasBodyProvider>,
    );

    expect(await screen.findByTestId('learn-dashboard')).toBeTruthy();
    expect(mocks.prefetchLearnDashboard).toHaveBeenCalledTimes(1);
  });
});

describe('hub body prefetch', () => {
  const lesson = {
    id: 'arrays-fixed-window',
    kind: 'reading',
    title: 'Fixed window',
    tags: [],
    status: 'todo',
    prereqs: [],
  } as unknown as Item;

  function renderPage(pageId: 'lesson' | 'quiz' | 'problem', page: Item) {
    const value = {
      item: page,
      problemFocused: true,
      pluginLoading: pageId === 'problem',
    } as unknown as HubCanvasBodyProps;
    return (
      <HubCanvasBodyProvider value={value}>
        <HubCanvasBody pageId={pageId} />
      </HubCanvasBodyProvider>
    );
  }

  it.each([
    ['lesson', lesson],
    ['quiz', item],
  ] as const)('warms the %s body once it commits, not on every render', (pageId, page) => {
    const view = render(renderPage(pageId, page));
    expect(mocks.prefetchStudioItem).toHaveBeenCalledTimes(1);
    expect(mocks.prefetchStudioItem).toHaveBeenCalledWith(page);

    view.rerender(renderPage(pageId, page));
    view.rerender(renderPage(pageId, page));

    expect(mocks.prefetchStudioItem).toHaveBeenCalledTimes(1);
  });

  it('holds the book skeleton, not a plain statement, while the book chunk streams', async () => {
    let openBook = () => {};
    mocks.studioProblemBookImport.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          openBook = () =>
            resolve({
              StudioProblemProviders: ({ children }: { children: ReactNode }) => <>{children}</>,
              StudioProblemBook: () => (
                <div data-testid="problem-studio-book">
                  <button tabIndex={0} type="button" className="snippet-run-float">
                    Open Run workspace
                  </button>
                </div>
              ),
            });
        }),
    );
    // React.lazy keeps the first resolved chunk: this must stay the first
    // test that renders a problem page.
    const problem = {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      pluginId: 'two-sum',
      tags: [],
      status: 'todo',
      prereqs: [],
    } as unknown as Item;
    const value = {
      item: problem,
      problemFocused: true,
      pluginLoading: true,
    } as unknown as HubCanvasBodyProps;

    const view = render(
      <HubCanvasBodyProvider value={value}>
        <HubCanvasBody pageId="problem" />
      </HubCanvasBodyProvider>,
    );

    const pending = screen.getByTestId('problem-columns-pending');
    expect(screen.getByRole('status', { name: 'Opening Two Sum' })).toBeTruthy();
    expect(pending.querySelectorAll('.route-shell-skeleton__notebook-page')).toHaveLength(2);
    expect(pending.querySelector('[data-testid="problem-opening-stage"]')).toBeNull();
    // The statement and brief shards still start while the chunk streams.
    expect(mocks.useProblemBrief).toHaveBeenCalledWith(problem, []);

    await act(async () => openBook());

    expect(await screen.findByTestId('problem-studio-book')).toBeTruthy();
    expect(view.container.querySelector('[data-testid="problem-columns-pending"]')).toBeNull();
  });

  it('warms the problem body and paints the two-column page while the plugin loads', async () => {
    const problem = {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      pluginId: 'two-sum',
      tags: [],
      status: 'todo',
      prereqs: [],
    } as unknown as Item;

    render(renderPage('problem', problem));

    expect(mocks.prefetchStudioItem).toHaveBeenCalledWith(problem);
    expect(await screen.findByTestId('problem-studio-book')).toBeTruthy();
    expect(screen.queryByText(/Loading animation/i)).toBeNull();
  });

  it('still shows the two-column page while catalog access is resolving', async () => {
    mocks.access = { state: 'resolving' };
    const problem = {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      pluginId: 'two-sum',
      tags: [],
      status: 'todo',
      prereqs: [],
    } as unknown as Item;

    render(renderPage('problem', problem));

    expect(await screen.findByTestId('problem-studio-book')).toBeTruthy();
  });

  it('keeps the two-column page when the plugin is ready but access is still resolving', async () => {
    mocks.access = { state: 'resolving' };
    const problem = {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      pluginId: 'two-sum',
      tags: [],
      status: 'todo',
      prereqs: [],
    } as unknown as Item;
    const frame = { move: { type: 'start', note: '', caption: '' }, state: null };
    const value = {
      item: problem,
      problemFocused: true,
      pluginLoading: false,
      plugin: { meta: { id: 'two-sum' }, inputs: [], record: () => [frame], View: () => null },
      frame,
      frames: [frame],
      player: { index: 0 },
    } as unknown as HubCanvasBodyProps;

    render(
      <HubCanvasBodyProvider value={value}>
        <HubCanvasBody pageId="problem" />
      </HubCanvasBodyProvider>,
    );

    expect(await screen.findByTestId('problem-studio-book')).toBeTruthy();
  });

  it('keeps the two-column page when the plugin has loaded without a frame', async () => {
    const problem = {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      pluginId: 'two-sum',
      tags: [],
      status: 'todo',
      prereqs: [],
    } as unknown as Item;
    const value = {
      item: problem,
      problemFocused: true,
      pluginLoading: false,
      plugin: { meta: { id: 'two-sum' }, inputs: [], record: () => [], View: () => null },
      frames: [],
      player: { index: 0 },
    } as unknown as HubCanvasBodyProps;

    render(
      <HubCanvasBodyProvider value={value}>
        <HubCanvasBody pageId="problem" />
      </HubCanvasBodyProvider>,
    );

    expect(await screen.findByTestId('problem-studio-book')).toBeTruthy();
    expect(screen.queryByText(/not bound to an interactive preview/i)).toBeNull();
    expect(screen.queryByText(/Loading animation/i)).toBeNull();
  });

  it('keeps the two-column page visible when the preview throws', async () => {
    const problem = {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      pluginId: 'two-sum',
      tags: [],
      status: 'todo',
      prereqs: [],
    } as unknown as Item;
    const value = {
      item: problem,
      problemFocused: true,
      pluginLoading: false,
      runtimeError: 'The preview did not return any frames.',
      inputId: 'a',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      plugin: {
        meta: { id: 'two-sum' },
        inputs: [{ id: 'a', label: 'sample', value: 1 }],
        record: () => [],
        View: () => null,
      },
      frames: [],
      player: { index: 0 },
    } as unknown as HubCanvasBodyProps;

    render(
      <HubCanvasBodyProvider value={value}>
        <HubCanvasBody pageId="problem" />
      </HubCanvasBodyProvider>,
    );

    expect(await screen.findByTestId('problem-studio-book')).toBeTruthy();
    expect(screen.getByText('The preview did not return any frames.')).toBeTruthy();
  });

  it('keeps the same book when the animation plugin arrives', async () => {
    window.history.replaceState(null, '', '/learn/studio?item=two-sum&focus=problem');
    const problem = {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      pluginId: 'two-sum',
      tags: [],
      status: 'todo',
      prereqs: [],
    } as unknown as Item;
    const loading = {
      item: problem,
      problemFocused: true,
      pluginLoading: true,
    } as unknown as HubCanvasBodyProps;
    const frame = { move: { type: 'start', note: '', caption: '' }, state: null };
    const ready = {
      ...loading,
      pluginLoading: false,
      plugin: { meta: { id: 'two-sum' }, inputs: [], record: () => [frame], View: () => null },
      frame,
      frames: [frame],
      player: { index: 0 },
    } as unknown as HubCanvasBodyProps;

    const view = render(
      <HubCanvasBodyProvider value={loading}>
        <HubCanvasBody pageId="problem" />
      </HubCanvasBodyProvider>,
    );
    const book = await screen.findByTestId('problem-studio-book');

    view.rerender(
      <HubCanvasBodyProvider value={ready}>
        <HubCanvasBody pageId="problem" />
      </HubCanvasBodyProvider>,
    );

    expect(screen.getByTestId('problem-studio-book')).toBe(book);
    expect(mocks.studioProblemCanvas).not.toHaveBeenCalled();
  });

  it('keeps the same book across Run and back to Understand', async () => {
    window.history.replaceState(null, '', '/learn/studio?item=two-sum&focus=problem&mode=learn');
    const problem = {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      pluginId: 'two-sum',
      tags: [],
      status: 'todo',
      prereqs: [],
    } as unknown as Item;
    const frame = { move: { type: 'start', note: '', caption: '' }, state: null };
    const ready = {
      item: problem,
      problemFocused: true,
      pluginLoading: false,
      plugin: { meta: { id: 'two-sum' }, inputs: [], record: () => [frame], View: () => null },
      frame,
      frames: [frame],
      player: { index: 0 },
      inputId: '',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      runtimeError: null,
      backToBrowse: vi.fn(),
    } as unknown as HubCanvasBodyProps;

    render(
      <HubCanvasBodyProvider value={ready}>
        <HubCanvasBody pageId="problem" />
      </HubCanvasBodyProvider>,
    );
    const book = await screen.findByTestId('problem-studio-book');
    const { requestStudioStage } = await import('@/surfaces/learning/learn/studio/studioStageNav');

    await act(async () => {
      expect(requestStudioStage(testRuntime, 'run')).toBe(true);
    });
    expect(await screen.findByTestId('problem-studio-canvas')).toBeTruthy();
    expect(screen.getByTestId('problem-studio-book')).toBe(book);

    const latest = mocks.studioProblemCanvas.mock.calls.at(-1)?.[0];
    await act(async () => {
      latest?.onStageChange?.('overview');
    });
    expect(screen.queryByTestId('problem-studio-canvas')).toBeNull();
    expect(screen.getByTestId('problem-studio-book')).toBe(book);

    await act(async () => {
      expect(requestStudioStage(testRuntime, 'run')).toBe(true);
    });
    expect(screen.getByTestId('problem-studio-canvas')).toBeTruthy();
    expect(screen.getByTestId('problem-studio-book')).toBe(book);
  });

  it('moves focus out of the book before hiding it behind Run', async () => {
    window.history.replaceState(null, '', '/learn/studio?item=two-sum&focus=problem&mode=learn');
    const problem = {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      pluginId: 'two-sum',
      tags: [],
      status: 'todo',
      prereqs: [],
    } as unknown as Item;
    const frame = { move: { type: 'start', note: '', caption: '' }, state: null };
    const ready = {
      item: problem,
      problemFocused: true,
      pluginLoading: false,
      plugin: { meta: { id: 'two-sum' }, inputs: [], record: () => [frame], View: () => null },
      frame,
      frames: [frame],
      player: { index: 0 },
      inputId: '',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      runtimeError: null,
      backToBrowse: vi.fn(),
    } as unknown as HubCanvasBodyProps;

    render(
      <HubCanvasBodyProvider value={ready}>
        <HubCanvasBody pageId="problem" />
      </HubCanvasBodyProvider>,
    );
    const bookShell = await screen.findByTestId('problem-book-shell');
    expect(bookShell.getAttribute('aria-hidden')).toBeNull();
    const run = screen.getByRole('button', { name: 'Open Run workspace' });
    act(() => {
      run.focus();
    });
    expect(document.activeElement).toBe(run);

    const { requestStudioStage } = await import('@/surfaces/learning/learn/studio/studioStageNav');
    await act(async () => {
      expect(requestStudioStage(testRuntime, 'run')).toBe(true);
    });

    const canvasShell = await screen.findByTestId('problem-canvas-shell');
    expect(bookShell.className).toContain('hidden');
    expect(bookShell.getAttribute('aria-hidden')).toBe('true');
    expect(bookShell.hasAttribute('inert')).toBe(true);
    expect(bookShell.contains(document.activeElement)).toBe(false);
    expect(document.activeElement).toBe(canvasShell);
    expect(canvasShell.getAttribute('aria-hidden')).toBeNull();
  });
});
