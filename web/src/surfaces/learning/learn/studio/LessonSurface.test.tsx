/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Profiler } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { CourseDef, Item } from '@/content';
import { packCourses, packLessonById } from '@/plugins/authoringCatalog.testSupport';

const goLangTinyCourse = packCourses.find((course) => course.id === 'golang-tiny')!;
const javaMicroCodingCourse = packCourses.find((course) => course.id === 'java-micro-coding')!;
const pythonMicroCodingCourse = packCourses.find((course) => course.id === 'python-micro-coding')!;

const mocks = vi.hoisted(() => {
  const breadcrumb = vi.fn();
  const curriculumAdjacent = vi.fn();
  const getItem = vi.fn();
  const catalogStub = {
    items: [] as { id: string; pluginId?: string }[],
    courses: [] as CourseDef[],
    requiredItems: [] as { id: string }[],
    adjacent: () => ({ index: null as number | null, total: 0 }),
    curriculumAdjacent,
    breadcrumb,
    getItem,
    getCourse: () => undefined,
  };
  return {
    backToBrowse: vi.fn(),
    coachAvailable: false,
    breadcrumb,
    catalogSource: 'api' as 'api' | 'static',
    catalogStub,
    curriculumAdjacent,
    enterCourseMap: vi.fn(),
    enterBrowse: vi.fn(),
    enterStore: vi.fn(),
    getItem,
    getLesson: vi.fn(),
    isPublicOfflineLessonItem: vi.fn(),
    lessonFromBody: vi.fn(),
    loadOfflineLesson: vi.fn(),
    markRead: vi.fn(),
    recordLearningEvent: vi.fn(),
    stableLearningEventId: vi.fn(() => '11111111-1111-5111-8111-111111111111'),
    openProblem: vi.fn(),
    openAuthDialog: vi.fn(),
    meError: false,
    includeMe: false,
    me: null as { plan_id: string } | null,
    refreshEntitlements: vi.fn(async () => undefined),
    auth: {
      profile: null as { id: string; plan_id?: string; subscription_status?: string } | null,
      isAnonymous: true,
    },
    pullContentItem: vi.fn(),
    pullContentItemResult: vi.fn(),
    unmarkRead: vi.fn(),
    readingDone: false,
    resolvedComplete: false,
    lesson: {
      id: 'sorting-lesson',
      title: 'Sorting by invariant',
      summary: 'Choose the guarantee that fits the input.',
      estimatedMinutes: 8,
      tags: ['arrays', 'sorting'],
      blocks: [
        { kind: 'prose', text: 'Start with the **invariant**.' },
        { kind: 'heading', level: 2, text: 'Core idea' },
        { kind: 'prose', text: 'Track the solved region.' },
      ],
    },
  };
});

// The masthead's memory-room button now follows the problem's own access, so an
// open item would fetch its room on render. These tests are not about rooms —
// hold the payload idle, which is the state they were written against.
// The guide aside now carries the orbit trigger, whose first read is a network
// call. These tests are not about reactions — keep it out.
vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({
  OrbitButton: () => null,
}));

vi.mock('@/surfaces/learning/learn/ai/AiCoachPanel', () => ({
  AiCoachPanel: ({ item, context }: { item: Item; context: string }) => (
    <div data-testid="ai-coach-panel" data-item-id={item.id} data-context={context} />
  ),
}));

vi.mock('@/surfaces/learning/learn/ai/useAiCoachAvailable', () => ({
  useAiCoachAvailable: () => mocks.coachAvailable,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@linearbits/shared/billing/EntitlementsProvider')>();
  return {
    ...actual,
    useOptionalEntitlements: () =>
      mocks.includeMe
        ? { meError: mocks.meError, me: mocks.me, refresh: mocks.refreshEntitlements }
        : { meError: mocks.meError, refresh: mocks.refreshEntitlements },
  };
});

vi.mock('@/store/workspace', () => {
  const workspace = {
    activeItemId: 'sorting-lesson',
    backToBrowse: mocks.backToBrowse,
    enterBrowse: mocks.enterBrowse,
    enterCourseMap: mocks.enterCourseMap,
    openProblem: mocks.openProblem,
    enterStore: mocks.enterStore,
  };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useOptionalWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});

vi.mock('@/store/persistence', () => ({
  markRead: mocks.markRead,
  unmarkRead: mocks.unmarkRead,
  useReadings: () => ({ readings: {} }),
  useReadingDone: () => mocks.readingDone,
  readFor: () => false,
}));

// The shared resolver is the completion verdict the map and course progress read.
vi.mock('@/store/study', () => ({
  useLearningStateResolver: () => () => ({
    attempted: mocks.readingDone,
    completed: mocks.resolvedComplete,
    mastered: mocks.resolvedComplete,
    status: mocks.resolvedComplete ? 'mastered' : mocks.readingDone ? 'in-progress' : 'not-started',
    countsTowardCompletion: mocks.resolvedComplete,
  }),
}));

vi.mock('@/store/persistence/learningEventQueue', () => ({
  recordLearningEvent: mocks.recordLearningEvent,
  stableLearningEventId: mocks.stableLearningEventId,
}));

vi.mock('@/platform/api/contentApi', () => ({
  pullContentItemResult: mocks.pullContentItemResult,
  clearContentProblemCache: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => mocks.auth,
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => mocks.openAuthDialog(...args),
}));

vi.mock('@/content/lessonBody', () => ({
  lessonFromBody: mocks.lessonFromBody,
}));

vi.mock('@/content/offlineLessonSnapshot', () => ({
  isPublicOfflineLessonItem: mocks.isPublicOfflineLessonItem,
  loadOfflineLesson: mocks.loadOfflineLesson,
}));

// Only the catalog itself is stubbed. Keeping the rest of the module real means
// importers that reach for other exports at module scope (unlock.ts subscribes
// on import) cannot break this suite from a distance. `useLiveCatalog` must
// hand back the same stub: subscribed children (crumb, surface bar) read
// through it, and the real hook would leak the module's boot catalog instead.
vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  catalog: mocks.catalogStub,
  useLiveCatalog: () => mocks.catalogStub,
}));

vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  usePlan: () => ({ isRunning: false }),
  usePlanRunState: () => ({ isRunning: false }),
}));

vi.mock('@/content/catalogLive', () => ({
  // Live/API-sourced catalog by default — trusts embedded lesson bodies like a
  // fully-booted app. Paywall-fallback tests override `item.locked` directly.
  useCatalog: () => ({
    catalog: mocks.catalogStub,
    source: mocks.catalogSource,
    catalogSource: mocks.catalogSource,
    loading: false,
    error: null,
    catalogError: null,
    refresh: vi.fn(),
  }),
}));

const inline = vi.hoisted(() => ({ calls: 0 }));
vi.mock('@linearbits/shared/lessons/inlineMarkdown', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/shared/lessons/inlineMarkdown')>();
  return {
    ...actual,
    tokenizeInlineMarkdown: (text: string) => {
      inline.calls += 1;
      return actual.tokenizeInlineMarkdown(text);
    },
  };
});

vi.mock('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: ({ code, itemId }: { code: string; itemId: string }) => (
    <pre data-testid={`typealong-${itemId}`}>{code}</pre>
  ),
}));

vi.mock('@/surfaces/learning/learn/studio/components/runner', () => ({
  LessonRunnableSnippet: ({ itemId }: { itemId: string }) => (
    <div data-testid={`runner-${itemId}`} />
  ),
}));

vi.mock('@/surfaces/learning/learn/studio/go-tiny/GoLessonVisual', () => ({
  GoLessonVisual: ({ lessonId, rows }: { lessonId: string; rows: string[][] }) => (
    <div data-testid={`go-visual-${lessonId}`}>{rows.length}</div>
  ),
}));

import {
  clearContentBodyCaches,
  resetContentBodyCacheForTests,
} from '@/platform/api/contentBodyCache';
import { LessonSurface } from './LessonSurface';
import { setNotebookSkinEnabled } from '@/lib/content/notebookSkin';

/** The classic reading and standard book views now show only with the notebook skin off. */
function withNotebookSkinOff() {
  setNotebookSkinEnabled(false);
}

const item: Item = {
  id: 'sorting-lesson',
  kind: 'reading',
  title: 'Sorting by invariant',
  tags: ['arrays', 'sorting'],
  status: 'todo',
  prereqs: [],
  courseId: 'data-structures',
  topicId: 'sorting',
  curriculumRole: 'core',
  requiredForCompletion: true,
  skillIds: ['sorting'],
  learningObjectives: ['Explain sorting invariants.'],
  contentVersion: 'v1',
  estimatedMinutes: 8,
  lessonBody: {},
};

const MICRO_CODING_COURSES: Array<{
  course: CourseDef;
  language: 'Go' | 'Java' | 'Python';
}> = [
  { course: goLangTinyCourse, language: 'Go' },
  { course: javaMicroCodingCourse, language: 'Java' },
  { course: pythonMicroCodingCourse, language: 'Python' },
];

function resolveCourseItems(course: CourseDef): Item[] {
  return course.topics.flatMap((topic) =>
    topic.items.map((definition) => ({
      ...item,
      ...definition,
      id: definition.id,
      title: definition.title ?? definition.id,
      tags: definition.tags ?? [],
      status: definition.status ?? 'todo',
      prereqs: definition.prereqs ?? [],
      courseId: course.id,
      topicId: topic.id,
      curriculumRole: definition.curriculumRole ?? 'core',
      requiredForCompletion: definition.requiredForCompletion ?? true,
      skillIds: definition.skillIds ?? [],
      learningObjectives: definition.learningObjectives ?? [],
      contentVersion: definition.contentVersion ?? 'test',
      lessonBody: { ...packLessonById.get(definition.id) },
    })),
  );
}

describe('LessonSurface', () => {
  // The book leaves, the notebook skin and lesson snippets are lazy chunks. A
  // cold transform of them outlasted the default findBy / waitFor timeout, and
  // which test paid it depended on run order — load them once up front.
  beforeAll(async () => {
    await Promise.all([
      import('./LessonBookView'),
      import('./notebook/NotebookLessonView'),
      import('./components/runner/LessonRunnableSnippet'),
    ]);
  }, 60_000);

  afterEach(() => setNotebookSkinEnabled(true));

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.profile = null;
    mocks.auth.isAnonymous = true;
    mocks.coachAvailable = false;
    mocks.meError = false;
    mocks.includeMe = false;
    mocks.me = null;
    mocks.readingDone = false;
    mocks.resolvedComplete = false;
    resetContentBodyCacheForTests();
    mocks.curriculumAdjacent.mockReturnValue({
      prev: { id: 'bubble-sort', title: 'Bubble sort' },
      next: { id: 'insertion-sort', title: 'Insertion sort' },
    });
    mocks.breadcrumb.mockReturnValue({
      course: { id: 'arrays', title: 'Arrays' },
      topic: { title: 'Sorting' },
    });
    mocks.getItem.mockReturnValue(undefined);
    mocks.getLesson.mockReturnValue(mocks.lesson);
    mocks.lessonFromBody.mockImplementation((lessonId: string) => mocks.getLesson(lessonId));
    mocks.catalogSource = 'api';
    mocks.isPublicOfflineLessonItem.mockReturnValue(false);
    mocks.loadOfflineLesson.mockResolvedValue(null);
    mocks.pullContentItem.mockResolvedValue(null);
    mocks.pullContentItemResult.mockImplementation(async (id: string) => {
      try {
        return { ok: true as const, status: 200, data: await mocks.pullContentItem(id) };
      } catch (error) {
        return {
          ok: false as const,
          status: 0,
          error: error instanceof Error ? error.message : 'Network error',
        };
      }
    });
  });

  it('renders the shared two-column lesson guide and completion actions', () => {
    withNotebookSkinOff();
    mocks.auth.profile = { id: 'pro-learner', plan_id: 'pro', subscription_status: 'active' };
    mocks.auth.isAnonymous = false;
    const { container } = render(<LessonSurface item={item} />);

    expect(container.querySelector('.lesson-layout')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Library' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Arrays' }));
    expect(mocks.enterCourseMap).toHaveBeenCalledWith('arrays');
    fireEvent.click(screen.getByRole('button', { name: 'Library' }));
    expect(mocks.backToBrowse).toHaveBeenCalledOnce();
    expect(screen.getByText('Sorting').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('complementary', { name: 'Lesson guide' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Lesson outline' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '01 Core idea' }).getAttribute('href')).toBe(
      '#lesson-core-idea-1',
    );

    const completeButton = screen.getByRole('button', { name: 'Mark as read' });
    expect(completeButton.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(completeButton);
    expect(mocks.markRead).toHaveBeenCalledWith('sorting-lesson');
    expect(mocks.recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: '11111111-1111-5111-8111-111111111111',
        itemId: 'sorting-lesson',
        source: 'lesson',
      }),
    );
    // Prev/next for book-page lessons live on the masthead binding
    // (ProblemPager); classic lessons keep StudioTopBar.
    expect(screen.queryByRole('navigation', { name: 'Lesson navigation' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Lesson pagination' })).toBeNull();
  });

  it('jumps to a heading and returns to the start without marking a lesson read', () => {
    withNotebookSkinOff();
    const { container } = render(<LessonSurface item={item} />);
    const scroll = container.querySelector<HTMLElement>('.lesson-surface__scroll')!;
    const spreadPages = container.querySelector<HTMLElement>('.overview-book-spread__pages')!;
    fireEvent.change(screen.getByRole('combobox', { name: 'Jump to section' }), {
      target: { value: 'lesson-core-idea-1' },
    });
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Core idea' }));
    scroll.scrollTop = 200;
    spreadPages.scrollTop = 200;
    fireEvent.click(screen.getByRole('button', { name: 'Top' }));
    expect(scroll.scrollTop).toBe(0);
    expect(spreadPages.scrollTop).toBe(0);
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Sorting by invariant' }),
    );
    expect(mocks.markRead).not.toHaveBeenCalled();
  });

  it('says a read lesson still needs its type-along pass until the resolver counts it complete', () => {
    withNotebookSkinOff();
    mocks.auth.profile = { id: 'pro-learner', plan_id: 'pro', subscription_status: 'active' };
    mocks.auth.isAnonymous = false;
    mocks.readingDone = true;
    mocks.resolvedComplete = false;
    const { rerender } = render(<LessonSurface item={item} />);

    const pending = screen.getByRole('button', { name: 'Read · type along a snippet to finish' });
    expect(pending.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('Lesson complete')).toBeNull();
    expect(screen.getByText('Type along to finish')).toBeTruthy();
    // Clicking a read lesson unmarks it, as before; it never re-records the read.
    fireEvent.click(pending);
    expect(mocks.unmarkRead).toHaveBeenCalledWith('sorting-lesson');
    expect(mocks.markRead).not.toHaveBeenCalled();

    mocks.resolvedComplete = true;
    rerender(<LessonSurface item={{ ...item }} />);
    expect(screen.getByRole('button', { name: 'Lesson complete' })).toBeTruthy();
    expect(screen.queryByText('Read · type along a snippet to finish')).toBeNull();
  });

  it('keeps lesson coaching in a closed popover until opened and hides it for locked content', async () => {
    withNotebookSkinOff();
    mocks.coachAvailable = true;
    const { rerender } = render(<LessonSurface item={item} />);
    const trigger = screen.getByRole('button', { name: 'Ask AI Coach' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('ai-coach-panel')).toBeNull();

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const dialog = await screen.findByRole('dialog', { name: 'AI Coach' });
    const panel = screen.getByTestId('ai-coach-panel');
    expect(dialog.contains(panel)).toBe(true);
    expect(panel.getAttribute('data-context')).toBe('lesson');
    expect(panel.getAttribute('data-item-id')).toBe(item.id);

    rerender(<LessonSurface item={{ ...item, locked: true, unlock: { min_plan: 'pro' } }} />);
    expect(screen.queryByRole('button', { name: 'Ask AI Coach' })).toBeNull();
    expect(screen.queryByTestId('ai-coach-panel')).toBeNull();
  });

  it('keeps one on-demand Coach entry visible in the book layout', async () => {
    mocks.coachAvailable = true;
    const bookItem = { ...item, id: 'arrays-two-pointer-sorted' };
    const { rerender } = render(<LessonSurface item={bookItem} />);

    const coachTools = await screen.findByRole('region', { name: 'Lesson Coach tools' });
    const trigger = screen.getByRole('button', { name: 'Ask AI Coach' });
    expect(coachTools.contains(trigger)).toBe(true);
    expect(screen.getAllByRole('button', { name: 'Ask AI Coach' })).toHaveLength(1);
    expect(screen.queryByTestId('ai-coach-panel')).toBeNull();

    fireEvent.click(trigger);
    expect((await screen.findByTestId('ai-coach-panel')).getAttribute('data-context')).toBe(
      'lesson',
    );

    mocks.coachAvailable = false;
    rerender(<LessonSurface item={{ ...bookItem }} />);
    expect(screen.queryByRole('region', { name: 'Lesson Coach tools' })).toBeNull();
  });

  it('keeps lesson reading free while requiring an account to save completion', () => {
    withNotebookSkinOff();
    render(<LessonSurface item={item} />);
    expect(screen.getByRole('heading', { name: 'Sorting by invariant' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
    expect(mocks.markRead).not.toHaveBeenCalled();
    expect(mocks.openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'problem-marks' }),
    );
  });

  it('puts every lesson in the notebook lesson book: text page, code page, study row', async () => {
    const { container, rerender } = render(<LessonSurface item={item} />);
    expect(container.querySelector('.lesson-surface')?.getAttribute('data-lesson-skin')).toBe(
      'notebook',
    );
    expect(container.querySelector('.lesson-surface--book-pages')).toBeTruthy();
    await waitFor(() => expect(container.querySelector('.lesson-page--left')).toBeTruthy());
    expect(container.querySelector('.lesson-page--right')).toBeTruthy();
    expect(container.querySelector('.nb-masthead__title')?.textContent).toBe(
      'Sorting by invariant',
    );
    // The course names the eyebrow tab; the study row sits under the title.
    expect(container.querySelector('.nb-masthead__tab')?.textContent).toContain('Arrays');
    expect(screen.getByRole('group', { name: 'Study Sorting by invariant' })).toBeTruthy();

    rerender(
      <LessonSurface
        item={{
          ...item,
          id: 'java-micro-variable-shelf',
          courseId: 'java-micro-coding',
          topicId: 'java-values-types',
        }}
      />,
    );
    expect(await screen.findByText('Java', { selector: '.nb-masthead__language' })).toBeTruthy();
    expect(container.querySelector('.lesson-book-masthead__language')).toBeNull();
  });

  it('shows a notebook lesson’s Tech Encyclopedia chips once, in its masthead, for that lesson only', async () => {
    const { container, rerender } = render(
      <LessonSurface item={{ ...item, id: 'database-joins-and-anti-joins' }} />,
    );
    const chipRows = () => container.querySelectorAll('nav[aria-label="In the Tech Encyclopedia"]');
    expect(await screen.findByRole('link', { name: 'SQL' })).toBeTruthy();
    await act(async () => {
      await import('@/content/encyclopediaLessonLinks');
    });
    // The guide is still in the book as its narrow-width fallback; it repeats no chips.
    expect(container.querySelector('.lesson-guide--book-fallback')).toBeTruthy();
    expect(chipRows()).toHaveLength(1);
    expect(chipRows()[0]?.closest('.nb-masthead')).toBeTruthy();

    // Paging keeps the masthead mounted; an unlinked lesson shows no chips.
    rerender(<LessonSurface item={{ ...item, id: 'arrays-intro' }} />);
    await act(async () => {
      await import('@/content/encyclopediaLessonLinks');
    });
    expect(chipRows()).toHaveLength(0);
  });

  it('shows the Tech Encyclopedia chips in the lesson guide with the notebook skin off', async () => {
    withNotebookSkinOff();
    const { container } = render(
      <LessonSurface item={{ ...item, id: 'database-joins-and-anti-joins' }} />,
    );
    const sql = await screen.findByRole('link', { name: 'SQL' });
    expect(sql.closest('.lesson-guide')).toBeTruthy();
    expect(container.querySelectorAll('nav[aria-label="In the Tech Encyclopedia"]')).toHaveLength(
      1,
    );
  });

  it('uses facing book pages for the prototype, DP lessons, and every Micro Coding lesson with the notebook skin off', async () => {
    withNotebookSkinOff();
    const { container, rerender } = render(
      <LessonSurface item={{ ...item, id: 'arrays-two-pointer-sorted' }} />,
    );

    expect(container.querySelector('.lesson-surface--compact-grid')).toBeTruthy();
    expect(container.querySelector('.lesson-surface--book-pages')).toBeTruthy();
    await waitFor(() => expect(container.querySelector('.lesson-page--left')).toBeTruthy());
    expect(container.querySelector('.lesson-page--right')).toBeTruthy();
    expect(container.querySelector('.lesson-topbar--book-masthead')).toBeTruthy();
    expect(container.querySelector('.overview-book-shell')?.getAttribute('data-book-surface')).toBe(
      'lesson',
    );
    expect(screen.getByRole('navigation', { name: 'Lesson pages' })).toBeTruthy();
    expect(container.querySelectorAll('.book-section-shelf__section')).toHaveLength(2);
    expect(container.querySelector('.book-section-shelf__leaf--left')).toBeTruthy();
    expect(container.querySelector('.book-section-shelf__leaf--right')).toBeTruthy();
    expect(container.querySelector('.book-section-shelf__context')).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Read' })).toBeTruthy();
    expect(container.querySelector('.lesson-guide--book-fallback')).toBeTruthy();
    expect(
      screen.queryByRole('complementary', { name: 'Lesson guide', hidden: true }),
    ).toBeTruthy();

    for (const id of [
      'dp-overlapping-subproblems',
      'dp-1d-tables',
      'dp-2d-reconstruction',
    ] as const) {
      rerender(<LessonSurface item={{ ...item, id }} />);
      expect(container.querySelector('.lesson-surface--book-pages')).toBeTruthy();
      expect(container.querySelector('.lesson-page--left')).toBeTruthy();
      expect(container.querySelector('.lesson-page--right')).toBeTruthy();
    }

    rerender(
      <LessonSurface
        item={{
          ...item,
          id: 'go-tiny-variables-zero-values',
          courseId: 'golang-tiny',
          topicId: 'go-values-types',
        }}
      />,
    );
    expect(container.querySelector('.lesson-surface--book-pages')).toBeTruthy();
    expect(container.querySelector('.lesson-surface--micro-coding')).toBeTruthy();
    expect(container.querySelector('.lesson-surface')?.getAttribute('data-micro-language')).toBe(
      'go',
    );

    rerender(
      <LessonSurface
        item={{
          ...item,
          id: 'java-micro-variable-shelf',
          courseId: 'java-micro-coding',
          topicId: 'java-values-types',
        }}
      />,
    );
    expect(container.querySelector('.lesson-surface--book-pages')).toBeTruthy();
    expect(container.querySelector('.lesson-surface')?.getAttribute('data-micro-language')).toBe(
      'java',
    );

    rerender(
      <LessonSurface
        item={{
          ...item,
          id: 'python-micro-variable-shelf',
          courseId: 'python-micro-coding',
          topicId: 'python-values-types',
        }}
      />,
    );
    expect(container.querySelector('.lesson-surface--book-pages')).toBeTruthy();
    expect(container.querySelector('.lesson-surface')?.getAttribute('data-micro-language')).toBe(
      'python',
    );

    rerender(<LessonSurface item={item} />);
    expect(container.querySelector('.lesson-surface--compact-grid')).toBeFalsy();
    expect(container.querySelector('.lesson-surface--book-pages')).toBeFalsy();
    expect(container.querySelector('.lesson-surface--micro-coding')).toBeFalsy();
  });

  const MICRO_CODING_LESSON_COUNTS: Record<'Go' | 'Java' | 'Python', number> = {
    Go: 48,
    Java: 48,
    Python: 50,
  };

  it.each(MICRO_CODING_COURSES)(
    'renders every real $language Micro Coding lesson in the structural book shell',
    async ({ course, language }) => {
      const { lessonFromBody } =
        await vi.importActual<typeof import('@/content/lessonBody')>('@/content/lessonBody');
      const courseItems = resolveCourseItems(course).filter((item) => item.kind === 'reading');
      const allMicroCodingItems = MICRO_CODING_COURSES.flatMap(({ course: definition }) =>
        resolveCourseItems(definition).filter((item) => item.kind === 'reading'),
      );

      expect(allMicroCodingItems).toHaveLength(146);
      expect(courseItems).toHaveLength(MICRO_CODING_LESSON_COUNTS[language]);
      mocks.lessonFromBody.mockImplementation(lessonFromBody);
      mocks.getItem.mockImplementation((itemId: string) =>
        allMicroCodingItems.find((entry) => entry.id === itemId),
      );
      mocks.breadcrumb.mockImplementation((lessonId: string) => ({
        course,
        topic: course.topics.find((topic) => topic.items.some((entry) => entry.id === lessonId)),
        item: allMicroCodingItems.find((entry) => entry.id === lessonId),
      }));

      const [first, ...rest] = courseItems;
      const { container, rerender } = render(<LessonSurface item={first!} />);

      for (const [index, courseItem] of [first!, ...rest].entries()) {
        if (index > 0) rerender(<LessonSurface item={courseItem} />);
        const expectedLesson = packLessonById.get(courseItem.id);

        expect(expectedLesson, courseItem.id).toBeTruthy();
        await waitFor(() => {
          const mastheadTitle =
            container.querySelector('.nb-masthead__title') ??
            container.querySelector('.lesson-book-masthead__title');
          expect(mastheadTitle?.textContent, courseItem.id).toBe(expectedLesson!.title);
        });
        const root = container.querySelector('.lesson-surface');
        expect(root, courseItem.id).toBeTruthy();
        expect(root?.classList.contains('lesson-surface--micro-coding'), courseItem.id).toBe(true);
        expect(root?.classList.contains('lesson-surface--book-pages'), courseItem.id).toBe(true);
        expect(root?.getAttribute('data-micro-language'), courseItem.id).toBe(
          language.toLowerCase(),
        );
        expect(
          container.querySelector('.lesson-topbar--book-masthead'),
          courseItem.id,
        ).toBeTruthy();
        expect(container.querySelector('.lesson-page--left'), courseItem.id).toBeTruthy();
        expect(container.querySelector('.lesson-page--right'), courseItem.id).toBeTruthy();
        expect(
          container.querySelectorAll('.lesson-article__blocks .lesson-block').length,
          courseItem.id,
        ).toBe(expectedLesson!.blocks.length);
        const topicTitle = course.topics.find((topic) => topic.id === courseItem.topicId)?.title;
        const topicEl =
          container.querySelector('.lesson-book-masthead__topic') ??
          Array.from(container.querySelectorAll('.nb-masthead__eyebrow span')).find(
            (el) => el.textContent === topicTitle,
          );
        expect(topicEl?.textContent, courseItem.id).toBe(topicTitle);
        const progress = screen.queryByRole('progressbar', {
          name: `${language} course position`,
        });
        if (progress) {
          expect(progress.getAttribute('aria-valuenow'), courseItem.id).toBe(String(index + 1));
          expect(progress.getAttribute('aria-valuemax'), courseItem.id).toBe(
            String(courseItems.length),
          );
        } else {
          expect(
            screen.getByLabelText(`Lesson ${index + 1} of ${courseItems.length}`),
            courseItem.id,
          ).toBeTruthy();
        }
        expect(screen.queryByLabelText('Code language'), courseItem.id).toBeNull();
      }
    },
  );

  it('splits DP lesson blocks across left and right book pages', async () => {
    withNotebookSkinOff();
    mocks.getLesson.mockReturnValue({
      id: 'dp-1d-tables',
      title: 'Filling a 1-D table',
      summary: 'When one index of state is enough.',
      estimatedMinutes: 6,
      tags: ['dynamic-programming'],
      blocks: [
        {
          kind: 'prose',
          text: 'Many DP problems need only a single dimension of state.',
        },
        {
          kind: 'steps',
          steps: [{ title: 'Define', caption: 'State the meaning of dp[i].' }],
        },
        {
          kind: 'code',
          lang: 'go',
          code: 'func climbStairs(n int) int { return n }',
        },
        {
          kind: 'callout',
          tone: 'note',
          title: 'Rolling the array',
          text: 'Keep k variables instead of the whole array.',
        },
        {
          kind: 'keyPoints',
          points: ['One index of state ⇒ a 1-D table.'],
        },
        {
          kind: 'problemRef',
          itemId: 'climbing-stairs',
          note: 'Write the recurrence as a table first.',
        },
      ],
    });

    const { container } = render(<LessonSurface item={{ ...item, id: 'dp-1d-tables' }} />);
    await waitFor(() => expect(container.querySelector('.lesson-page--left')).toBeTruthy());

    const leftKinds = [...container.querySelectorAll('.lesson-page--left .lesson-block')].map(
      (block) => [...block.classList].find((c) => c.startsWith('lesson-block--')),
    );
    const rightKinds = [...container.querySelectorAll('.lesson-page--right .lesson-block')].map(
      (block) => [...block.classList].find((c) => c.startsWith('lesson-block--')),
    );

    expect(leftKinds).toEqual(['lesson-block--prose', 'lesson-block--steps', 'lesson-block--code']);
    fireEvent.click(screen.getByRole('button', { name: 'Code lab' }));
    expect(document.activeElement).toBe(container.querySelector('.lesson-block--code'));
    const rightPage = container.querySelector<HTMLElement>('.lesson-page--right')!;
    rightPage.scrollTop = 100;
    fireEvent.click(screen.getByRole('button', { name: 'Top' }));
    expect(rightPage.scrollTop).toBe(0);
    expect(container.querySelector('.lesson-page--left .lesson-block--lead')).toBeTruthy();
    expect(rightKinds).toEqual([
      'lesson-block--callout',
      'lesson-block--keyPoints',
      'lesson-block--problemRef',
    ]);
    expect(container.querySelector('.lesson-book-masthead__title')?.textContent).toBe(
      'Filling a 1-D table',
    );
    expect(container.querySelector('.lesson-book-masthead__summary')?.textContent).toBe(
      'When one index of state is enough.',
    );
    expect(container.querySelector('.lesson-page--left .lesson-hero')).toBeFalsy();
    expect(
      screen.queryByRole('complementary', { name: 'Lesson guide', hidden: true }),
    ).toBeTruthy();
    // Titled sections stay inline on the right leaf — no tab chrome hides them.
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(container.querySelector('.lesson-block--callout')?.textContent).toContain(
      'Rolling the array',
    );
    expect(screen.getByRole('button', { name: /climbing-stairs/i, hidden: true })).toBeTruthy();
  });

  it('keeps the DP close blocks partitioned onto facing pages', async () => {
    withNotebookSkinOff();
    mocks.getLesson.mockReturnValue({
      id: 'dp-overlapping-subproblems',
      title: 'Spotting overlapping subproblems',
      summary: 'The signal that a problem wants dynamic programming.',
      estimatedMinutes: 6,
      tags: ['dynamic-programming'],
      blocks: [
        {
          kind: 'callout',
          tone: 'note',
          title: 'Complexity',
          text: 'Naive Fibonacci takes O(2^n) time.',
        },
        {
          kind: 'callout',
          tone: 'remember',
          title: 'The DP question',
          text: 'What is the smallest piece of state that fully describes a subproblem?',
        },
        {
          kind: 'keyPoints',
          points: [
            'DP needs optimal substructure + overlapping subproblems.',
            'Start from brute-force recursion; overlap = repeated arguments.',
          ],
        },
        {
          kind: 'problemRef',
          itemId: 'climbing-stairs',
          note: 'The simplest overlapping-subproblem problem — try it before reading on.',
        },
      ],
    });

    const { container } = render(
      <LessonSurface item={{ ...item, id: 'dp-overlapping-subproblems' }} />,
    );
    await waitFor(() => expect(container.querySelector('.lesson-page--left')).toBeTruthy());

    const leftKinds = [...container.querySelectorAll('.lesson-page--left .lesson-block')].map(
      (block) => [...block.classList].find((c) => c.startsWith('lesson-block--')),
    );
    const rightKinds = [...container.querySelectorAll('.lesson-page--right .lesson-block')].map(
      (block) => [...block.classList].find((c) => c.startsWith('lesson-block--')),
    );

    expect(leftKinds).toEqual(['lesson-block--callout', 'lesson-block--callout']);
    expect(rightKinds).toEqual(['lesson-block--keyPoints', 'lesson-block--problemRef']);
    expect(container.querySelector('.lesson-surface--book-pages')).toBeTruthy();
    expect(screen.getByText('The DP question')).toBeTruthy();
    expect(screen.getByText('Key points')).toBeTruthy();
    expect(screen.getByRole('button', { name: /climbing-stairs/i })).toBeTruthy();
  });

  it('turns the Go syntax table into a visual model without changing other tables', async () => {
    mocks.getLesson.mockReturnValue({
      ...mocks.lesson,
      id: 'go-tiny-variables-zero-values',
      blocks: [
        { kind: 'heading', level: 2, text: 'Syntax you will recognize' },
        {
          kind: 'table',
          withHeadings: true,
          rows: [
            ['Go shape', 'Meaning'],
            ['`var count int`', 'Declare an integer initialized to zero.'],
          ],
        },
      ],
    });

    const { rerender } = render(
      <LessonSurface
        item={{
          ...item,
          id: 'go-tiny-variables-zero-values',
          courseId: 'golang-tiny',
          topicId: 'go-values-types',
        }}
      />,
    );
    await waitFor(() => {
      expect(
        screen.queryByTestId('go-visual-go-tiny-variables-zero-values') ||
          document.querySelector('.nb-cheatsheet'),
      ).toBeTruthy();
    });
    expect(screen.queryByRole('table')).toBeNull();

    rerender(<LessonSurface item={item} />);
    expect(screen.getByRole('table')).toBeTruthy();
  });

  it('uses the lesson runner only for explicitly runnable code blocks', async () => {
    mocks.getLesson.mockReturnValue({
      ...mocks.lesson,
      blocks: [
        { kind: 'code', id: 'read-only', lang: 'go', code: 'func helper() {}' },
        {
          kind: 'code',
          id: 'variables-basic',
          lang: 'go',
          code: 'package main\nfunc main() {}',
          run: {},
        },
      ],
    });

    render(<LessonSurface item={item} />);

    expect(await screen.findByTestId('typealong-lesson-sorting-lesson-read-only')).toBeTruthy();
    expect(await screen.findAllByRole('region', { name: 'Runnable go snippet' })).toHaveLength(1);
  });

  it('reloads a remote lesson when cached bodies are dropped', async () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.lessonFromBody.mockImplementation(
      (_lessonId: string, _title: string, _summary: string, _minutes: number, body: unknown) => {
        const text = (body as { text?: string } | null)?.text;
        if (!text) return null;
        return {
          ...mocks.lesson,
          blocks: [{ kind: 'heading', level: 2, text }],
        };
      },
    );
    mocks.pullContentItem.mockResolvedValue({
      id: remoteItem.id,
      lessonBody: { text: 'Locked lesson' },
    });

    render(<LessonSurface item={remoteItem} />);
    expect(await screen.findByRole('heading', { name: 'Locked lesson' })).toBeTruthy();

    mocks.pullContentItem.mockResolvedValue({
      id: remoteItem.id,
      lessonBody: { text: 'Unlocked lesson' },
    });
    act(() => {
      clearContentBodyCaches();
    });

    expect(await screen.findByRole('heading', { name: 'Unlocked lesson' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Locked lesson' })).toBeNull();
  });

  it('does not render the previous lesson body while paging to another lesson', async () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    const previousBody = { text: 'Previous lesson' };
    mocks.lessonFromBody.mockImplementation(
      (_lessonId: string, _title: string, _summary: string, _minutes: number, body: unknown) => {
        const text = (body as { text?: string } | null)?.text;
        return text ? { ...mocks.lesson, blocks: [{ kind: 'heading', level: 2, text }] } : null;
      },
    );
    mocks.pullContentItem.mockResolvedValueOnce({ id: remoteItem.id, lessonBody: previousBody });

    const { rerender } = render(<LessonSurface item={remoteItem} />);
    expect(await screen.findByRole('heading', { name: 'Previous lesson' })).toBeTruthy();

    mocks.lessonFromBody.mockClear();
    mocks.pullContentItem.mockReturnValue(new Promise(() => {}));
    rerender(<LessonSurface item={{ ...remoteItem, id: 'next-lesson', title: 'Next lesson' }} />);

    expect(screen.queryByRole('heading', { name: 'Previous lesson' })).toBeNull();
    expect(
      mocks.lessonFromBody.mock.calls.some(
        ([lessonId, , , , body]) => lessonId === 'next-lesson' && body === previousBody,
      ),
    ).toBe(false);
  });

  it('pages between embedded lessons without a loading commit or a remount of the page', async () => {
    mocks.lessonFromBody.mockImplementation(
      (_lessonId: string, _title: string, _summary: string, _minutes: number, body: unknown) => {
        const text = (body as { text?: string } | null)?.text;
        return text ? { ...mocks.lesson, blocks: [{ kind: 'heading', level: 2, text }] } : null;
      },
    );
    const painted: string[] = [];
    let container: HTMLElement | null = null;
    const view = render(
      <Profiler id="lesson" onRender={() => painted.push(container?.textContent ?? '')}>
        <LessonSurface item={{ ...item, lessonBody: { text: 'First embedded lesson' } }} />
      </Profiler>,
    );
    container = view.container;
    expect(await screen.findByRole('heading', { name: 'First embedded lesson' })).toBeTruthy();
    const article = view.container.querySelector('.lesson-article');
    expect(article).toBeTruthy();

    painted.length = 0;
    view.rerender(
      <Profiler id="lesson" onRender={() => painted.push(container?.textContent ?? '')}>
        <LessonSurface
          item={{
            ...item,
            id: 'next-lesson',
            title: 'Next lesson',
            lessonBody: { text: 'Second embedded lesson' },
          }}
        />
      </Profiler>,
    );

    expect(screen.getByRole('heading', { name: 'Second embedded lesson' })).toBeTruthy();
    expect(painted.length).toBeGreaterThan(0);
    expect(painted.every((text) => !text.includes('Loading lesson'))).toBe(true);
    expect(painted.every((text) => !text.includes('First embedded lesson'))).toBe(true);
    expect(view.container.querySelector('.lesson-article')).toBe(article);
    expect(mocks.pullContentItem).not.toHaveBeenCalled();
  });

  it('does not carry the previous lesson lock wall onto the next lesson', async () => {
    mocks.auth.profile = { id: 'user-1' };
    mocks.auth.isAnonymous = false;
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.lessonFromBody.mockImplementation(
      (_lessonId: string, _title: string, _summary: string, _minutes: number, body: unknown) =>
        body ? mocks.lesson : null,
    );
    mocks.pullContentItem.mockResolvedValueOnce({
      id: remoteItem.id,
      locked: true,
      unlock: { min_plan: 'pro' },
    });
    const painted: string[] = [];
    let container: HTMLElement | null = null;
    const view = render(
      <Profiler id="lesson" onRender={() => painted.push(container?.textContent ?? '')}>
        <LessonSurface item={remoteItem} />
      </Profiler>,
    );
    container = view.container;
    expect(await screen.findByRole('heading', { name: 'This lesson is part of Pro' })).toBeTruthy();

    painted.length = 0;
    mocks.pullContentItem.mockReturnValue(new Promise(() => {}));
    view.rerender(
      <Profiler id="lesson" onRender={() => painted.push(container?.textContent ?? '')}>
        <LessonSurface item={{ ...remoteItem, id: 'next-lesson', title: 'Next lesson' }} />
      </Profiler>,
    );

    expect(painted.length).toBeGreaterThan(0);
    expect(painted.every((text) => !text.includes('This lesson is part of Pro'))).toBe(true);
    expect(screen.getByRole('heading', { name: 'Loading lesson' })).toBeTruthy();
  });

  it('does not paint a stale body after the viewer cache is cleared', async () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.lessonFromBody.mockImplementation(
      (_lessonId: string, _title: string, _summary: string, _minutes: number, body: unknown) => {
        const text = (body as { text?: string } | null)?.text;
        return text ? { ...mocks.lesson, blocks: [{ kind: 'heading', level: 2, text }] } : null;
      },
    );
    mocks.pullContentItem.mockResolvedValueOnce({
      id: remoteItem.id,
      lessonBody: { text: 'Previous viewer lesson' },
    });
    const painted: string[] = [];
    let container: HTMLElement | null = null;
    const view = render(
      <Profiler id="lesson" onRender={() => painted.push(container?.textContent ?? '')}>
        <LessonSurface item={remoteItem} />
      </Profiler>,
    );
    container = view.container;
    expect(await screen.findByRole('heading', { name: 'Previous viewer lesson' })).toBeTruthy();

    painted.length = 0;
    mocks.pullContentItem.mockReturnValue(new Promise(() => {}));
    await act(async () => {
      clearContentBodyCaches();
      await Promise.resolve();
    });

    expect(painted.length).toBeGreaterThan(0);
    expect(painted.every((text) => !text.includes('Previous viewer lesson'))).toBe(true);
    expect(screen.getByRole('heading', { name: 'Loading lesson' })).toBeTruthy();
  });

  it('refetches an embedded lesson when cached bodies are dropped', async () => {
    const embedded = { ...item, lessonBody: { text: 'Guest lesson' } };
    mocks.lessonFromBody.mockImplementation(
      (_lessonId: string, _title: string, _summary: string, _minutes: number, body: unknown) => {
        const text = (body as { text?: string } | null)?.text;
        if (!text) return null;
        return {
          ...mocks.lesson,
          blocks: [{ kind: 'heading', level: 2, text }],
        };
      },
    );

    render(<LessonSurface item={embedded} />);
    expect(await screen.findByRole('heading', { name: 'Guest lesson' })).toBeTruthy();
    expect(mocks.pullContentItem).not.toHaveBeenCalled();

    mocks.pullContentItem.mockResolvedValue({
      id: embedded.id,
      lessonBody: { text: 'Member lesson' },
    });
    act(() => {
      clearContentBodyCaches();
    });

    expect(await screen.findByRole('heading', { name: 'Member lesson' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Guest lesson' })).toBeNull();
  });

  it('keeps a Micro Coding loading state inside the shared book shell', () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.getLesson.mockReturnValue(undefined);
    mocks.pullContentItem.mockReturnValue(new Promise(() => {}));

    const { container } = render(
      <LessonSurface
        item={{
          ...remoteItem,
          id: 'python-micro-variable-shelf',
          courseId: 'python-micro-coding',
          topicId: 'python-values-types',
        }}
      />,
    );

    expect(container.querySelector('.lesson-surface--micro-coding')).toBeTruthy();
    expect(container.querySelectorAll('.lesson-surface')).toHaveLength(1);
    expect(container.querySelector('.overview-book-shell')).toBeTruthy();
    expect(container.querySelector('.overview-book-spread__pages')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Loading lesson');
  });

  it.each([
    { label: 'standard', micro: false },
    { label: 'Micro Coding', micro: true },
  ])('shows a recoverable error for a $label lesson loading failure', async ({ micro }) => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.getLesson.mockReturnValue(undefined);
    mocks.pullContentItem.mockRejectedValue(new Error('offline'));

    const targetItem = micro
      ? {
          ...remoteItem,
          id: 'java-micro-variable-shelf',
          courseId: 'java-micro-coding',
          topicId: 'java-values-types',
        }
      : remoteItem;
    const { container } = render(<LessonSurface item={targetItem} />);

    const errorHeading = await screen.findByRole('heading', {
      name: 'Lesson could not be loaded',
    });
    const alert = errorHeading.closest('[role="alert"]');
    expect(alert).toBeTruthy();
    expect(alert?.getAttribute('aria-live')).toBeNull();
    expect(Boolean(container.querySelector('.lesson-surface--micro-coding'))).toBe(micro);
    expect(container.querySelector('.overview-book-shell')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    const backToLearning = await screen.findByRole('button', { name: 'Back to learning' });
    expect(mocks.pullContentItem).toHaveBeenCalledTimes(2);

    fireEvent.click(backToLearning);
    expect(mocks.backToBrowse).toHaveBeenCalledOnce();
  });

  it('does not load the offline snapshot while the item API is still pending', async () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.lessonFromBody.mockReturnValue(null);
    mocks.pullContentItem.mockReturnValue(new Promise(() => {}));

    render(<LessonSurface item={remoteItem} />);

    expect(await screen.findByRole('heading', { name: 'Loading lesson' })).toBeTruthy();
    expect(mocks.pullContentItem).toHaveBeenCalledOnce();
    expect(mocks.loadOfflineLesson).not.toHaveBeenCalled();
  });

  it('cancels the body request of a lesson the reader pages past', async () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.lessonFromBody.mockReturnValue(null);
    const signals = new Map<string, AbortSignal | undefined>();
    mocks.pullContentItemResult.mockImplementation(
      (id: string, init?: { signal?: AbortSignal }) => {
        signals.set(id, init?.signal);
        return new Promise(() => {});
      },
    );

    const { rerender } = render(<LessonSurface item={remoteItem} />);
    expect(await screen.findByRole('heading', { name: 'Loading lesson' })).toBeTruthy();
    expect(signals.get('sorting-lesson')?.aborted).toBe(false);

    rerender(
      <LessonSurface item={{ ...remoteItem, id: 'insertion-sort', title: 'Insertion sort' }} />,
    );
    // The cache lets a withdrawn request go a microtask later, so a remount can rejoin it.
    await act(async () => {});
    expect(signals.get('sorting-lesson')?.aborted).toBe(true);
    expect(signals.get('insertion-sort')?.aborted).toBe(false);
  });

  it('renders http, https and mailto prose links as anchors, not bracket text', async () => {
    // The renderer used to accept https only, so an http link an author saved in the
    // admin editor reached the learner as literal "[label](http://…)" text.
    mocks.getLesson.mockReturnValue({
      ...mocks.lesson,
      blocks: [
        {
          kind: 'prose',
          text: 'See [plain](http://example.org/a), [secure](https://x.dev) or [mail](mailto:hi@x.dev).',
        },
      ],
    });

    render(<LessonSurface item={item} />);

    const plain = await screen.findByRole('link', { name: 'plain' });
    expect(plain.getAttribute('href')).toBe('http://example.org/a');
    expect(screen.getByRole('link', { name: 'secure' }).getAttribute('href')).toBe('https://x.dev');
    expect(screen.getByRole('link', { name: 'mail' }).getAttribute('href')).toBe('mailto:hi@x.dev');
    expect(screen.queryByText(/\]\(http/)).toBeNull();
  });

  it('re-renders the surface without re-tokenizing lesson prose it already painted', () => {
    const { rerender } = render(<LessonSurface item={item} />);
    expect(screen.getByText('invariant')).toBeTruthy();
    const painted = inline.calls;
    expect(painted).toBeGreaterThan(0);

    rerender(<LessonSurface item={{ ...item }} />);
    rerender(<LessonSurface item={{ ...item, title: item.title }} />);

    expect(screen.getByText('invariant')).toBeTruthy();
    expect(inline.calls).toBe(painted);
  });

  it('opens a referenced problem under its catalog title', () => {
    mocks.getItem.mockImplementation((id: string) =>
      id === 'two-sum' ? { id, title: 'Two Sum' } : undefined,
    );
    mocks.getLesson.mockReturnValue({
      ...mocks.lesson,
      blocks: [{ kind: 'problemRef', itemId: 'two-sum', note: 'Practice it next.' }],
    });

    render(<LessonSurface item={item} />);
    fireEvent.click(screen.getByRole('button', { name: /Two Sum/ }));

    expect(mocks.openProblem).toHaveBeenCalledWith('two-sum');
  });

  it('leaves a link the lesson will not follow as literal text', async () => {
    mocks.getLesson.mockReturnValue({
      ...mocks.lesson,
      blocks: [{ kind: 'prose', text: 'Try [click](javascript:void 0) now.' }],
    });

    render(<LessonSurface item={item} />);

    expect(await screen.findByText(/\[click\]\(javascript:void 0\)/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'click' })).toBeNull();
  });

  it('loads an allowlisted Free offline lesson only after the item API fails', async () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.lessonFromBody.mockReturnValue(null);
    mocks.pullContentItem.mockRejectedValue(new Error('offline'));
    mocks.isPublicOfflineLessonItem.mockReturnValue(true);
    mocks.loadOfflineLesson.mockResolvedValue(mocks.lesson);

    render(<LessonSurface item={{ ...remoteItem, id: 'two-sum-sorted' }} />);

    expect(await screen.findByRole('heading', { name: 'Sorting by invariant' })).toBeTruthy();
    expect(mocks.loadOfflineLesson).toHaveBeenCalledWith('two-sum-sorted', 'two-sum-sorted');
  });

  it('fails closed for a premium lesson after a server outage', async () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.lessonFromBody.mockReturnValue(null);
    mocks.pullContentItemResult.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });
    mocks.loadOfflineLesson.mockResolvedValue(mocks.lesson);

    render(<LessonSurface item={remoteItem} />);

    expect(await screen.findByRole('heading', { name: 'Lesson could not be loaded' })).toBeTruthy();
    expect(mocks.loadOfflineLesson).not.toHaveBeenCalled();
  });

  it('shows a recoverable error when the dynamic offline snapshot is unavailable', async () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.lessonFromBody.mockReturnValue(null);
    mocks.pullContentItemResult.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });
    mocks.isPublicOfflineLessonItem.mockReturnValue(true);
    mocks.loadOfflineLesson.mockRejectedValue(new Error('snapshot unavailable'));

    render(<LessonSurface item={{ ...remoteItem, id: 'two-sum-sorted' }} />);

    expect(await screen.findByRole('heading', { name: 'Lesson could not be loaded' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it.each([401, 402, 404])(
    'does not use authored fallback for authoritative HTTP %s',
    async (status) => {
      const { lessonBody: _lessonBody, ...remoteItem } = item;
      mocks.lessonFromBody.mockReturnValue(null);
      mocks.pullContentItemResult.mockResolvedValue({ ok: false, status, error: 'unavailable' });
      mocks.loadOfflineLesson.mockResolvedValue(mocks.lesson);

      render(<LessonSurface item={remoteItem} />);

      expect(
        await screen.findByRole('heading', { name: 'Lesson content unavailable' }),
      ).toBeTruthy();
      expect(mocks.loadOfflineLesson).not.toHaveBeenCalled();
    },
  );

  it('keeps a static-catalog lesson closed while server confirmation is pending', async () => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.catalogSource = 'static';
    mocks.lessonFromBody.mockReturnValue(null);
    mocks.getLesson.mockReturnValue(mocks.lesson);
    mocks.pullContentItem.mockReturnValue(new Promise(() => {}));

    render(<LessonSurface item={remoteItem} />);

    expect(await screen.findByRole('heading', { name: 'Loading lesson' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Sorting by invariant' })).toBeNull();
  });

  it.each([
    { label: 'standard', micro: false },
    { label: 'Micro Coding', micro: true },
  ])('does not offer a meaningless retry for unpublished $label content', async ({ micro }) => {
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.getLesson.mockReturnValue(undefined);
    mocks.pullContentItem.mockResolvedValue(null);

    const targetItem = micro
      ? {
          ...remoteItem,
          id: 'python-micro-variable-shelf',
          courseId: 'python-micro-coding',
          topicId: 'python-values-types',
        }
      : remoteItem;
    const { container } = render(<LessonSurface item={targetItem} />);

    expect(await screen.findByRole('heading', { name: 'Lesson content unavailable' })).toBeTruthy();
    expect(Boolean(container.querySelector('.lesson-surface--micro-coding'))).toBe(micro);
    expect(container.querySelector('.overview-book-shell')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to learning' }));
    expect(mocks.backToBrowse).toHaveBeenCalledOnce();
  });

  it('never falls back to the bundled lesson body when the catalog already says the item is locked', async () => {
    // A `locked` item must never render from an embedded `item.lessonBody` or
    // any public offline fallback regardless of what the caller supplied.
    mocks.auth.profile = { id: 'user-1' };
    mocks.auth.isAnonymous = false;
    render(<LessonSurface item={{ ...item, locked: true, unlock: { min_plan: 'pro' } }} />);

    expect(await screen.findByRole('heading', { name: 'This lesson is part of Pro' })).toBeTruthy();
    expect(screen.getByText(/Upgrade to Pro to read this lesson/)).toBeTruthy();
    // Locked content must never render — not the article body, not its outline.
    expect(screen.queryByText('Sorting by invariant')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Lesson outline' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Unlock with Pro' }));
    expect(mocks.enterStore).toHaveBeenCalledOnce();
  });

  it('does not sell Pro while the plan has not loaded', async () => {
    mocks.auth.profile = { id: 'user-1' };
    mocks.auth.isAnonymous = false;
    mocks.includeMe = true;
    mocks.me = null;
    render(<LessonSurface item={{ ...item, locked: true, unlock: { min_plan: 'pro' } }} />);

    expect(await screen.findByRole('heading', { name: 'Checking your plan…' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unlock with Pro' })).toBeNull();
    expect(mocks.enterStore).not.toHaveBeenCalled();
  });

  it('does not sell Pro when the plan could not be confirmed', async () => {
    mocks.auth.profile = { id: 'user-1' };
    mocks.auth.isAnonymous = false;
    mocks.meError = true;
    render(<LessonSurface item={{ ...item, locked: true, unlock: { min_plan: 'pro' } }} />);

    expect(
      await screen.findByRole('heading', { name: 'We could not confirm your plan' }),
    ).toBeTruthy();
    expect(screen.getByText(/Nothing was charged/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unlock with Pro' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(mocks.refreshEntitlements).toHaveBeenCalledOnce();
    expect(mocks.enterStore).not.toHaveBeenCalled();
  });

  it('shows a locked state instead of the bundled fallback when the per-item fetch reports locked', async () => {
    mocks.auth.profile = { id: 'user-1' };
    mocks.auth.isAnonymous = false;
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.getLesson.mockReturnValue(mocks.lesson);
    mocks.pullContentItem.mockResolvedValue({
      id: remoteItem.id,
      locked: true,
      unlock: { min_plan: 'pro' },
    });

    render(<LessonSurface item={remoteItem} />);

    expect(await screen.findByRole('heading', { name: 'This lesson is part of Pro' })).toBeTruthy();
    expect(screen.queryByText('Sorting by invariant')).toBeNull();
  });

  it('shows sign-in copy, not an upsell, for a guest-locked (requires_auth) lesson', async () => {
    mocks.auth.profile = null;
    mocks.auth.isAnonymous = true;
    render(
      <LessonSurface
        item={{
          ...item,
          locked: true,
          unlock: {
            min_plan: 'free',
            required_entitlement: 'premium_content',
            requires_auth: true,
          },
        }}
      />,
    );

    expect(
      await screen.findByRole('heading', { name: 'This lesson starts with a free account' }),
    ).toBeTruthy();
    expect(screen.getByText(/Sign in free to keep reading/)).toBeTruthy();
    // Locked content must never render, same as the plan-locked branch.
    expect(screen.queryByText('Sorting by invariant')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(mocks.openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'signup', source: 'locked-lesson' }),
    );
    expect(mocks.enterStore).not.toHaveBeenCalled();
  });

  it('asks a guest to sign in even when the lesson is labelled as Pro', async () => {
    mocks.auth.profile = null;
    mocks.auth.isAnonymous = true;
    render(<LessonSurface item={{ ...item, locked: true, unlock: { min_plan: 'pro' } }} />);

    expect(
      await screen.findByRole('heading', { name: 'This lesson starts with a free account' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(mocks.openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'signup', source: 'locked-lesson' }),
    );
    expect(mocks.enterStore).not.toHaveBeenCalled();
  });

  it('threads requires_auth through the per-item fetch into the sign-in state', async () => {
    mocks.auth.profile = null;
    mocks.auth.isAnonymous = true;
    const { lessonBody: _lessonBody, ...remoteItem } = item;
    mocks.pullContentItem.mockResolvedValue({
      id: remoteItem.id,
      locked: true,
      unlock: { min_plan: 'free', required_entitlement: 'premium_content', requires_auth: true },
    });

    render(<LessonSurface item={remoteItem} />);

    expect(
      await screen.findByRole('heading', { name: 'This lesson starts with a free account' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in free' })).toBeTruthy();
  });
});
