/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { CourseSummary } from './coursesDashboardModel';
import { CourseTopicsPage } from './CourseTopicsPage';

function topic(id: string, title: string, extra: Partial<CourseSummary> = {}): CourseSummary {
  return {
    id,
    title,
    summary: `${title} basics.`,
    state: 'not-started',
    format: 'practice',
    progress: 0,
    requiredDone: 0,
    requiredTotal: 4,
    materials: {
      learn: { total: 1, done: 0 },
      practice: { total: 3, done: 0 },
      check: { total: 1, done: 0 },
    },
    sections: 3,
    minutesLeft: 40,
    reviewDue: 0,
    next: {
      id: `${id}-1`,
      title: `${title} first step`,
      kind: 'reading',
      courseId: id,
      sectionTitle: 'Start',
    },
    review: null,
    lastActivity: 0,
    openId: id,
    ...extra,
  };
}

const ARRAYS = topic('arrays', 'Arrays', { state: 'in-progress', progress: 0.5, requiredDone: 2 });
const TREES = topic('trees', 'Trees', { format: 'guided', minutesLeft: 15 });
const COURSE: CourseSummary = {
  ...topic('data-structures', 'Data Structures', {
    state: 'in-progress',
    requiredDone: 2,
    requiredTotal: 8,
    sections: 2,
  }),
  next: {
    id: 'arrays-3',
    title: 'Two Sum',
    kind: 'problem',
    courseId: 'arrays',
    sectionTitle: 'Arrays · Start',
  },
  topics: [ARRAYS, TREES],
  openId: 'data-structures',
};

function renderPage() {
  const onBack = vi.fn();
  const onOpenTopic = vi.fn();
  const onOpenItem = vi.fn();
  render(
    <CourseTopicsPage
      course={COURSE}
      sectionLabel="Interview prep"
      backLabel="All courses"
      onBack={onBack}
      onOpenTopic={onOpenTopic}
      onOpenItem={onOpenItem}
    />,
  );
  return { onBack, onOpenTopic, onOpenItem };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('CourseTopicsPage', () => {
  it('starts the first matching topic in time order and clears the format filter', () => {
    const { onOpenItem } = renderPage();
    fireEvent.change(screen.getByLabelText('Sort topics'), { target: { value: 'shortest' } });
    fireEvent.change(screen.getByLabelText('Topic format'), { target: { value: 'guided' } });
    expect(screen.getByText('1 topic found')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Study Trees' }));
    expect(onOpenItem).toHaveBeenCalledWith('trees-1', 'trees');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    const section = screen.getByRole('region', { name: 'Topics in this course' });
    expect(
      within(section)
        .getAllByText(/Topic 0/)
        .map((label) => label.textContent),
    ).toEqual(['Topic 02', 'Topic 01']);
  });
  it('leads with the course and resumes inside the right topic', () => {
    const { onOpenItem } = renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Data Structures' })).toBeTruthy();
    expect(screen.getByText('Interview prep · 2 topics')).toBeTruthy();
    expect(screen.getByText('in Arrays · Start')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Resume: Two Sum/ }));
    expect(onOpenItem).toHaveBeenCalledWith('arrays-3', 'arrays');
  });

  it('lists its topics in path order as numbered cards that open the topic', () => {
    const { onOpenTopic, onOpenItem } = renderPage();
    const section = screen.getByRole('region', { name: 'Topics in this course' });
    expect(within(section).getByText('Topic 01')).toBeTruthy();
    expect(within(section).getByText('Topic 02')).toBeTruthy();
    fireEvent.click(
      within(section).getByRole('button', {
        name: /^Trees, Not started, 0% complete\. Open topic$/,
      }),
    );
    expect(onOpenTopic).toHaveBeenCalledWith('trees');
    fireEvent.click(within(section).getByRole('button', { name: 'Start Trees: Trees first step' }));
    expect(onOpenItem).toHaveBeenCalledWith('trees-1', 'trees');
  });

  it('filters topics by progress and remembers the list layout', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /^In progress/ }));
    expect(screen.getByRole('button', { name: /^Arrays, / })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Trees, / })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'List view' }));
    expect(localStorage.getItem('linearbits:course-topics:view')).toBe('list');
    expect(screen.getByText('01 · Arrays')).toBeTruthy();
  });

  it('searches within a course without renumbering results and clears before leaving', () => {
    const { onBack } = renderPage();
    const input = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search topics' });
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: '  TREES ' } });
    expect(screen.getByText('1 topic found')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'Enter' });
    const summary = screen.getByText('1 topic found');
    expect(document.activeElement).toBe(summary);
    expect(input.getAttribute('aria-controls')).toBe(summary.id);
    fireEvent.keyDown(summary, { key: 'Escape' });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('  TREES ');
    expect(screen.getByText('Topic 02')).toBeTruthy();
    expect(screen.queryByText('Topic 01')).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /^In progress/ }).disabled).toBe(
      true,
    );
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('');
    expect(screen.getByText('Topic 01')).toBeTruthy();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('resets search and progress together without changing chosen layout', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'List view' }));
    fireEvent.click(screen.getByRole('button', { name: /^In progress/ }));
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'Trees' } });
    expect(screen.getByText('0 topics found')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(document.activeElement).toBe(search);
    expect(screen.getByText('01 · Arrays')).toBeTruthy();
    expect(screen.getByText('02 · Trees')).toBeTruthy();
  });

  it('goes back with Escape', () => {
    const { onBack } = renderPage();
    fireEvent.keyDown(screen.getByRole('button', { name: /Resume: Two Sum/ }), { key: 'Escape' });
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('draws the course as a path of topics that each open', () => {
    const { onOpenTopic } = renderPage();
    const path = screen.getByRole('group', { name: 'Data Structures topics in order' });
    const segments = within(path).getAllByRole('button');
    expect(segments.map((segment) => segment.getAttribute('aria-label'))).toEqual([
      'Open topic 01 Arrays, 50% complete',
      'Open topic 02 Trees, 0% complete',
    ]);
    fireEvent.click(segments[1]!);
    expect(onOpenTopic).toHaveBeenCalledWith('trees');
  });
});
