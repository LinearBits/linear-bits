/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { SampleInput } from '@/core/types';
import {
  PracticeAccessContext,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import type { Item } from '@/content/types';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { ProblemPanelBody } from './ProblemPanelBody';
import { loadProblemStudioMemory } from './problemStudioMemory';
import { __resetAsideWidgetPrefsForTests } from './aside-widgets/asideWidgetPrefs';
import { UNSORTED_TWO_SUM_MEMORY } from '@/content/unsortedTwoSumMemory';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { resetSceneChoicesForTests } from '@/store/user-prefs/sceneChoicePrefs';
import { SCENE_BOOK_TOPICS } from '@/surfaces/learning/learn/scenes/sceneBookData';
import { seedSceneBookVolumesForTests } from '@/surfaces/learning/learn/scenes/sceneBookVolumeLoaders';

const mocks = vi.hoisted(() => ({
  openPatternLesson: vi.fn(),
  useCanvasActionsOptional: vi.fn(),
  useCanvasStatic: vi.fn(),
  player: {
    index: 0,
    total: 4,
    isPlaying: false,
    prev: vi.fn(),
    next: vi.fn(),
    togglePlay: vi.fn(),
    reset: vi.fn(),
    goTo: vi.fn(),
  },
  workspaceMode: 'learn',
  conceptCourse: false,
  catalogAccess: { state: 'open' } as CatalogItemAccessState,
  catalogItemIds: [] as string[],
  pullContentProblem: vi.fn(),
  useCodeStudioContentOptional: vi.fn(
    (): null | {
      variants: { lang: string; file: string; text: string }[];
      active: number;
      setActive: ReturnType<typeof vi.fn>;
      code: { lang: string; file: string; text: string };
      reference: string;
    } => null,
  ),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async () => {
  const actual = await vi.importActual<
    typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')
  >('@/surfaces/learning/learn/premium/CatalogItemGate');
  return {
    ...actual,
    useCatalogItemAccess: (itemId: string) => {
      mocks.catalogItemIds.push(itemId);
      return mocks.catalogAccess;
    },
  };
});

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  return {
    ...actual,
    useCanvasActionsOptional: mocks.useCanvasActionsOptional,
    useCanvasStatic: mocks.useCanvasStatic,
    useCanvasFrame: () => ({ player: mocks.player }),
    useFlash: vi.fn(() => ({ flash: vi.fn(), flashKey: '' })),
    stepExampleInput: vi.fn((value: unknown) => value),
    Chip: ({ children }: { children: ReactNode }) => <span>{children}</span>,
    difficultyTone: () => 'default',
    nodeTextWrap: (value: unknown) => JSON.stringify(value),
  };
});

vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({
  OrbitButton: ({ className }: { className?: string }) => (
    <button tabIndex={0} type="button" className={className} aria-label="Comments">
      Comments
    </button>
  ),
}));

vi.mock('@/surfaces/learning/learn/orbit/useOrbitTrigger', () => ({
  useOrbitTrigger: () => ({ visible: true }),
}));

vi.mock('@/surfaces/learning/panels/visualize/VizPanelBody', () => ({
  VizPanelBody: () => <div data-testid="viz-panel-body" />,
}));

vi.mock('@/store/workspace', () => {
  const workspace = {
    mode: 'learn',
    activeItemId: 'two-sum',
    openProblem: vi.fn(),
  };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => ({ ...workspace, mode: mocks.workspaceMode }),
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});

vi.mock('@/lib/canvas/conceptCourse', async () => {
  const actual = await vi.importActual<typeof import('@/lib/canvas/conceptCourse')>(
    '@/lib/canvas/conceptCourse',
  );
  return { ...actual, isConceptCourse: () => mocks.conceptCourse };
});

vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  usePlan: () => ({ isRunning: false }),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => null,
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    catalog: [],
    loading: false,
    can: () => false,
    minPlan: () => 'pro' as const,
    ensureCatalog: vi.fn(),
  }),
}));
vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', () => ({
  useSessionIntegrity: () => ({ sessionExpired: false }),
}));
vi.mock('@/lib/navigation/scrollToBillingAnchor', () => ({ scrollToBillingAnchor: vi.fn() }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: vi.fn() }));
vi.mock('@/shell/config/loadMemoryRoomOverrides', () => ({
  ensureMemoryRoomMirrorsLoaded: vi.fn(),
  loadMemoryRoomOverrides: vi.fn(async () => {}),
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: {} }),
}));

vi.mock('@/content', () => ({
  useCatalog: () => ({
    catalog: {
      items: [{ id: 'two-sum', title: 'Two Sum', pluginId: 'two-sum' }],
      adjacent: () => ({
        prev: undefined,
        next: undefined,
        index: 1,
        total: 1,
      }),
    },
  }),
}));

vi.mock('@/store/study/studioStageCarry', () => ({
  carryCurrentStage: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: ({ code, dock }: { code: string; dock?: ReactNode }) => (
    <div className="tal-snippet">
      <pre>{code}</pre>
      {dock ? <div className="tal-snippet__run-dock">{dock}</div> : null}
    </div>
  ),
}));

vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContentOptional: () => mocks.useCodeStudioContentOptional(),
}));

vi.mock('@/platform/api/contentApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/api/contentApi')>();
  mocks.pullContentProblem.mockImplementation(async (problemId: string) =>
    problemId === 'prep-arrays-find-duplicate-and-missing'
      ? {
          id: problemId,
          title: 'Find Duplicate and Missing',
          difficulty: 'Medium',
          pattern: 'XOR + math',
          tags: ['array'],
          solutions: [],
          quiz: [],
        }
      : null,
  );
  return {
    ...actual,
    pullContentProblem: mocks.pullContentProblem,
    pullContentProblemBrief: mocks.pullContentProblem,
    pullContentProblemResult: vi.fn(async (problemId: string) => ({
      ok: true as const,
      status: 200,
      data: await mocks.pullContentProblem(problemId),
    })),
  };
});

vi.mock('@/lib/run/verifiedLanguages', () => ({
  filterRunnerVerifiedVariants: (_problemId: string, variants: unknown[]) => variants,
  runnerVariantSupportReady: () => Promise.resolve(),
}));

const stubPlugin = {
  meta: {
    id: 'two-sum',
    title: 'Two Sum',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  inputs: [],
  tabs: [],
  wires: {},
  record: () => [],
  View: () => null,
  code: { text: 'func solve() {}', lang: 'go' },
} as any;

function renderPanel(
  selectedPatternLessonId: string | null,
  props: { layout?: 'stack' | 'columns'; coach?: ReactNode } = {},
) {
  mocks.useCanvasStatic.mockReturnValue({
    item: {
      id: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      tags: ['bfs', 'binary-search'],
      difficulty: 'Easy',
      status: 'todo',
      prereqs: [],
      courseId: 'alg',
      topicId: 'arrays',
    },
    plugin: stubPlugin,
    inputFrameCounts: new Map(),
    inputId: '0',
    setInputId: vi.fn(),
    customInput: null,
    setCustomInput: vi.fn(),
    selectedPatternLessonId,
  });
  mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

  return render(<ProblemPanelBody {...props} />);
}

async function waitForProblemBrief() {
  await waitFor(() => {
    expect(screen.queryByTestId('problem-brief-loading')).toBeNull();
  });
}

function ProblemBriefProbe({ item, inputs }: { item: Item; inputs: readonly SampleInput[] }) {
  const { brief } = useProblemBrief(item, inputs);
  return <div data-testid="problem-brief-probe">{brief ? 'loaded' : 'empty'}</div>;
}

describe('ProblemPanelBody pattern interactions', () => {
  beforeEach(() => {
    // Isolate prefs that other suite files can leave in happy-dom localStorage /
    // createSyncStore — order-dependent flakes otherwise hit the columns layout test.
    localStorage.removeItem(STORAGE_KEYS.ASIDE_WIDGETS);
    localStorage.removeItem(STORAGE_KEYS.SCENE_CHOICES);
    __resetAsideWidgetPrefsForTests();
    resetSceneChoicesForTests();
    seedSceneBookVolumesForTests(
      SCENE_BOOK_TOPICS.filter((topic) => topic.id === 'arrays' || topic.id === 'graphs'),
    );
    mocks.useCodeStudioContentOptional.mockReturnValue(null);
    mocks.workspaceMode = 'learn';
    mocks.conceptCourse = false;
    mocks.catalogAccess = { state: 'open' };
    mocks.catalogItemIds = [];
    mocks.pullContentProblem.mockClear();
    mocks.openPatternLesson.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('keeps the pattern lesson out of the body (header Pattern popover owns it)', async () => {
    renderPanel('bfs');
    expect(screen.getByTestId('problem-brief-loading').getAttribute('aria-busy')).toBe('true');
    await waitForProblemBrief();

    expect(document.querySelector('.pattern-focus--inline')).toBeNull();
    expect(screen.queryByLabelText('Problem learning summary')).toBeNull();
    expect(screen.queryByRole('tablist', { name: /memory cards/i })).toBeNull();
  });

  it('fails closed before mounting a direct problem body when access is locked', () => {
    mocks.catalogAccess = { state: 'locked', reason: 'plan' };
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'two-sum',
        kind: 'problem',
        title: 'Two Sum',
        tags: [],
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: {
        ...stubPlugin,
        inputs: [
          {
            id: 'private-input',
            label: 'Private',
            value: { code: 'SECRET_DIRECT_MOUNT_PAYLOAD' },
          },
        ],
      },
    });

    const { container } = render(
      <ProblemPanelBody coach={<div data-testid="locked-problem-coach">Ask AI Coach</div>} />,
    );

    expect(mocks.catalogItemIds).toContain('two-sum');
    expect(container.childElementCount).toBe(0);
    expect(document.body.textContent).not.toContain('SECRET_DIRECT_MOUNT_PAYLOAD');
    expect(screen.queryByTestId('locked-problem-coach')).toBeNull();
    expect(screen.queryByTestId('problem-brief-loading')).toBeNull();
  });

  it('places a supplied coach entry inside the accessible brief book page', async () => {
    const { container } = renderPanel(null, {
      layout: 'columns',
      coach: <div data-testid="problem-book-coach-slot">Ask AI Coach</div>,
    });
    await waitForProblemBrief();
    const coach = screen.getByTestId('problem-book-coach-slot');
    expect(coach.closest('.problem-panel__brief-scroll')).not.toBeNull();
    expect(container.querySelector('.problem-panel__column--aside')?.contains(coach)).toBe(false);
  });

  it('loads the statement while access is resolving without serializing plugin inputs', async () => {
    mocks.catalogAccess = { state: 'resolving' };
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'two-sum',
        kind: 'problem',
        title: 'Two Sum',
        tags: [],
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: {
        ...stubPlugin,
        inputs: [
          {
            id: 'private-input',
            label: 'Private',
            value: { code: 'SECRET_DIRECT_MOUNT_PAYLOAD' },
          },
        ],
      },
    });

    render(<ProblemPanelBody />);

    expect(screen.getByTestId('problem-brief-loading')).toBeTruthy();
    expect(document.body.textContent).not.toContain('SECRET_DIRECT_MOUNT_PAYLOAD');
    await waitFor(() => expect(mocks.pullContentProblem).toHaveBeenCalled());
  });

  it('keeps the direct brief hook inert when item access is locked', () => {
    const item: Item = {
      id: 'two-sum',
      pluginId: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      tags: [],
      status: 'todo',
      prereqs: [],
      courseId: 'alg',
      topicId: 'arrays',
      curriculumRole: 'core',
      requiredForCompletion: true,
      skillIds: [],
      learningObjectives: [],
      contentVersion: '1',
    };
    mocks.catalogAccess = { state: 'locked', reason: 'plan' };

    render(
      <ProblemBriefProbe
        item={item}
        inputs={[
          {
            id: 'private-input',
            label: 'Private',
            value: { code: 'SECRET_DIRECT_HOOK_PAYLOAD' },
          },
        ]}
      />,
    );

    expect(screen.getByTestId('problem-brief-probe').textContent).toBe('empty');
    expect(mocks.pullContentProblem).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain('SECRET_DIRECT_HOOK_PAYLOAD');
  });

  it('fetches a withheld brief while access is resolving', async () => {
    const item: Item = {
      id: 'two-sum',
      pluginId: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      tags: [],
      status: 'todo',
      prereqs: [],
      courseId: 'alg',
      topicId: 'arrays',
      curriculumRole: 'core',
      requiredForCompletion: true,
      skillIds: [],
      learningObjectives: [],
      contentVersion: '1',
    };
    mocks.catalogAccess = { state: 'resolving' };

    render(
      <ProblemBriefProbe
        item={item}
        inputs={[
          {
            id: 'private-input',
            label: 'Private',
            value: { code: 'SECRET_DIRECT_HOOK_PAYLOAD' },
          },
        ]}
      />,
    );

    await waitFor(() => expect(mocks.pullContentProblem).toHaveBeenCalled());
    expect(document.body.textContent).not.toContain('SECRET_DIRECT_HOOK_PAYLOAD');
  });

  it('removes an already loaded read surface synchronously when access hard-locks', async () => {
    mocks.catalogAccess = { state: 'locked', reason: 'plan', read: true };
    const view = renderPanel(null);
    await waitForProblemBrief();
    expect(screen.getByRole('tree', { name: 'Two Sum outline' })).toBeTruthy();

    mocks.catalogAccess = { state: 'locked', reason: 'plan' };
    view.rerender(<ProblemPanelBody />);

    expect(screen.queryByRole('tree', { name: 'Two Sum outline' })).toBeNull();
    expect(screen.queryByTestId('problem-brief-loading')).toBeNull();
  });

  it('keeps learning meta out of the body (header owns Diff / Pattern / Big-O)', async () => {
    renderPanel(null);
    await waitForProblemBrief();
    expect(screen.queryByLabelText('Problem learning summary')).toBeNull();
  });

  it('renders examples as a single canvas leaf instead of per-example tree rows', async () => {
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-find-duplicate-and-missing',
        kind: 'problem',
        title: 'Find Duplicate and Missing',
        tags: ['array'],
        difficulty: 'Easy',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: {
        ...stubPlugin,
        inputs: [
          { id: 'ex-1', label: 'Example 1', value: { nums: [1, 2, 2, 4] } },
          { id: 'ex-2', label: 'Example 2', value: { nums: [2, 7, 11, 15] } },
        ],
      },
      inputFrameCounts: new Map(),
      inputId: 'ex-1',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody />);
    await waitForProblemBrief();

    expect(screen.getByRole('treeitem', { name: /test cases 1 of 2/i })).toBeTruthy();
    expect(screen.queryByRole('treeitem', { name: /^1 example 1$/i })).toBeNull();
    expect(screen.queryByRole('treeitem', { name: /^2 example 2$/i })).toBeNull();
    expect(screen.getByRole('group', { name: 'Example input/output' })).toBeTruthy();
    expect(document.querySelector('.example-io-canvas')).toBeTruthy();
    expect(document.querySelectorAll('.problem-tree-node--example')).toHaveLength(0);
  });

  it('does not invent an authored case when the body API is unavailable', async () => {
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'imp-2-alien-dictionary',
        pluginId: 'imp-2-alien-dictionary',
        kind: 'problem',
        title: 'Alien Dictionary',
        tags: ['graph'],
        difficulty: 'Hard',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'graphs',
      },
      plugin: {
        ...stubPlugin,
        inputs: [
          {
            id: 'ex-1',
            label: 'Example 1',
            value: { words: ['wrt', 'wrf', 'er', 'ett', 'rftt'] },
          },
        ],
      },
      inputFrameCounts: new Map(),
      inputId: 'ex-1',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody />);
    await waitForProblemBrief();

    expect(screen.getByRole('treeitem', { name: /test cases 1 of 1/i })).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.queryByText('"zx"')).toBeNull();
  });

  it('includes lowest-set-bit in the aside widget deck for XOR + math', async () => {
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-find-duplicate-and-missing',
        kind: 'problem',
        title: 'Find Duplicate and Missing',
        tags: ['array'],
        difficulty: 'Medium',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: stubPlugin,
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody layout="columns" />);
    await waitForProblemBrief();

    const aside = document.querySelector('.problem-panel__column--aside');
    expect(aside).toBeTruthy();
    expect(aside?.querySelector('.aside-widget-deck')).toBeTruthy();
    expect(aside?.querySelector('.aside-widget-deck__transport')).toBeNull();
    expect(screen.getByRole('region', { name: /aside widgets/i })).toBeTruthy();

    const guide = screen.getByLabelText(/lowest set bit x and/i);
    expect(guide).toBeTruthy();
    expect(guide.closest('.problem-panel__column--aside')).toBeTruthy();
    expect(guide.querySelectorAll('.lowest-bit-node')).toHaveLength(2);
    expect(screen.queryByLabelText(/xor \+ math technical topics/i)).toBeNull();
  });

  it('places Brief in the left column and the aside widget deck on the right', async () => {
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-find-duplicate-and-missing',
        kind: 'problem',
        title: 'Find Duplicate and Missing',
        tags: ['array'],
        difficulty: 'Medium',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: stubPlugin,
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody layout="columns" />);
    await waitForProblemBrief();

    expect(screen.queryByRole('group', { name: 'Notes and Remember' })).toBeNull();

    const brief = screen.getByRole('treeitem', { name: /^brief$/i });
    const briefNode = brief.closest('.problem-tree-node');
    expect(briefNode?.closest('.problem-panel__column--aside')).toBeNull();
    const left = briefNode?.closest('.problem-panel__column');
    expect(left).toBeTruthy();
    expect(
      within(left as HTMLElement).queryByRole('tablist', { name: /memory cards/i }),
    ).toBeNull();

    const aside = document.querySelector('.problem-panel__column--aside');
    expect(aside?.querySelector('.aside-widget-deck')).toBeTruthy();
    expect(aside?.querySelector('.nb-aside-comments')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Comments' }).closest('.nb-aside-comments')).toBe(
      aside?.querySelector('.nb-aside-comments'),
    );
    const memoryScene = await waitFor(() => {
      const node = aside?.querySelector('[data-widget-id="memory-scene"]');
      expect(node).toBeTruthy();
      return node as HTMLElement;
    });
    await waitFor(() => {
      expect(memoryScene.getAttribute('aria-label')).toBe('Scene Book');
    });
    expect(screen.queryByLabelText('Remember')).toBeNull();
    expect(within(left as HTMLElement).queryByRole('treeitem', { name: /^remember$/i })).toBeNull();
    expect(
      aside?.querySelector('.aside-widget-deck__page.aside-widget-deck__stack.nowheel'),
    ).toBeTruthy();
    expect(aside?.querySelector('.aside-widget-deck__pinned')).toBeNull();
    expect(aside?.querySelector('.aside-widget-deck__transport')).toBeNull();
    expect(aside?.querySelector('.aside-widget-deck__body.overflow-y-auto')).toBeNull();
    expect(aside?.querySelector('.lowest-bit-io')).toBeTruthy();
    await waitFor(() => {
      expect(aside?.querySelector('[data-illustration-photo-gallery]')).toBeTruthy();
    });
    expect(aside?.querySelector('[data-front-scene]')).toBeTruthy();
    expect(aside?.querySelector('[data-widget-id="illustrate"]')).toBeNull();
    expect(aside?.querySelector('[data-widget-id="sample-code"]')).toBeNull();
    expect(aside?.querySelector('.problem-aside-sample-code')).toBeNull();
    expect(aside?.textContent).not.toContain('func solve() {}');
    expect(aside?.querySelector('[data-widget-id="lowest-bit"]')).toBeTruthy();
    expect(
      aside?.querySelectorAll('.aside-widget-deck__page .aside-widget-deck__slot'),
    ).toHaveLength(2);
    expect((left as HTMLElement).querySelector('.problem-panel__cue-dock--floating')).toBeNull();
  });

  it('keeps a named Solution code lock in the aside when practice is withheld', async () => {
    const readItem: Item = {
      id: 'two-sum',
      pluginId: 'two-sum',
      kind: 'problem',
      title: 'Two Sum',
      tags: ['array'],
      difficulty: 'Medium',
      status: 'todo',
      prereqs: [],
      courseId: 'alg',
      topicId: 'arrays',
      curriculumRole: 'core',
      requiredForCompletion: true,
      skillIds: [],
      learningObjectives: [],
      contentVersion: '1',
    };
    await loadProblemStudioMemory(readItem);
    mocks.useCanvasStatic.mockReturnValue({
      item: readItem,
      plugin: {
        ...stubPlugin,
        inputs: [
          {
            id: 'private-runtime-input',
            label: 'Example',
            value: {
              input: 'race',
              code: 'SECRET_REFERENCE_SOLUTION',
              time: 'O(n)',
              notes: 'SECRET_AUTHOR_NOTES',
            },
          },
        ],
      },
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemPanelBody layout="columns" />
      </PracticeAccessContext.Provider>,
    );
    await waitForProblemBrief();

    const aside = document.querySelector('.problem-panel__column--aside');
    expect(aside).toBeTruthy();
    const sample = await waitFor(() => {
      const node = aside?.querySelector('[data-widget-id="sample-code"]');
      expect(node).toBeTruthy();
      return node as HTMLElement;
    });
    expect(sample.getAttribute('aria-label')).toBe('Solution code');
    expect(within(sample).getByTestId('locked-section').getAttribute('data-title')).toBe(
      'Solution code',
    );
    expect(within(sample).getByText('The reference solution and type-along.')).toBeTruthy();
    const ghost = within(sample)
      .getByTestId('locked-code-preview')
      .querySelector('[aria-hidden="true"]');
    expect(ghost).toBeTruthy();
    expect(ghost?.textContent).toContain('func solve(xs []int, k int) int {');
    expect(aside?.textContent).not.toContain('func solve() {}');
    expect(document.body.textContent).not.toContain('SECRET_REFERENCE_SOLUTION');
    expect(document.body.textContent).not.toContain('SECRET_AUTHOR_NOTES');
    expect(document.body.textContent).not.toContain(UNSORTED_TWO_SUM_MEMORY.recognitionCue);
    expect(document.body.textContent).not.toContain(UNSORTED_TWO_SUM_MEMORY.invariant);
    expect(document.body.textContent).not.toContain(UNSORTED_TWO_SUM_MEMORY.pitfall);
    expect(document.body.textContent).not.toContain(UNSORTED_TWO_SUM_MEMORY.storyEncoding);
    expect(screen.queryByRole('button', { name: 'Copy input value' })).toBeNull();
  });

  it('withholds Visualize reference code at the read tier', async () => {
    mocks.workspaceMode = 'visualize';
    mocks.conceptCourse = true;
    mocks.useCodeStudioContentOptional.mockReturnValue({
      variants: [{ lang: 'go', file: 'solution.go', text: 'SECRET_VISUAL_REFERENCE' }],
      active: 0,
      setActive: vi.fn(),
      code: { lang: 'go', file: 'solution.go', text: 'SECRET_VISUAL_REFERENCE' },
      reference: 'solution.go',
    });
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-find-duplicate-and-missing',
        kind: 'problem',
        title: 'Find Duplicate and Missing',
        tags: ['array'],
        difficulty: 'Medium',
        status: 'todo',
        prereqs: [],
        courseId: 'concept-course',
        topicId: 'arrays',
      },
      plugin: stubPlugin,
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemPanelBody />
      </PracticeAccessContext.Provider>,
    );
    await waitForProblemBrief();

    expect(document.body.textContent).not.toContain('SECRET_VISUAL_REFERENCE');
  });

  it('plays the Visualize animation from its own Animation branch', async () => {
    mocks.workspaceMode = 'visualize';
    mocks.player.togglePlay.mockClear();
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-find-duplicate-and-missing',
        kind: 'problem',
        title: 'Find Duplicate and Missing',
        tags: ['array'],
        difficulty: 'Medium',
        status: 'todo',
        prereqs: [],
        courseId: 'concept-course',
        topicId: 'arrays',
      },
      plugin: stubPlugin,
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody />);
    await waitForProblemBrief();

    const animation = screen.getByRole('treeitem', { name: /^animation$/i });
    const node = animation.closest('.problem-tree-node') as HTMLElement;
    expect(await within(node).findByTestId('viz-panel-body')).toBeTruthy();
    expect(within(node).getByText('step 0 / 3')).toBeTruthy();
    fireEvent.click(within(node).getByRole('button', { name: 'Play animation' }));
    expect(mocks.player.togglePlay).toHaveBeenCalledTimes(1);
  });

  it('withholds solution-technique guides at the read tier', async () => {
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-find-duplicate-and-missing',
        kind: 'problem',
        title: 'Find Duplicate and Missing',
        tags: ['array'],
        difficulty: 'Medium',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: stubPlugin,
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemPanelBody layout="columns" />
      </PracticeAccessContext.Provider>,
    );
    await waitForProblemBrief();

    expect(screen.queryByLabelText(/lowest set bit/i)).toBeNull();
    expect(document.querySelector('.lowest-bit-io')).toBeNull();
  });

  it('omits Remember from the columns left leaf', async () => {
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-find-duplicate-and-missing',
        kind: 'problem',
        title: 'Find Duplicate and Missing',
        tags: ['array'],
        difficulty: 'Medium',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: {
        ...stubPlugin,
        inputs: [{ id: 'ex-1', label: 'Example 1', value: { nums: [1, 2, 2, 4] } }],
      },
      inputFrameCounts: new Map(),
      inputId: 'ex-1',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody layout="columns" />);
    await waitForProblemBrief();

    const left = document.querySelector('.problem-panel__column--brief') as HTMLElement;
    expect(left).toBeTruthy();
    expect(within(left).getByRole('treeitem', { name: /test cases/i })).toBeTruthy();
    expect(within(left).queryByRole('treeitem', { name: /^remember$/i })).toBeNull();
    expect(left.querySelector('.problem-brief-aside-remember')).toBeNull();
    expect(screen.queryByText('Three moves')).toBeNull();
  });

  it('enriches Unsorted Two Sum and leads with its Memory Hub widgets', async () => {
    __resetAsideWidgetPrefsForTests();
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-two-sum',
        pluginId: 'prep-arrays-two-sum',
        kind: 'problem',
        title: 'Two sum',
        tags: ['hash-map'],
        difficulty: 'Medium',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: {
        ...stubPlugin,
        inputs: [
          { id: 'ex-1', label: 'Example 1', value: { nums: [2, 7, 11, 15], target: 9 } },
          { id: 'ex-2', label: 'Example 2', value: { nums: [3, 2, 4], target: 6 } },
        ],
      },
      inputFrameCounts: new Map(),
      inputId: 'ex-1',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody layout="columns" />);
    await waitForProblemBrief();

    const columns = document.querySelectorAll<HTMLElement>('.problem-panel__column');
    expect(columns).toHaveLength(2);
    const left = columns[0]!;
    const aside = columns[1]!;

    await waitFor(() => {
      expect(left.textContent).toContain(UNSORTED_TWO_SUM_MEMORY.recognitionCue);
    });
    expect(left.textContent).toContain(UNSORTED_TWO_SUM_MEMORY.invariant);
    expect(left.textContent).not.toContain('complement = target − value');
    expect(left.textContent).toContain(UNSORTED_TWO_SUM_MEMORY.pitfall);
    expect(left.querySelectorAll('.brief-guided-word--circled').length).toBeGreaterThan(0);
    expect(within(left).getByRole('treeitem', { name: /test cases 1 of 2/i })).toBeTruthy();

    await waitFor(() => {
      expect(within(aside).getByLabelText('Scene Book')).toBeTruthy();
    });
    const pageTitles = [
      ...aside.querySelectorAll('.aside-widget-deck__page .aside-widget-deck__slot'),
    ].map((node) => node.getAttribute('aria-label'));
    expect(pageTitles[0]).toBe('Scene Book');
    expect(pageTitles).not.toContain('Solution code');
    expect(pageTitles).not.toContain('Illustrate');
    expect(aside.querySelector('.aside-widget-deck__stack')).toBeTruthy();
    expect(aside.querySelector('.aside-widget-deck__transport')).toBeNull();
    expect(aside.querySelector('.aside-widget-deck__pinned')).toBeNull();
    expect(aside.querySelector('.problem-aside-sample-code')).toBeNull();
    expect(aside.querySelector('[data-illustration-photo-gallery]')).toBeTruthy();
    expect(aside.querySelector('[data-front-scene]')).toBeTruthy();
    expect(within(aside).queryByLabelText('Illustrate')).toBeNull();
    expect(within(aside).queryByLabelText('Remember')).toBeNull();
    expect(left.querySelector('.problem-panel__cue-dock--floating')).toBeNull();
  });

  it('shows the public memory drawing without coaching the brief when practice is locked', async () => {
    __resetAsideWidgetPrefsForTests();
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-two-sum',
        pluginId: 'prep-arrays-two-sum',
        kind: 'problem',
        title: 'Two sum',
        tags: ['hash-map'],
        difficulty: 'Medium',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: stubPlugin,
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemPanelBody layout="columns" />
      </PracticeAccessContext.Provider>,
    );
    await waitForProblemBrief();

    const columns = document.querySelectorAll<HTMLElement>('.problem-panel__column');
    const left = columns[0]!;
    const aside = columns[1]!;
    expect(left).toBeTruthy();
    expect(aside).toBeTruthy();

    await waitFor(() => {
      expect(aside.querySelector('[data-memory-scene-gallery] [data-front-scene]')).toBeTruthy();
    });
    expect(aside.querySelector('.problem-depiction')).toBeNull();
    expect(left.textContent).not.toContain(UNSORTED_TWO_SUM_MEMORY.recognitionCue);
    expect(left.textContent).not.toContain(UNSORTED_TWO_SUM_MEMORY.invariant);
    expect(left.textContent).not.toContain(UNSORTED_TWO_SUM_MEMORY.pitfall);
    expect(document.body.textContent).not.toContain(UNSORTED_TWO_SUM_MEMORY.storyEncoding);

    const sample = aside.querySelector('[data-widget-id="sample-code"]');
    expect(sample).toBeTruthy();
    expect(
      within(sample as HTMLElement).getByText('The reference solution and type-along.'),
    ).toBeTruthy();
  });

  it('pages same-language sample solutions from the aside widget', async () => {
    const setActive = vi.fn();
    const codeStudioContent = {
      variants: [
        {
          lang: 'go',
          file: 'solution.go',
          text: 'func twoSum(numbers []int, target int) []int { return nil }',
        },
        {
          lang: 'go',
          file: 'variants/per-index-complement-search.go',
          text: 'func twoSum(numbers []int, target int) []int { return []int{} }',
        },
        {
          lang: 'python',
          file: 'solution.py',
          text: 'def two_sum(numbers, target): pass',
        },
      ],
      active: 0,
      setActive,
      code: {
        lang: 'go',
        file: 'solution.go',
        text: 'func twoSum(numbers []int, target int) []int { return nil }',
      },
      reference: 'func twoSum(numbers []int, target int) []int { return nil }',
    };
    mocks.useCodeStudioContentOptional.mockReturnValue(codeStudioContent);
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'two-sum-sorted',
        kind: 'problem',
        title: 'Two sum II (sorted)',
        tags: ['two-pointers'],
        difficulty: 'Easy',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: {
        ...stubPlugin,
        meta: { ...stubPlugin.meta, id: 'two-sum-sorted', title: 'Two sum II (sorted)' },
        code: {
          lang: 'go',
          file: 'solution.go',
          text: 'func twoSum(numbers []int, target int) []int { return nil }',
        },
      },
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    const { rerender } = render(<ProblemPanelBody layout="columns" />);
    await waitForProblemBrief();

    const aside = document.querySelector('.problem-panel__column--aside') as HTMLElement;
    expect(aside).toBeTruthy();
    await waitFor(() => {
      expect(within(aside).getByRole('group', { name: 'Solution methods' })).toBeTruthy();
    });
    expect(aside.textContent).toContain('func twoSum');
    expect(aside.querySelector('.problem-aside-sample-code__pager-label')?.textContent).toBe(
      'Reference',
    );
    expect(aside.textContent).toContain('1/2');
    expect(within(aside).queryByText(/python/i)).toBeNull();

    fireEvent.click(within(aside).getByRole('button', { name: 'Next solution' }));
    expect(setActive).toHaveBeenCalledWith(1);

    mocks.useCodeStudioContentOptional.mockReturnValue({
      ...codeStudioContent,
      active: 1,
      code: codeStudioContent.variants[1]!,
      reference: codeStudioContent.variants[1]!.text,
    });
    rerender(<ProblemPanelBody layout="columns" />);
    expect(
      within(aside).getByText('The walkthrough and Scene Book describe the reference method.'),
    ).toBeTruthy();
  });

  it('hides the sample-code pager when only one same-language solution exists', async () => {
    mocks.useCodeStudioContentOptional.mockReturnValue({
      variants: [
        { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
        { lang: 'python', file: 'solution.py', text: 'def solve(): pass' },
      ],
      active: 0,
      setActive: vi.fn(),
      code: { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
      reference: 'func solve() {}',
    });
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'two-sum',
        kind: 'problem',
        title: 'Two Sum',
        tags: ['hash-map'],
        difficulty: 'Easy',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: stubPlugin,
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody layout="columns" />);
    await waitForProblemBrief();

    const aside = document.querySelector('.problem-panel__column--aside') as HTMLElement;
    await waitFor(() => {
      expect(aside?.querySelector('.problem-aside-sample-code')).toBeTruthy();
    });
    expect(within(aside).queryByRole('group', { name: 'Solution methods' })).toBeNull();
  });

  it('does not promote bundled alternatives into the API-backed aside', async () => {
    mocks.useCodeStudioContentOptional.mockReturnValue({
      variants: [{ lang: 'go', file: 'solution.go', text: 'func solve() {}' }],
      active: 0,
      setActive: vi.fn(),
      code: { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
      reference: 'func solve() {}',
    });
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'two-sum',
        kind: 'problem',
        title: 'Two Sum',
        tags: ['hash-map'],
        difficulty: 'Easy',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: {
        ...stubPlugin,
        extraCode: [
          {
            lang: 'go',
            file: 'variants/brute-force.go',
            text: 'func brute() {}',
            approachId: 'brute-force',
            approachLabel: 'Brute force',
            role: 'alternative',
          },
        ],
      },
      inputFrameCounts: new Map(),
      inputId: '0',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody layout="columns" />);
    await waitForProblemBrief();

    const aside = document.querySelector('.problem-panel__column--aside') as HTMLElement;
    expect(aside).toBeTruthy();
    await waitFor(() => {
      expect(aside.querySelector('.problem-aside-sample-code')).toBeTruthy();
    });
    expect(
      aside.querySelector('[data-testid="premium-feature-upsell-extra_solutions"]'),
    ).toBeNull();
    expect(within(aside).queryByRole('group', { name: 'Solution methods' })).toBeNull();
    expect(aside.textContent).not.toContain('func brute');
  });

  it('places Brief after Test Cases and omits Remember from the stack outline', async () => {
    mocks.useCanvasStatic.mockReturnValue({
      item: {
        id: 'prep-arrays-find-duplicate-and-missing',
        kind: 'problem',
        title: 'Find Duplicate and Missing',
        tags: ['array'],
        difficulty: 'Easy',
        status: 'todo',
        prereqs: [],
        courseId: 'alg',
        topicId: 'arrays',
      },
      plugin: {
        ...stubPlugin,
        inputs: [{ id: 'ex-1', label: 'Example 1', value: { nums: [1, 2, 2, 4] } }],
      },
      inputFrameCounts: new Map(),
      inputId: 'ex-1',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      selectedPatternLessonId: null,
    });
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });

    render(<ProblemPanelBody />);
    await waitForProblemBrief();

    const examples = screen.getByRole('treeitem', { name: /test cases/i });
    const brief = screen.getByRole('treeitem', { name: /^brief$/i });
    expect(examples.compareDocumentPosition(brief) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('treeitem', { name: /^remember$/i })).toBeNull();
    expect(document.querySelector('.problem-brief-aside-remember')).toBeNull();
  });
});
