/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  openPatternLesson: vi.fn(),
  selectedPatternLessonId: null as string | null,
  canModifyCanvas: true as boolean,
  workspace: {
    setTracePreviewOpen: vi.fn(),
    canvasVariant: 'default' as string,
    problemFocused: false,
  },
}));

vi.mock('@/shell/config/loadProblemVerifications', () => ({
  ensureProblemVerificationsLoaded: () => undefined,
}));
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<typeof import('@xyflow/react')>('@xyflow/react');
  return {
    ...actual,
    useReactFlow: () => ({
      setNodes: vi.fn(),
      setEdges: vi.fn(),
      fitView: vi.fn(),
      getNode: vi.fn(),
    }),
  };
});

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => mocks.workspace,
  useWorkspaceNavigation: () => mocks.workspace,
  useWorkspaceChrome: () => mocks.workspace,
  useWorkspaceAppearance: () => mocks.workspace,
}));

vi.mock('@/lib/canvas/canvasActions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/canvas/canvasActions')>()),
  useCanvasActions: () => ({
    focusPanel: vi.fn(),
    advancePractice: vi.fn(),
    spawnConnectedPanel: vi.fn(),
    layoutVisualizeOptions: () => ({}),
    openPatternLesson: mocks.openPatternLesson,
    canModifyCanvas: mocks.canModifyCanvas,
  }),
}));

vi.mock('@/lib/canvas/canvasContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/canvas/canvasContext')>()),
  useCanvasFrame: () => ({ frames: [], player: { index: 0 } }),
  useCanvasStatic: () => ({
    plugin: {
      meta: {
        id: 'two-sum-sorted',
        title: 'Two Sum',
        timeComplexity: 'O(n)',
        spaceComplexity: 'O(1)',
      },
      inputs: [],
      tabs: [],
      wires: {},
      record: () => [],
      View: () => null,
    },
    item: {
      id: 'two-sum-sorted',
      kind: 'problem',
      title: 'Two Sum',
      tags: ['bfs'],
      difficulty: 'Easy',
      status: 'todo',
      prereqs: [],
      courseId: 'algorithms',
      topicId: 'graphs',
    },
    selectedPatternLessonId: mocks.selectedPatternLessonId,
  }),
}));

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  return {
    ...actual,
    useCanvasActions: () => ({
      focusPanel: vi.fn(),
      advancePractice: vi.fn(),
      spawnConnectedPanel: vi.fn(),
      layoutVisualizeOptions: () => ({}),
      openPatternLesson: mocks.openPatternLesson,
      canModifyCanvas: mocks.canModifyCanvas,
    }),
    useCanvasFrame: () => ({ frames: [], player: { index: 0 } }),
    useCanvasStatic: () => ({
      plugin: {
        meta: {
          id: 'two-sum-sorted',
          title: 'Two Sum',
          timeComplexity: 'O(n)',
          spaceComplexity: 'O(1)',
        },
        inputs: [],
        tabs: [],
        wires: {},
        record: () => [],
        View: () => null,
      },
      item: {
        id: 'two-sum-sorted',
        kind: 'problem',
        title: 'Two Sum',
        tags: ['bfs'],
        difficulty: 'Easy',
        status: 'todo',
        prereqs: [],
        courseId: 'algorithms',
        topicId: 'graphs',
      },
      selectedPatternLessonId: mocks.selectedPatternLessonId,
    }),
    useCanvasCollabOptional: () => null,
  };
});

vi.mock('@/shell/design/designHybridState', () => ({
  useDesignHybridHidesTransport: () => false,
}));

vi.mock('@/surfaces/learning/learn/studio/chrome/studioCanvasToolsStore', () => ({
  useStudioCanvasToolsApi: () => null,
}));

vi.mock('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: ({ code }: { code: string }) => <pre>{code}</pre>,
}));

vi.mock('@/surfaces/learning/sync/useProblemBrief', () => ({
  useProblemBrief: () => ({ brief: null }),
}));

import { PanelNodeHeader } from './PanelNodeHeader';

function header() {
  return (
    <PanelNodeHeader
      id="problem"
      data={{ kind: 'problem', title: 'Two Sum' }}
      accent="var(--accent)"
      selected={false}
      collapsed={false}
      density="ultra"
      mode="learn"
      showBigO={false}
      onToggleBigO={vi.fn()}
      showSideToggle={false}
      sideOpen={false}
      sideLabel="panel"
      onToggleSide={vi.fn()}
    />
  );
}

describe('PanelNodeHeader pattern guide action', () => {
  beforeEach(() => {
    mocks.openPatternLesson.mockReset();
    mocks.selectedPatternLessonId = null;
  });

  afterEach(cleanup);

  it('opens the primary pattern and toggles the active guide closed', async () => {
    const view = render(header());
    const open = await screen.findByRole('button', {
      name: 'Open Breadth-first search pattern guide',
    });

    expect(open.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(open);
    expect(mocks.openPatternLesson).toHaveBeenCalledWith('bfs');

    mocks.selectedPatternLessonId = 'bfs';
    view.rerender(header());

    const close = await screen.findByRole('button', { name: 'Close pattern guide' });
    expect(close.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(close);
    expect(mocks.openPatternLesson).toHaveBeenLastCalledWith(null);
  });
});

describe('PanelNodeHeader Guide toggle', () => {
  afterEach(cleanup);

  it('keeps Guide visible on catalog problem panels (outside hover-reveal actions)', async () => {
    localStorage.clear();
    render(header());
    const guide = await screen.findByRole('button', { name: 'Clear' });
    expect(guide.className).toContain('problem-brief-guided__toggle');
    expect(guide.getAttribute('aria-pressed')).toBe('true');
    expect(guide.getAttribute('aria-description')).toBe(
      'no words circled — clear circled words and leave Guide',
    );
    expect(guide.getAttribute('title')).toBeNull();
  });

  it('keeps Guide visible when the catalog problem panel is collapsed', async () => {
    localStorage.clear();
    render(
      <PanelNodeHeader
        id="problem"
        data={{ kind: 'problem', title: 'Two Sum' }}
        accent="var(--accent)"
        selected={false}
        collapsed
        density="ultra"
        mode="learn"
        showBigO={false}
        onToggleBigO={vi.fn()}
        showSideToggle={false}
        sideOpen={false}
        sideLabel="panel"
        onToggleSide={vi.fn()}
      />,
    );
    expect(await screen.findByRole('button', { name: 'Clear' })).toBeTruthy();
  });

  it('starts on as Clear, switches to Guide after clear, then back to Clear', async () => {
    localStorage.clear();
    render(header());
    const clear = await screen.findByRole('button', { name: 'Clear' });
    expect(clear.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(clear);
    const guide = await screen.findByRole('button', { name: 'Guide' });
    expect(guide.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(guide);
    expect(
      (await screen.findByRole('button', { name: 'Clear' })).getAttribute('aria-pressed'),
    ).toBe('true');
  });
});

describe('PanelNodeHeader catalog problem identity', () => {
  beforeEach(() => {
    mocks.openPatternLesson.mockReset();
    mocks.selectedPatternLessonId = null;
  });

  afterEach(cleanup);

  it('keeps catalog problem name and meta on problem panel headers (book hosts overview)', async () => {
    const { container } = render(header());

    expect(screen.getByRole('heading', { level: 1, name: 'Two Sum' })).toBeTruthy();
    expect(await screen.findByLabelText('Problem learning summary')).toBeTruthy();
    expect(screen.getByText('Easy')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Breadth-first search' })).toBeTruthy();
    expect(screen.getByText('O(n)')).toBeTruthy();
    expect(screen.getByText('O(1)')).toBeTruthy();
    expect(container.querySelector('.panel-node-header__icon--catalog svg')).toBeTruthy();
    expect(container.querySelector('.panel-node-header__identity--catalog')).toBeTruthy();
    expect(
      container.querySelector(
        '.panel-node-header__catalog-copy > .panel-node-header__problem-meta',
      ),
    ).toBeTruthy();
  });

  it('keeps collapsed overview chrome identity when the book page is hidden', () => {
    const { container } = render(
      <PanelNodeHeader
        id="workspace"
        data={{ kind: 'overview', title: 'Problem' }}
        accent="var(--accent)"
        selected={false}
        collapsed
        density="ultra"
        mode="learn"
        showBigO={false}
        onToggleBigO={vi.fn()}
        showSideToggle={false}
        sideOpen={false}
        sideLabel="panel"
        onToggleSide={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Two Sum' })).toBeTruthy();
    expect(container.querySelector('.panel-node-header__identity--catalog')).toBeTruthy();
  });

  it('shows the pattern lesson in the header Pattern popover', async () => {
    render(header());

    fireEvent.mouseEnter(
      (await screen.findByRole('button', { name: 'Breadth-first search' })).parentElement!,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Breadth-first search' });
    // The lesson body is a lazy chunk — await the import before reading it.
    expect(
      await screen.findByText('Breadth-First Search', undefined, { timeout: 15_000 }),
    ).toBeTruthy();
    expect(dialog.querySelector('.pattern-focus--inline')).toBeTruthy();
    expect(mocks.openPatternLesson).not.toHaveBeenCalled();
  });

  it('clears the active pattern when unpinning the Pattern chip', async () => {
    mocks.selectedPatternLessonId = 'bfs';
    render(header());

    fireEvent.click(await screen.findByRole('button', { name: 'Breadth-first search' }));
    expect(mocks.openPatternLesson).toHaveBeenCalledWith(null);
  });
});

describe('PanelNodeHeader interview channel color', () => {
  afterEach(() => {
    cleanup();
    mocks.workspace.canvasVariant = 'default';
    mocks.workspace.problemFocused = false;
  });

  it('tints live channel titles with the channel accent', () => {
    mocks.workspace.canvasVariant = 'interview';
    const { container } = render(
      <PanelNodeHeader
        id="notes"
        data={{ kind: 'notes', title: 'Notes' }}
        accent="var(--warn)"
        selected={false}
        collapsed={false}
        density="ultra"
        mode="visualize"
        showBigO={false}
        onToggleBigO={vi.fn()}
        showSideToggle={false}
        sideOpen={false}
        sideLabel="panel"
        onToggleSide={vi.fn()}
      />,
    );

    // Interview console shows the private badge — proves canvasVariant wired.
    expect(screen.getByText('private')).toBeTruthy();
    const title = container.querySelector('.panel-node-header__title-main') as HTMLElement;
    expect(title?.textContent).toBe('Notes');
    expect(title?.className).toContain('panel-node-header__title-main--channel');
  });

  it('tints prep panel titles with the channel accent', () => {
    mocks.workspace.canvasVariant = 'interview';
    const { container } = render(
      <PanelNodeHeader
        id="prep-brief"
        data={{ kind: 'prep-brief', title: 'Interview Setup' }}
        accent="var(--accent)"
        selected={false}
        collapsed={false}
        density="ultra"
        mode="visualize"
        showBigO={false}
        onToggleBigO={vi.fn()}
        showSideToggle={false}
        sideOpen={false}
        sideLabel="panel"
        onToggleSide={vi.fn()}
      />,
    );

    const title = container.querySelector('.panel-node-header__title-main') as HTMLElement;
    expect(title?.textContent).toBe('Interview Setup');
    expect(title?.className).toContain('panel-node-header__title-main--channel');
    expect(title?.className).not.toContain('text-ink');
  });
});

describe('PanelNodeHeader read-only seat', () => {
  afterEach(() => {
    cleanup();
    mocks.canModifyCanvas = true;
  });

  const canvasPanel = () => (
    <PanelNodeHeader
      id="notes"
      data={{ kind: 'notes', title: 'Notes' }}
      accent="var(--accent)"
      selected={false}
      collapsed={false}
      density="ultra"
      mode="visualize"
      showBigO={false}
      onToggleBigO={vi.fn()}
      showSideToggle={false}
      sideOpen={false}
      sideLabel="panel"
      onToggleSide={vi.fn()}
    />
  );
  const rearranging = ['Delete panel', 'Cycle accent', 'Lock panel', 'Minimize panel'];

  it('offers the panel tools to a seat that may edit the canvas', () => {
    render(canvasPanel());
    for (const name of [...rearranging, 'Focus panel'])
      expect(screen.getByRole('button', { name })).toBeTruthy();
  });

  it('keeps only view actions for a seat that may not edit the canvas', () => {
    mocks.canModifyCanvas = false;
    render(canvasPanel());
    for (const name of rearranging) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.getByRole('button', { name: 'Focus panel' })).toBeTruthy();
  });
});
