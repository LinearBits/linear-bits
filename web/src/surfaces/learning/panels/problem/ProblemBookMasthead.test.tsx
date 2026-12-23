/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { setStudioSpineApi } from '@/store/study/studioSpineStore';
import { PracticeAccessContext } from '@/surfaces/learning/learn/premium/practiceAccess';
import { ProblemBookMasthead } from './ProblemBookMasthead';

const mocks = vi.hoisted(() => ({
  openPatternLesson: vi.fn(),
  onSelect: vi.fn(),
  selectedPatternLessonId: null as string | null,
  itemId: 'two-sum',
  pluginId: 'two-sum',
}));

// The masthead tools now include the orbit trigger, whose first read is a
// network call. These tests are about the masthead, not reactions.
vi.mock('@/shell/config/loadProblemVerifications', () => ({
  ensureProblemVerificationsLoaded: () => undefined,
}));
vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({
  OrbitButton: ({ caption, className }: { caption?: string; className?: string }) => (
    <button tabIndex={0} type="button" className={className} data-testid="orbit-trigger">
      {caption}
    </button>
  ),
}));

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  return {
    ...actual,
    useCanvasActions: () => ({
      openPatternLesson: mocks.openPatternLesson,
    }),
    useCanvasStatic: () => ({
      plugin: {
        meta: {
          id: mocks.pluginId,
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
        id: mocks.itemId,
        pluginId: mocks.pluginId,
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
  };
});

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => ({
    activeItemId: 'two-sum',
    openProblem: vi.fn(),
  }),
  useWorkspaceNavigation: () => ({
    activeItemId: 'two-sum',
    openProblem: vi.fn(),
  }),
  useOptionalWorkspaceNavigation: () => ({
    activeItemId: 'two-sum',
    openProblem: vi.fn(),
  }),
}));

vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  usePlan: () => ({ isRunning: false }),
  usePlanRunState: () => ({ isRunning: false }),
}));

// Premium entitlement stub for gated problem content.
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/premiumFeatures')>();
  return {
    ...actual,
    usePremiumFeature: () => ({
      allowed: true,
      loading: false,
      resolved: true,
      minPlan: 'pro' as const,
    }),
  };
});

// Provider-less, a signed-in useEntitlements() loads the billing catalog itself.
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/featurePlanAccess')>()),
  useFeaturePlanPrompt: () => ({ locked: false, prompt: vi.fn(), planName: 'Pro' }),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: { id: 'user-1' }, isAnonymous: false }),
}));
vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', () => ({
  useSessionIntegrity: () => ({ sessionExpired: false }),
}));
vi.mock('@/lib/navigation/scrollToBillingAnchor', () => ({ scrollToBillingAnchor: vi.fn() }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: vi.fn() }));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: {} }),
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: {
      items: [
        { id: 'a', title: 'A', pluginId: 'a' },
        { id: 'two-sum', title: 'Two Sum', pluginId: 'two-sum' },
        { id: 'c', title: 'C', pluginId: 'c' },
      ],
      requiredItems: [],
      getItem: () => null,
      breadcrumb: () => ({}),
      adjacent: () => ({
        prev: { id: 'a', title: 'A' },
        next: { id: 'c', title: 'C' },
        index: 14,
        total: 401,
      }),
      curriculumAdjacent: () => ({ total: 0 }),
    },
  }),
}));

vi.mock('@/store/study/studioStageCarry', () => ({
  carryCurrentStage: vi.fn(),
}));

vi.mock('@/platform/api/contentApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/api/contentApi')>();
  return {
    ...actual,
    pullContentProblem: vi.fn(async () => null),
    pullContentProblemBrief: vi.fn(async () => null),
    pullContentProblemResult: vi.fn(async () => ({ ok: true as const, status: 200, data: null })),
  };
});

vi.mock('@/platform/api/memoryRoomsApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/api/memoryRoomsApi')>();
  return {
    ...actual,
    pullMemoryRoom: vi.fn(async () => ({
      ok: false as const,
      status: 503,
      error: 'memory rooms unavailable',
    })),
  };
});

describe('ProblemBookMasthead', () => {
  afterEach(() => {
    cleanup();
    mocks.openPatternLesson.mockReset();
    mocks.onSelect.mockReset();
    mocks.selectedPatternLessonId = null;
    mocks.itemId = 'two-sum';
    mocks.pluginId = 'two-sum';
    setStudioSpineApi(null);
    localStorage.clear();
  });

  it('renders title, learning meta, and book tools without a language select', () => {
    setStudioSpineApi({
      presentNodeIds: new Set(['overview', 'run', 'quiz']),
      activeNodeId: 'overview',
      completedNodeIds: new Set(),
      onSelect: mocks.onSelect,
    });

    const { container } = render(<ProblemBookMasthead />);

    expect(screen.getByRole('heading', { level: 1, name: 'Two Sum' })).toBeTruthy();
    expect(screen.getByLabelText('Problem learning summary')).toBeTruthy();
    expect(screen.getByText('Easy')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Breadth-first search' })).toBeTruthy();
    expect(screen.getByText('O(n)')).toBeTruthy();
    expect(screen.getByText('O(1)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Memory scene for/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /show animation/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guide' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Book appearance/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Go to Run' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Code language' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Two Sum video, coming soon' })).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'Learning steps' })).toBeNull();
    const pager = screen.getByLabelText('Problem pagination');
    expect(pager).toBeTruthy();
    expect(pager.classList.contains('problem-book-masthead__pager')).toBe(true);
    expect(pager.textContent?.replace(/\s+/g, '')).toContain('14of401');
    const masthead = container.querySelector('.problem-book-masthead');
    expect(masthead).toBeTruthy();
    expect(masthead?.classList.contains('problem-book-masthead--has-meta')).toBe(true);
    const briefLeaf = masthead?.querySelector('.problem-book-masthead__leaf--brief');
    const asideLeaf = masthead?.querySelector('.problem-book-masthead__leaf--aside');
    expect(briefLeaf).toBeTruthy();
    expect(asideLeaf).toBeTruthy();
    expect(briefLeaf?.querySelector('.problem-book-masthead__title-row')).toBeTruthy();
    const titleIcon = briefLeaf?.querySelector('.problem-book-masthead__icon');
    expect(titleIcon).toBeTruthy();
    expect(titleIcon?.tagName.toLowerCase()).toBe('svg');
    expect(briefLeaf?.querySelector('.problem-book-masthead__title')).toBeTruthy();
    expect(briefLeaf?.querySelector('.problem-book-masthead__meta')).toBeTruthy();
    expect(asideLeaf?.querySelector('.problem-book-masthead__stages')).toBeNull();
    const tools = asideLeaf?.querySelector('.problem-book-masthead__tools');
    const save = tools?.querySelector('.problem-book-masthead__save');
    const tags = tools?.querySelector('.problem-book-masthead__tags');
    const orbit = tools?.querySelector('.problem-book-masthead__orbit');
    expect(save?.classList.contains('orb-tool--label')).toBe(true);
    expect(save?.textContent).toContain('Save');
    expect(tags?.classList.contains('orb-tool--label')).toBe(true);
    expect(tags?.textContent).toContain('Tags');
    expect(orbit?.textContent).toBe('Comments');
    const advance = tools?.querySelector('.problem-book-masthead__advance');
    expect(tools?.querySelector('.problem-book-masthead__guide')).toBeNull();
    expect(tools?.querySelector('.problem-book-masthead__appearance')).toBeNull();
    expect(tools?.querySelector('.problem-book-masthead__language')).toBeNull();
    expect(advance).toBeNull();
    expect(tools?.querySelector('.problem-book-masthead__pager')).toBe(pager);
    expect(asideLeaf?.children[0]).toBe(tools);
    expect([...masthead!.children].map((child) => child.getAttribute('class') ?? '')).toEqual([
      expect.stringContaining('problem-book-masthead__leaf--brief'),
      expect.stringContaining('problem-book-masthead__leaf--aside'),
    ]);
  });

  it('puts the animation opener beside the pager when the problem has a replay', () => {
    mocks.itemId = 'binary-search';
    mocks.pluginId = 'binary-search';
    const { container } = render(<ProblemBookMasthead />);

    const opener = screen.getByRole('button', { name: 'Show animation' });
    const tools = container.querySelector(
      '.problem-book-masthead__leaf--aside .problem-book-masthead__tools',
    );
    expect(opener.classList.contains('problem-book-masthead__anim')).toBe(true);
    expect(opener.parentElement).toBe(tools);
    expect(screen.getByLabelText('Problem pagination').nextElementSibling).toBe(opener);
  });

  it('renders the P monogram beside the title', () => {
    const { container } = render(<ProblemBookMasthead />);
    const titleIcon = container.querySelector('.problem-book-masthead__icon');
    expect(titleIcon?.tagName.toLowerCase()).toBe('svg');
    expect(titleIcon?.getAttribute('data-testid')).toBe('problem-mark');
  });

  it('shows plugin Big-O on a read-tier surface', () => {
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemBookMasthead />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.getByRole('button', { name: 'Time O(n)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Space O(1)' })).toBeTruthy();
  });
});
