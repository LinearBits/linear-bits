/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Course, Item } from '@/content/types';
import type { GraphInputs } from '@/domain/learn/mapTypes';

const EXTRA_TRACKS = vi.hoisted(() => ({ math: false }));

vi.mock('@/content/taxonomy', () => ({
  useContentTracks: () => [
    {
      id: 'data-structures',
      title: 'Data Structures',
      summary: 'Core structures.',
      icon: 'ListTree',
      categoryIds: ['arrays', 'trees'],
    },
    ...(EXTRA_TRACKS.math
      ? [
          {
            id: 'ext-calculus',
            title: 'Calculus',
            summary: 'Derivatives and integrals.',
            icon: 'Sigma',
            categoryIds: ['ext-calculus'],
          },
        ]
      : []),
  ],
}));
vi.mock('@/content/taxonomyLive', () => ({
  useLiveTaxonomy: () => ({
    tracks: [],
    categories: [
      { id: 'arrays', title: 'Arrays', sources: [{ courseId: 'arrays' }] },
      { id: 'trees', title: 'Trees', sources: [{ courseId: 'trees' }] },
      ...(EXTRA_TRACKS.math
        ? [{ id: 'ext-calculus', title: 'Calculus', sources: [{ courseId: 'ext-calculus' }] }]
        : []),
    ],
  }),
}));
vi.mock('@/lib/extensions/packTrackSections', () => ({
  packTrackSections: new Map([['ext-calculus', 'Mathematics']]),
}));
const activity = vi.hoisted(() => ({ readings: {} as Record<string, number> }));
vi.mock('@/store/persistence', () => ({
  useProgressStats: () => ({ 'trees-1': { lastAttemptAt: 50 } }),
  useReadings: () => ({ readings: activity.readings }),
  useAssessments: () => ({ results: {} }),
  statFor: (d: { stats: Record<string, { lastAttemptAt?: number }> }, id: string) =>
    d.stats[id] ?? { attempts: 0 },
}));

import { CoursesDashboard } from './CoursesDashboard';

function item(id: string, courseId: string, kind: Item['kind']): Item {
  return {
    id,
    kind,
    title: `${id} title`,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId,
    topicId: `${courseId}-t`,
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
  };
}

function course(id: string, title: string, items: Item[]): Course {
  return {
    id,
    title,
    summary: `${title} basics`,
    topics: [{ id: `${id}-t`, title: 'Start', courseId: id, items }],
  };
}

const COURSES = [
  course('arrays', 'Arrays', [
    item('arrays-1', 'arrays', 'reading'),
    item('arrays-2', 'arrays', 'problem'),
  ]),
  course('trees', 'Trees', [item('trees-1', 'trees', 'problem'), item('trees-2', 'trees', 'quiz')]),
  course('extra', 'Pointer Class', [item('extra-1', 'extra', 'reading')]),
];
const MATH_COURSES = [
  ...COURSES,
  course('ext-calculus', 'Calculus', [item('calc-1', 'ext-calculus', 'reading')]),
];

const DONE = new Set(['trees-1', 'extra-1']);
const due = vi.hoisted(() => ({ ids: new Set<string>() }));
const INPUTS: GraphInputs = {
  isComplete: (id) => DONE.has(id),
  isMastered: () => false,
  attempted: (id) => DONE.has(id),
  reviewDue: (id) => due.ids.has(id),
  proficiency: () => 0,
  unlocked: () => true,
  lockVerdict: () => ({ locked: false }),
};

function renderDashboard() {
  const onOpenCourse = vi.fn();
  const onOpenItem = vi.fn();
  render(
    <CoursesDashboard
      courses={COURSES}
      inputs={INPUTS}
      accessLine="Open access line"
      onOpenCourse={onOpenCourse}
      onOpenItem={onOpenItem}
    />,
  );
  return { onOpenCourse, onOpenItem };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  activity.readings = {};
  due.ids.clear();
  EXTRA_TRACKS.math = false;
});

describe('CoursesDashboard', () => {
  it('resumes the most recently studied course from the hero, inside its topic', () => {
    const { onOpenItem } = renderDashboard();
    const hero = screen.getByRole('region', { name: 'Continue learning' });
    expect(within(hero).getByRole('heading', { name: 'Data Structures' })).toBeTruthy();
    expect(within(hero).getByText('trees-2 title')).toBeTruthy();
    expect(within(hero).getByText(/Trees · Start/)).toBeTruthy();
    fireEvent.click(within(hero).getByRole('button', { name: /Resume/ }));
    expect(onOpenItem).toHaveBeenCalledWith('trees-2', 'trees');
  });

  it('shows each track as one course with its topics inside', () => {
    const { onOpenCourse } = renderDashboard();
    expect(screen.getByRole('heading', { level: 2, name: 'Interview prep' })).toBeTruthy();
    const card = screen.getByRole('button', {
      name: /^Data Structures, In progress, \d+% complete\. Open course$/,
    });
    expect(within(card).getByText('Arrays')).toBeTruthy();
    expect(within(card).getByText('Trees')).toBeTruthy();
    expect(within(card).getByText(/2 topics/)).toBeTruthy();
    // Topics are not courses of their own on the dashboard.
    expect(screen.queryByRole('button', { name: /^Arrays, / })).toBeNull();
    fireEvent.click(card);
    expect(onOpenCourse).toHaveBeenCalledWith('data-structures');
    expect(screen.getByRole('heading', { level: 2, name: 'More courses' })).toBeTruthy();
    expect(screen.getByText('Open access line')).toBeTruthy();
  });

  it('opens the selected topic from the path and keeps resume on the current topic', () => {
    const { onOpenCourse, onOpenItem } = renderDashboard();
    const path = screen.getByRole('navigation', { name: 'Course topics' });
    expect(within(path).getByRole('button', { name: /Trees/ }).getAttribute('aria-current')).toBe(
      'step',
    );
    fireEvent.click(within(path).getByRole('button', { name: /Arrays/ }));
    expect(onOpenCourse).toHaveBeenCalledWith('arrays');
    expect(onOpenItem).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onOpenItem).toHaveBeenCalledWith('trees-2', 'trees');
  });

  it('shows the next lesson summary and finds its section inside a multi-topic course', () => {
    const lessons = course('arrays', 'Arrays', [
      {
        ...item('array-lesson', 'arrays', 'reading'),
        title: 'Two pointers',
        summary: 'Move in from both ends.',
      },
    ]);
    const sections = lessons.topics.map((section) => ({ ...section, title: 'Sorted sequences' }));
    render(
      <CoursesDashboard
        courses={[
          { ...lessons, topics: sections },
          course('trees', 'Trees', [item('tree-lesson', 'trees', 'reading')]),
        ]}
        inputs={INPUTS}
        accessLine="Open access line"
        onOpenCourse={vi.fn()}
        onOpenItem={vi.fn()}
      />,
    );
    expect(screen.getByText('Move in from both ends.')).toBeTruthy();
    const search = screen.getByRole('searchbox', { name: 'Search courses' });
    for (const value of ['sorted sequences', 'two pointers']) {
      fireEvent.change(search, { target: { value } });
      expect(screen.getByRole('button', { name: /^Data Structures, / })).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Continue learning' })).toBeNull();
    }
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('region', { name: 'Continue learning' })).toBeTruthy();
  });

  it('filters by progress and search, and clears back to everything', () => {
    const { onOpenCourse } = renderDashboard();
    fireEvent.click(screen.getByRole('button', { name: /^Completed/ }));
    expect(screen.queryByRole('button', { name: /^Data Structures, / })).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: /Pointer Class, Completed, 100% complete/ }),
    );
    expect(onOpenCourse).toHaveBeenCalledWith('extra');

    fireEvent.click(screen.getByRole('button', { name: /^All\s*\d+$/ }));
    const search = screen.getByRole('searchbox', { name: 'Search courses' });
    fireEvent.change(search, { target: { value: 'trees' } });
    expect(screen.getByRole('button', { name: /^Data Structures, / })).toBeTruthy();
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByText('No course matches these filters.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('button', { name: /^Data Structures, / })).toBeTruthy();
  });

  it('continues a course at its next step and remembers the list layout', () => {
    const { onOpenItem } = renderDashboard();
    fireEvent.click(
      screen.getByRole('button', { name: 'Continue Data Structures: trees-2 title' }),
    );
    expect(onOpenItem).toHaveBeenCalledWith('trees-2', 'trees');

    fireEvent.click(screen.getByRole('button', { name: 'List view' }));
    expect(localStorage.getItem('linearbits:courses-dashboard:view')).toBe('list');
    expect(screen.getByText('Next: trees-2 title')).toBeTruthy();
  });

  it('clears just the text search while keeping the active progress filter', () => {
    renderDashboard();
    fireEvent.click(screen.getByRole('button', { name: /^Completed/ }));
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'trees' } });
    expect(screen.getByText('0 courses found')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(document.activeElement).toBe(search);
    expect(screen.queryByRole('button', { name: /^Data Structures, / })).toBeNull();
    expect(screen.getByRole('button', { name: /^Completed/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('focuses search with the slash key', () => {
    renderDashboard();
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search courses' }));
  });

  it('keeps slash shortcuts in a separate editable region and respects modified Enter', () => {
    renderDashboard();
    render(<div contentEditable="plaintext-only" data-testid="draft" />);
    const draft = screen.getByTestId('draft');
    expect(fireEvent.keyDown(draft, { key: '/' })).toBe(true);
    const input = screen.getByRole('searchbox');
    input.focus();
    fireEvent.change(input, { target: { value: 'trees' } });
    fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(document.activeElement?.id).toBe(input.getAttribute('aria-controls'));
  });

  it('counts a lesson read as recent study when picking where to resume', () => {
    activity.readings = { 'arrays-1': 80 };
    renderDashboard();
    const hero = screen.getByRole('region', { name: 'Continue learning' });
    expect(within(hero).getByText('arrays-1 title')).toBeTruthy();
  });

  it('sends Review to the item that is due, not to new material', () => {
    due.ids.add('trees-1');
    const { onOpenItem } = renderDashboard();
    const hero = screen.getByRole('region', { name: 'Continue learning' });
    expect(within(hero).getByText('Due for review')).toBeTruthy();
    fireEvent.click(within(hero).getByRole('button', { name: /^Review$/ }));
    expect(onOpenItem).toHaveBeenCalledWith('trees-1', 'trees');
    expect(
      screen.getByRole('button', { name: 'Review Data Structures: trees-1 title' }),
    ).toBeTruthy();
  });

  it('keeps progress chip counts in step with the format filter', () => {
    renderDashboard();
    fireEvent.click(screen.getByRole('button', { name: 'Guided' }));
    expect(screen.getByRole('button', { name: /^All\s*1$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Completed\s*1$/ })).toBeTruthy();
  });

  it('tucks Mathematics into a secondary collapsible CS & Math Foundations shelf unless expanded or searched', () => {
    EXTRA_TRACKS.math = true;
    render(
      <CoursesDashboard
        courses={MATH_COURSES}
        inputs={INPUTS}
        accessLine="Open access line"
        onOpenCourse={vi.fn()}
        onOpenItem={vi.fn()}
      />,
    );
    const toggle = screen.getByRole('button', { name: /CS & Math Foundations \(Mathematics\)/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: /^Calculus, / })).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: /^Calculus, / })).toBeTruthy();
  });
});
