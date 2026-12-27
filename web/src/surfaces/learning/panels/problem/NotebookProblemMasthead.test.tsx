/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { setStudioSpineApi } from '@/store/study/studioSpineStore';
import { PracticeAccessContext } from '@/surfaces/learning/learn/premium/practiceAccess';
import { registerProblemSimilarDialog } from '@/lib/memory/memoryRoomHost';
import { NotebookProblemMasthead } from './NotebookProblemMasthead';

// Routing registers the similar-problems dialog; without one the button hides.
registerProblemSimilarDialog(() => Promise.resolve({ default: () => null }));

vi.mock(
  '@/content/companyInterviewData',
  () => import('@/content/companyInterviewData.testSupport'),
);

const mocks = vi.hoisted(() => ({
  openPatternLesson: vi.fn(),
  onSelect: vi.fn(),
  selectedPatternLessonId: null as string | null,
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
          id: 'two-sum-sorted',
          title: 'Two sum II (sorted)',
          timeComplexity: 'O(n)',
          spaceComplexity: 'O(1)',
        },
        inputs: [],
        tabs: [],
        wires: {},
        code: { lang: 'go', text: 'package main' },
        record: () => [],
        View: () => null,
      },
      item: {
        id: 'two-sum-sorted',
        pluginId: 'two-sum-sorted',
        kind: 'problem',
        title: 'Two sum II (sorted)',
        summary: 'Two pointers from both ends of a sorted array.',
        tags: ['array', 'two-pointers'],
        difficulty: 'Medium',
        status: 'todo',
        prereqs: [],
        courseId: 'algorithms',
        topicId: 'arrays',
      },
      selectedPatternLessonId: mocks.selectedPatternLessonId,
    }),
  };
});

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => ({
    activeItemId: 'two-sum-sorted',
    openProblem: vi.fn(),
  }),
  useWorkspaceNavigation: () => ({
    activeItemId: 'two-sum-sorted',
    openProblem: vi.fn(),
  }),
  useOptionalWorkspaceNavigation: () => ({
    activeItemId: 'two-sum-sorted',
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

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: {
      items: [{ id: 'two-sum-sorted', title: 'Two sum II (sorted)', pluginId: 'two-sum-sorted' }],
      requiredItems: [],
      getItem: () => null,
      breadcrumb: () => ({}),
      adjacent: () => ({
        prev: { id: 'a', title: 'A' },
        next: { id: 'c', title: 'C' },
        index: 101,
        total: 394,
      }),
      curriculumAdjacent: () => ({ total: 0 }),
    },
  }),
}));

vi.mock('@/store/study/studioStageCarry', () => ({
  carryCurrentStage: vi.fn(),
}));

vi.mock('@/surfaces/learning/sync/useProblemBrief', () => ({
  useProblemBrief: () => ({ brief: { pattern: 'Two pointers' }, retry: vi.fn() }),
}));

const similarKin = vi.hoisted(() => ({ value: true }));

// The offer also counts curated two-pointer kin, which this fixture's problem
// always has, so "nothing is similar" has to be stated at the hook.
vi.mock('@/surfaces/learning/learn/similar/useSimilarDialogNeighbours', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/surfaces/learning/learn/similar/useSimilarDialogNeighbours')
  >()),
  useSimilarProblemsOffered: () => similarKin.value,
}));

vi.mock('@/content/similarProblems', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/similarProblems')>();
  return {
    ...actual,
    hasGeneratedSimilarKin: () => similarKin.value,
    useSimilarProblems: () => [
      {
        itemId: 'three-sum',
        title: '3Sum',
        relation: 'pattern' as const,
        relationLabel: 'Same pattern',
      },
    ],
  };
});

describe('NotebookProblemMasthead', () => {
  afterEach(() => {
    cleanup();
    similarKin.value = true;
    mocks.openPatternLesson.mockReset();
    mocks.onSelect.mockReset();
    mocks.selectedPatternLessonId = null;
    setStudioSpineApi(null);
    localStorage.clear();
  });

  it('hand-letters the chapter header while keeping every standard control', () => {
    setStudioSpineApi({
      presentNodeIds: new Set(['overview', 'run']),
      activeNodeId: 'overview',
      completedNodeIds: new Set(),
      onSelect: mocks.onSelect,
    });

    const { container } = render(<NotebookProblemMasthead />);

    expect(screen.getByRole('heading', { level: 1, name: 'Two sum II (sorted)' })).toBeTruthy();
    expect(container.querySelector('.nb-masthead__eyebrow')).toBeNull();
    expect(container.querySelector('.nb-problem-masthead__tab')).toBeNull();
    expect(screen.queryByText('Code Problem')).toBeNull();
    expect(screen.queryByText(/Array & Two Pointers/i)).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Code language' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Problem brief language' })).toBeNull();
    expect(container.querySelector('.nb-masthead__title')).toBeTruthy();
    expect(container.querySelector('[data-testid="problem-mark"]')).toBeTruthy();
    const headline = container.querySelector('.nb-masthead__headline');
    expect(headline?.querySelector('.nb-masthead__headline-copy .nb-masthead__title')).toBeTruthy();
    expect(headline?.querySelector('.problem-book-masthead__companies')).toBeNull();
    expect(
      headline?.querySelector('.nb-masthead__title-row .nb-masthead__title-marks'),
    ).toBeTruthy();
    expect(
      container.querySelector('.nb-masthead__title-row .problem-book-masthead__save'),
    ).toBeTruthy();
    expect(
      container.querySelector('.nb-masthead__title-row .problem-book-masthead__tags'),
    ).toBeTruthy();
    const marks = container.querySelectorAll('.nb-masthead__title-row .nb-masthead__title-marks');
    expect(marks[0]?.querySelector('.problem-book-masthead__tags')).toBeTruthy();
    expect(marks[0]?.querySelector('.problem-book-masthead__save')).toBeTruthy();
    expect(marks[0]?.querySelector('.problem-book-masthead__list')).toBeTruthy();
    expect(marks[0]?.querySelector('.problem-book-masthead__similar')).toBeNull();
    const flow = container.querySelector('.nb-masthead__title-flow');
    expect(flow?.firstElementChild?.classList.contains('nb-masthead__title')).toBe(true);
    expect(flow?.lastElementChild).toBe(marks[0]);
    expect(marks[1]?.closest('.nb-masthead__title-flow')).toBeNull();
    expect(marks[1]?.classList.contains('nb-masthead__title-marks--end')).toBe(true);
    expect(marks[1]?.querySelector('.problem-book-masthead__similar')).toBeTruthy();
    expect(
      Array.from(marks[1]?.querySelectorAll('.nb-masthead__title-action-label') ?? []).map(
        (label) => label.textContent,
      ),
    ).toEqual(['Similar', 'Doodles']);
    expect(marks[0]?.querySelector('.nb-masthead__title-action-label')).toBeNull();
    expect(container.querySelector('.nb-masthead__title-marks .orb-tool__caption')).toBeNull();
    expect(container.querySelector('.problem-book-masthead__companies')).toBeTruthy();
    expect(container.querySelector('.nb-squiggle')).toBeTruthy();
    expect(container.querySelector('.nb-confetti')).toBeNull();
    expect(container.querySelector('.nb-critter')).toBeTruthy();

    expect(container.querySelector('.nb-masthead__badge')).toBeNull();

    expect(screen.queryByRole('button', { name: /Memory scene for/ })).toBeNull();
    // Memory-room chip is payload-gated (404 in this fixture). Animation opener
    // still leads the headline actions.
    const anim = container.querySelector('.nb-masthead__title-actions .two-sum-steps__anim-btn');
    expect(anim).toBeTruthy();
    expect(anim?.getAttribute('aria-label')).toBe('Show animation');
    const firstAction = container.querySelector('.nb-masthead__title-actions')?.children[0];
    expect(firstAction?.children[0]).toBe(anim);
    expect(
      Array.from(
        container.querySelectorAll('.nb-masthead__title-actions .nb-masthead__title-action-label'),
      ).map((label) => label.textContent),
    ).toEqual(['Animate', 'Memory Room', 'Games']);
    expect(anim?.closest('.nb-problem-masthead__leaf--aside')).toBeTruthy();
    expect(
      container.querySelector('.nb-masthead__title-actions .problem-book-masthead__dojo'),
    ).toBeNull();
    expect(
      container.querySelector('.problem-book-masthead__tools .problem-book-masthead__scene'),
    ).toBeNull();
    expect(
      container.querySelector('.problem-book-masthead__tools .problem-book-masthead__dojo'),
    ).toBeNull();
    expect(
      container.querySelector('.problem-book-masthead__tools .problem-book-masthead__save'),
    ).toBeNull();
    expect(
      container.querySelector('.problem-book-masthead__tools .problem-book-masthead__tags'),
    ).toBeNull();

    // The catalog pager lives at the foot of the book, not the masthead.
    expect(screen.queryByLabelText('Problem pagination')).toBeNull();
    expect(container.querySelector('.nb-masthead__binding')).toBeNull();
    expect(container.querySelector('.nb-masthead__folio')).toBeNull();
    expect(
      container.querySelector('.nb-masthead__title-actions .problem-book-masthead__orbit'),
    ).toBeNull();
    expect(screen.queryByText('Comments')).toBeNull();

    const masthead = container.querySelector('.problem-book-masthead');
    const brief = container.querySelector('.problem-book-masthead__leaf--brief');
    const aside = container.querySelector('.nb-problem-masthead__leaf--aside');
    expect(masthead?.children[0]).toBe(brief);
    expect(masthead?.children[1]).toBe(aside);

    expect(aside?.querySelector('.problem-book-masthead__meta')).toBeTruthy();
    expect(brief?.querySelector('.problem-book-masthead__meta')).toBeNull();
    expect(brief?.querySelector('.problem-book-masthead__companies')).toBeTruthy();
    expect(screen.getByLabelText('Problem learning summary')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Difficulty Medium' })).toBeTruthy();
    expect(screen.getByText('O(n)')).toBeTruthy();
    expect(screen.getByText('O(1)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Guide' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Book appearance/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Go to Run' })).toBeNull();
    expect(
      container.querySelector('.problem-book-masthead__tools .problem-book-masthead__advance'),
    ).toBeNull();
    expect(container.querySelector('.nb-masthead__summary')?.textContent).toContain(
      'Two pointers from both ends',
    );
  });

  it('drops the Similar icon and its word when nothing is similar', () => {
    similarKin.value = false;
    const { container } = render(<NotebookProblemMasthead />);
    expect(container.querySelector('.problem-book-masthead__similar')).toBeNull();
    expect(
      Array.from(
        container.querySelectorAll(
          '.nb-masthead__title-marks--end .nb-masthead__title-action-label',
        ),
      ).map((label) => label.textContent),
    ).toEqual(['Doodles']);
  });

  it('runs the chip control when the label is clicked', () => {
    const { container } = render(<NotebookProblemMasthead />);
    const actions = container.querySelectorAll('.nb-masthead__title-action');
    expect(actions.length).toBeGreaterThan(0);
    let forwarded = 0;
    for (const action of actions) {
      const control = action.querySelector<HTMLButtonElement | HTMLAnchorElement>('button, a');
      const label = action.querySelector('.nb-masthead__title-action-label');
      if (!control || !label) continue;
      const click = vi.spyOn(control, 'click').mockImplementation(() => {});
      fireEvent.click(label);
      expect(click).toHaveBeenCalledTimes(1);
      click.mockRestore();
      forwarded += 1;
    }
    expect(forwarded).toBeGreaterThan(0);
  });

  it('shows plugin Big-O on a read-tier surface', () => {
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <NotebookProblemMasthead />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.getByRole('button', { name: 'Time O(n)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Space O(1)' })).toBeTruthy();
  });

  it('keeps the Animate glyph and pins the Pro lock badge to it on a locked problem', () => {
    const { container } = render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <NotebookProblemMasthead />
      </PracticeAccessContext.Provider>,
    );
    const animate = container.querySelector<HTMLButtonElement>('[data-animation-locked]');
    expect(animate).toBeTruthy();
    expect(animate!.classList.contains('pro-lock-host')).toBe(true);
    expect(animate!.querySelector('.two-sum-steps__anim-glyph.lucide-film')).toBeTruthy();
    expect(animate!.querySelector('[data-pro-lock]')).toBeTruthy();
  });

  it('leaves Scratch and the Canvas menu to the desk crumb row', () => {
    const { container } = render(<NotebookProblemMasthead />);
    expect(container.querySelector('.problem-book-masthead__scratch')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Study canvas' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Canvas options' })).toBeNull();
  });
});
