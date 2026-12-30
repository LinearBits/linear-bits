/**
 * @vitest-environment happy-dom
 */
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { buildCatalog } from '@/content/catalog';
import { setLiveCatalog } from '@/content/catalogStore';
import type { Course, Item } from '@/content/types';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import { recallMapPath } from '@/lib/navigation/learnMapRoute';
import { publishPlanScope, resetPlanRunningForTests } from '@/store/study/planRunSignal';

const viewer = vi.hoisted(() => ({ signedIn: false }));
const due = vi.hoisted(() => ({
  ids: [] as string[],
  questions: {} as Record<string, { questionId: string; skillId: string; due: number }>,
}));
vi.mock('@/hooks/techPrep/useTopicReviews', () => ({
  useTopicReviews: () => ({ cards: due.questions, settled: true, saveStatus: 'device' }),
}));
vi.mock('@/store/persistence/srs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/persistence/srs')>()),
  useSrsData: () => ({ cards: { 'two-sum': { problemId: 'two-sum', due: 100 } } }),
}));
vi.mock('@/store/study', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/study')>()),
  useReviewQueue: () => due.ids,
}));
vi.mock('@/hooks/useEntitlements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useEntitlements')>()),
  useEntitlements: () => ({ can: () => false }),
}));
vi.mock('@/platform/session/authContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/session/authContext')>()),
  useAuthOptional: () => (viewer.signedIn ? { userId: 'learner', isAnonymous: false } : null),
}));

vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureGate: () => () => true,
}));

vi.mock('@/content/taxonomy', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/taxonomy')>();
  return {
    ...actual,
    useContentTracks: () => [
      {
        id: 'data-structures',
        title: 'Data Structures',
        summary: 'Core structures.',
        icon: 'ListTree',
        categoryIds: ['arrays', 'trees'],
      },
      {
        id: 'golang-tiny',
        title: 'Go Foundations',
        summary: 'Hands-on Go micro-coding.',
        icon: 'Code2',
        categoryIds: ['golang-tiny'],
      },
      {
        id: 'ext-calculus',
        title: 'Calculus',
        summary: 'Derivatives and integrals.',
        icon: 'Sigma',
        categoryIds: ['ext-calculus'],
      },
    ],
  };
});

vi.mock('@/content/taxonomyLive', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/taxonomyLive')>();
  return {
    ...actual,
    useLiveTaxonomy: () => ({
      tracks: [],
      categories: [
        { id: 'arrays', title: 'Arrays', sources: [{ courseId: 'arrays' }] },
        { id: 'trees', title: 'Trees', sources: [{ courseId: 'trees' }] },
        { id: 'golang-tiny', title: 'Go Foundations', sources: [{ courseId: 'golang-tiny' }] },
        { id: 'ext-calculus', title: 'Calculus', sources: [{ courseId: 'ext-calculus' }] },
      ],
    }),
  };
});

vi.mock('@/lib/extensions/packTrackSections', () => ({
  packTrackSections: new Map([
    ['golang-tiny', 'Programming languages'],
    ['ext-calculus', 'Mathematics'],
  ]),
}));

const activity = vi.hoisted(() => ({ stats: {} as Record<string, { lastAttemptAt?: number }> }));
vi.mock('@/store/persistence', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/persistence')>();
  return {
    ...actual,
    useProgressStats: () => activity.stats,
    useReadings: () => ({ readings: {} }),
    useAssessments: () => ({ results: {} }),
    statFor: (d: { stats: Record<string, { lastAttemptAt?: number }> }, id: string) =>
      d.stats[id] ?? { attempts: 0 },
  };
});

import { CourseAtlas } from './CourseAtlas';

function makeItem(id: string, courseId: string, topicId: string, kind: Item['kind']): Item {
  return {
    id,
    kind,
    title: `${id} title`,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId,
    topicId,
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
  };
}

const COURSES: Course[] = [
  {
    id: 'arrays',
    title: 'Arrays',
    summary: 'Arrays basics',
    topics: [
      {
        id: 'arrays-core',
        title: 'Searching',
        courseId: 'arrays',
        items: [
          makeItem('arrays-1', 'arrays', 'arrays-core', 'reading'),
          makeItem('arrays-2', 'arrays', 'arrays-core', 'problem'),
        ],
      },
    ],
  },
  {
    id: 'trees',
    title: 'Trees',
    summary: 'Trees basics',
    topics: [
      {
        id: 'trees-core',
        title: 'Traversals',
        courseId: 'trees',
        items: [
          makeItem('trees-1', 'trees', 'trees-core', 'problem'),
          makeItem('trees-2', 'trees', 'trees-core', 'quiz'),
        ],
      },
    ],
  },
  {
    id: 'golang-tiny',
    title: 'Go Foundations',
    summary: 'Hands-on Go micro-coding.',
    topics: [
      {
        id: 'go-values',
        title: 'Values & Types',
        summary: 'Variables, zero values, and slices.',
        courseId: 'golang-tiny',
        items: [
          makeItem('go-1', 'golang-tiny', 'go-values', 'reading'),
          makeItem('go-2', 'golang-tiny', 'go-values', 'problem'),
        ],
      },
      {
        id: 'go-loops',
        title: 'Control Flow',
        courseId: 'golang-tiny',
        items: [makeItem('go-3', 'golang-tiny', 'go-loops', 'quiz')],
      },
    ],
  },
  {
    id: 'ext-calculus',
    title: 'Calculus',
    summary: 'Derivatives and integrals.',
    topics: [
      {
        id: 'calc-limits',
        title: 'Limits',
        courseId: 'ext-calculus',
        items: [makeItem('calc-1', 'ext-calculus', 'calc-limits', 'reading')],
      },
    ],
  },
];

function makeInputs(doneIds: readonly string[] = []): GraphInputs {
  const done = new Set(doneIds);
  return {
    isComplete: (id) => done.has(id),
    isMastered: (id) => done.has(id),
    attempted: (id) => done.has(id),
    reviewDue: () => false,
    proficiency: (id) => (done.has(id) ? 1 : 0),
    unlocked: () => true,
    lockVerdict: () => ({ locked: false }),
    nextUpItemId: null,
  };
}

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/map');
  setLiveCatalog(
    buildCatalog([
      {
        id: 'arrays',
        title: 'Arrays & Two Pointers',
        topics: [
          {
            id: 'searching',
            title: 'Searching',
            items: [
              {
                id: 'two-sum',
                pluginId: 'two-sum',
                kind: 'problem',
                title: 'Two Sum',
                difficulty: 'Easy',
                accessTier: 'free',
              },
            ],
          },
        ],
      },
    ]),
  );
});

afterEach(() => {
  cleanup();
  activity.stats = {};
  viewer.signedIn = false;
  due.ids = [];
  due.questions = {};
  resetPlanRunningForTests();
});

describe('CourseAtlas', () => {
  it.each([
    [true, '/learn/plans#plan/free-plan'],
    [false, '/learn/plans?practiceView=sets&mock=1'],
  ] as const)(
    'routes a signed-in Free learner with a free plan (%s) to the mock',
    (isFreePractice, url) => {
      viewer.signedIn = true;
      publishPlanScope({
        planId: 'free-plan',
        isFreePractice,
        title: 'Practice',
        itemIds: ['two-sum'],
        completed: new Set(),
        running: false,
        runnerIndex: 0,
      });
      render(
        <CourseAtlas
          courses={COURSES}
          inputs={makeInputs()}
          onOpenCourse={vi.fn()}
          onOpenItem={vi.fn()}
          onOpenProblem={vi.fn()}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: /Mock interview/ }));
      expect(location.pathname + location.search + location.hash).toBe(url);
    },
  );

  it('shows the full map after recall without marking a problem solved', () => {
    window.history.replaceState(null, '', recallMapPath('two-sum', 'correct'));
    render(
      <CourseAtlas
        courses={COURSES}
        inputs={makeInputs()}
        onOpenCourse={vi.fn()}
        onOpenItem={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );

    expect(screen.getByTestId('course-atlas')).toBeTruthy();
    expect(screen.getByText('Recall correct')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Solve Two Sum/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Mock interview.*4 problems.*70 min/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Encyclopedia' })).toBeTruthy();
    expect(screen.getByTestId('atlas-rail-dsa-roadmap')).toBeTruthy();
    // No progress filter pills when the learner hasn't started anything yet.
    expect(screen.queryByRole('group', { name: 'Filter by progress' })).toBeNull();
    // CS & Math Foundations is visible directly without an accordion.
    expect(screen.getByText('CS & Math Foundations')).toBeTruthy();
    expect(screen.getByTestId('atlas-rail-course-ext-calculus')).toBeTruthy();
    // Pattern Flowchart lives cleanly inside the left catalog rail.
    expect(screen.getByTestId('atlas-rail-pattern-flowchart')).toBeTruthy();
  });

  it('orders mixed reviews by due time and opens the exact interview prompt', async () => {
    due.ids = ['two-sum'];
    const questionId = 'big-o-amortized-analysis-core';
    due.questions = { [questionId]: { questionId, skillId: 'big-o', due: 50 } };
    render(
      <CourseAtlas
        courses={COURSES}
        inputs={makeInputs()}
        onOpenCourse={vi.fn()}
        onOpenItem={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );
    const reviews = within(screen.getByRole('region', { name: 'Due for review' }));
    const question = await reviews.findByRole('button', { name: /amortized.*Interview question/i });
    expect(reviews.getAllByRole('button')[0]).toBe(question);
    expect(reviews.getByRole('heading').textContent).toContain('2');
    fireEvent.click(question);
    expect(location.pathname + location.search).toBe(
      '/learn/tech?mode=questions&skills=big-o&question=big-o-amortized-analysis-core&review=1',
    );
  });

  it('offers a recent course and keeps due problems separate from new study', () => {
    viewer.signedIn = true;
    due.ids = ['two-sum'];
    activity.stats = { 'go-1': { lastAttemptAt: 500 } };
    const onOpenItem = vi.fn();
    render(
      <CourseAtlas
        courses={COURSES}
        inputs={makeInputs(['go-1'])}
        onOpenCourse={vi.fn()}
        onOpenItem={onOpenItem}
        onOpenProblem={vi.fn()}
      />,
    );
    const study = within(screen.getByRole('region', { name: 'Study next' }));
    const reviews = within(screen.getByRole('region', { name: 'Due for review' }));
    const resume = study.getAllByRole('button')[0]!;
    expect(resume.textContent).toContain('go-2 title');
    expect(resume.textContent).toContain('Resume');
    fireEvent.click(resume);
    expect(onOpenItem).toHaveBeenCalledWith('go-2', 'golang-tiny');
    fireEvent.click(reviews.getByRole('button', { name: /Two Sum.*Review/ }));
    expect(onOpenItem).toHaveBeenLastCalledWith('two-sum', 'arrays', 'run');
    fireEvent.click(screen.getByTestId('atlas-rail-course-golang-tiny'));
    expect(screen.queryByRole('region', { name: 'Study next' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Due for review' })).toBeNull();
  });

  it('shows the required topic steps and prevents opening a step with an unmet prerequisite', () => {
    window.history.replaceState(null, '', '/learn/map?topic=arrays');
    const onOpenItem = vi.fn();
    render(
      <CourseAtlas
        courses={COURSES}
        inputs={{
          ...makeInputs(),
          unlocked: (id) => id !== 'arrays-2',
          unmetPrereqs: () => ['arrays-1'],
        }}
        onOpenCourse={vi.fn()}
        onOpenItem={onOpenItem}
        onOpenProblem={vi.fn()}
      />,
    );
    const preview = within(screen.getByRole('region', { name: 'Course preview' }));
    const locked = preview.getByRole('button', { name: /arrays-2 title/ });
    expect(locked.textContent).toContain('After arrays-1 title');
    fireEvent.click(locked);
    expect(onOpenItem).not.toHaveBeenCalled();
    fireEvent.click(preview.getByRole('button', { name: /arrays-1 title.*Up next/ }));
    expect(onOpenItem).toHaveBeenCalledWith('arrays-1', 'arrays');
  });

  it('searches across step and topic names, filters progress and reveals a hidden next step', () => {
    window.history.replaceState(null, '', '/learn/map?topic=golang-tiny');
    const onOpenItem = vi.fn();
    render(
      <CourseAtlas
        courses={COURSES}
        inputs={makeInputs(['go-1'])}
        onOpenCourse={vi.fn()}
        onOpenItem={onOpenItem}
        onOpenProblem={vi.fn()}
      />,
    );
    const preview = within(screen.getByRole('region', { name: 'Course preview' }));
    const search = preview.getByRole('searchbox', { name: 'Search course steps' });
    const filter = preview.getByRole('combobox', { name: 'Filter course steps' });
    fireEvent.change(search, { target: { value: 'values title' } });
    expect(preview.queryByRole('button', { name: /go-3 title/ })).toBeNull();
    fireEvent.change(filter, { target: { value: 'completed' } });
    expect(preview.getByRole('button', { name: /go-1 title/ })).toBeTruthy();
    expect(preview.queryByRole('button', { name: /^go-2 title/ })).toBeNull();
    fireEvent.change(filter, { target: { value: 'review' } });
    expect(preview.getByText('No matching steps')).toBeTruthy();
    fireEvent.click(preview.getByRole('button', { name: 'Jump to next step' }));
    expect(document.activeElement).toBe(preview.getByRole('button', { name: /^go-2 title/ }));
    expect(preview.getByRole('button', { name: /go-3 title/ })).toBeTruthy();
    expect(onOpenItem).not.toHaveBeenCalled();
  });

  it('previews a course with progress before opening its chapter inspector drawer', () => {
    activity.stats = { 'go-1': { lastAttemptAt: 500 } };
    const onOpenItem = vi.fn();
    const onOpenCourse = vi.fn();

    render(
      <CourseAtlas
        courses={COURSES}
        inputs={makeInputs(['go-1'])}
        onOpenCourse={onOpenCourse}
        onOpenItem={onOpenItem}
        onOpenProblem={vi.fn()}
      />,
    );

    // Progress filter pills appear once progress exists.
    expect(screen.getByRole('group', { name: 'Filter by progress' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('atlas-rail-course-golang-tiny'));
    expect(screen.getByRole('region', { name: 'Course preview' })).toBeTruthy();
    expect(screen.queryByTestId('course-chapter-map')).toBeNull();
    expect(onOpenItem).not.toHaveBeenCalled();

    // Primary Resume CTA launches the next step directly.
    fireEvent.click(screen.getByRole('button', { name: /Resume.*go-2 title/i }));
    expect(onOpenItem).toHaveBeenCalledWith('go-2', 'golang-tiny');

    fireEvent.click(screen.getByRole('button', { name: 'Explore path' }));
    expect(screen.getByTestId('course-chapter-map')).toBeTruthy();
    // Clicking a chapter node opens the slide-over chapter drawer.
    fireEvent.click(screen.getByTestId('chapter-node-go-values'));
    const drawer = screen.getByTestId('course-chapter-drawer');
    expect(drawer.textContent).toContain('Values & Types');
    expect(drawer.textContent).toContain('go-2 title');

    fireEvent.click(within(drawer).getByRole('button', { name: /Open full syllabus/i }));
    expect(onOpenCourse).toHaveBeenCalledWith('golang-tiny', 'go-values');
  });

  it('switches to Pattern Flowchart via rail or initialView and jumps back to the DSA Skill Map', () => {
    window.history.replaceState(null, '', '/learn/map?view=flowchart');

    render(
      <CourseAtlas
        courses={COURSES}
        inputs={makeInputs()}
        onOpenCourse={vi.fn()}
        onOpenItem={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );

    expect(screen.getByTestId('pattern-flowchart-view')).toBeTruthy();

    fireEvent.click(screen.getByTestId('atlas-rail-course-golang-tiny'));
    expect(screen.getByRole('region', { name: 'Course preview' })).toBeTruthy();
    expect(location.search).toBe('?topic=golang-tiny');

    fireEvent.click(screen.getByTestId('atlas-rail-dsa-roadmap'));
    expect(screen.getByTestId('skill-roadmap-view')).toBeTruthy();
    expect(location.search).toBe('?view=roadmap');
  });

  it('focuses the DSA Skill Map when a DSA track like Data Structures is selected', () => {
    render(
      <CourseAtlas
        courses={COURSES}
        inputs={makeInputs()}
        onOpenCourse={vi.fn()}
        onOpenItem={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('atlas-rail-course-data-structures'));
    fireEvent.click(screen.getByRole('button', { name: 'Explore path' }));
    expect(screen.getByTestId('skill-roadmap-view')).toBeTruthy();
    const scopeGroup = screen.getByRole('group', { name: 'Map scope' });
    expect(within(scopeGroup).getByRole('button', { name: 'Data Structures' })).toBeTruthy();
    expect(within(scopeGroup).getByRole('button', { name: 'All DSA' })).toBeTruthy();
  });

  it('filters catalog entries with search and clears filters cleanly', () => {
    render(
      <CourseAtlas
        courses={COURSES}
        inputs={makeInputs()}
        onOpenCourse={vi.fn()}
        onOpenItem={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );

    const search = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search courses' });
    fireEvent.change(search, { target: { value: 'Calculus' } });
    expect(screen.getByTestId('atlas-rail-course-ext-calculus')).toBeTruthy();
    expect(screen.queryByTestId('atlas-rail-course-golang-tiny')).toBeNull();
    expect(screen.getByText('1 course found')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByTestId('atlas-rail-course-golang-tiny')).toBeTruthy();
  });

  it('keeps the slide-over chapter drawer open under StrictMode even if a stale close event fires while open', () => {
    render(
      <StrictMode>
        <CourseAtlas
          courses={COURSES}
          inputs={makeInputs()}
          onOpenCourse={vi.fn()}
          onOpenItem={vi.fn()}
          onOpenProblem={vi.fn()}
        />
      </StrictMode>,
    );

    fireEvent.click(screen.getByTestId('atlas-rail-course-golang-tiny'));
    fireEvent.click(screen.getByRole('button', { name: 'Explore path' }));
    fireEvent.click(screen.getByTestId('chapter-node-go-values'));
    const drawer = screen.getByTestId('course-chapter-drawer') as HTMLDialogElement;
    expect(drawer.hasAttribute('open')).toBe(true);

    // Simulate a stale queued close event firing while the dialog is still open.
    fireEvent(drawer, new Event('close'));
    expect(screen.getByTestId('course-chapter-drawer')).toBeTruthy();

    // Closing via the close button unmounts it cleanly.
    fireEvent.click(screen.getByRole('button', { name: 'Close chapter drawer' }));
    expect(screen.queryByTestId('course-chapter-drawer')).toBeNull();
  });
});
