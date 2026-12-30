/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Course, Item } from '@/content/types';
import type { MapCardData } from '@/domain/learn/mapTypes';
import type { CourseSummary } from './coursesDashboardModel';

vi.mock('@/surfaces/commerce/billing/cards/ContentLockChip', () => ({
  ContentLockChip: () => <span>Pro</span>,
}));

import { CourseSyllabus } from './CourseSyllabus';

function item(id: string, topicId: string, kind: Item['kind']): Item {
  return {
    id,
    kind,
    title: id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'arrays',
    topicId,
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
  };
}

const COURSE: Course = {
  id: 'arrays',
  title: 'Arrays',
  topics: [
    {
      id: 'search',
      title: 'Searching',
      courseId: 'arrays',
      items: [
        item('read', 'search', 'reading'),
        item('solve', 'search', 'problem'),
        item('check', 'search', 'quiz'),
      ],
    },
    {
      id: 'bank',
      title: 'Problem bank',
      courseId: 'arrays',
      items: [item('extra-1', 'bank', 'problem'), item('extra-2', 'bank', 'problem')],
    },
  ],
};

function card(refId: string, extra: Partial<MapCardData>): MapCardData {
  return { variant: 'item', refId, title: refId, status: 'available', progress: 0, ...extra };
}

const CARDS: MapCardData[] = [
  card('read', { kind: 'reading', completed: true, status: 'in-progress', topicId: 'search' }),
  card('solve', {
    kind: 'problem',
    beacon: true,
    difficulty: 'Medium',
    meta: '15 min',
    topicId: 'search',
  }),
  card('check', { kind: 'quiz', status: 'locked', blockedBy: ['solve'], topicId: 'search' }),
  card('extra-1', {
    kind: 'problem',
    curriculumRole: 'practice',
    requiredForCompletion: false,
    paywallLocked: true,
    status: 'locked',
    topicId: 'bank',
  }),
  card('extra-2', {
    kind: 'problem',
    curriculumRole: 'practice',
    requiredForCompletion: false,
    topicId: 'bank',
  }),
];

const SUMMARY: CourseSummary = {
  id: 'arrays',
  title: 'Arrays',
  summary: 'Two pointers and windows.',
  state: 'in-progress',
  format: 'practice',
  progress: 1 / 3,
  requiredDone: 1,
  requiredTotal: 3,
  materials: {
    learn: { total: 1, done: 1 },
    practice: { total: 3, done: 0 },
    check: { total: 1, done: 0 },
  },
  sections: 2,
  minutesLeft: 23,
  reviewDue: 0,
  next: {
    id: 'solve',
    title: 'solve',
    kind: 'problem',
    courseId: 'arrays',
    sectionTitle: 'Searching',
  },
  review: null,
  lastActivity: 0,
  openId: 'arrays',
};

function renderSyllabus(
  overrides: {
    summary?: CourseSummary;
    cards?: MapCardData[];
    lockLabels?: Map<string, string>;
    chapterId?: string;
  } = {},
) {
  const onOpenCard = vi.fn();
  const onBack = vi.fn();
  const onSelectChapter = vi.fn();
  render(
    <CourseSyllabus
      course={COURSE}
      summary={overrides.summary ?? SUMMARY}
      cards={overrides.cards ?? CARDS}
      {...(overrides.lockLabels ? { lockLabels: overrides.lockLabels } : {})}
      trackId="data-structures"
      trackTitle="Data Structures"
      backLabel="All courses"
      onBack={onBack}
      onOpenCard={onOpenCard}
      onSelectChapter={onSelectChapter}
      {...(overrides.chapterId ? { chapterId: overrides.chapterId } : {})}
    />,
  );
  return { onOpenCard, onBack, onSelectChapter };
}

it('keeps the selected section and a link to its course in the syllabus header', () => {
  renderSyllabus({ chapterId: 'search' });
  const nav = screen.getByRole('navigation', { name: 'Course location' });
  expect(within(nav).getByRole('link', { name: 'Arrays' }).getAttribute('href')).toBe(
    '/learn/map/arrays',
  );
  expect(within(nav).getByText('Searching').getAttribute('aria-current')).toBe('location');
});

it('updates the course path while scrolling into and out of long chapters', async () => {
  renderSyllabus();
  const root = screen.getByTestId('course-syllabus');
  const nav = within(screen.getByRole('navigation', { name: 'Course location' }));
  const sections = root.querySelectorAll('[data-section-id]');
  Object.defineProperty(root, 'clientHeight', { value: 600 });
  sections.forEach((section, index) => {
    vi.spyOn(section, 'getBoundingClientRect').mockImplementation(() =>
      DOMRect.fromRect({ y: 650 + index * 990 - root.scrollTop, height: 990 }),
    );
  });

  fireEvent.scroll(root, { target: { scrollTop: 600 } });
  await waitFor(() => expect(nav.getByText('Searching')).toBeTruthy());
  fireEvent.scroll(root, { target: { scrollTop: 1700 } });
  await waitFor(() => expect(nav.getByText('Problem bank')).toBeTruthy());
  fireEvent.scroll(root, { target: { scrollTop: 0 } });
  await waitFor(() => expect(nav.getByText('Arrays').getAttribute('aria-current')).toBe('page'));
});

it('finds lessons with slash and resets an empty search in place', () => {
  renderSyllabus();
  const input = screen.getByRole<HTMLInputElement>('searchbox');
  fireEvent.keyDown(window, { key: '/' });
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: 'missing lesson' } });
  fireEvent.click(screen.getByRole('button', { name: 'Show search results' }));
  expect(document.activeElement).toBe(screen.getByText('0 items found'));
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(input.value).toBe('');
  expect(document.activeElement).toBe(input);
  expect(screen.getByRole('heading', { name: 'Searching' })).toBeTruthy();
});

it('combines study focus with material filters and clears both', () => {
  renderSyllabus({
    cards: CARDS.map((entry) =>
      entry.refId === 'read' ? { ...entry, status: 'review-due' } : entry,
    ),
  });
  const focus = screen.getByLabelText('Study focus');
  fireEvent.change(focus, { target: { value: 'required' } });
  expect(screen.getByText('3 items found')).toBeTruthy();
  fireEvent.change(focus, { target: { value: 'review' } });
  expect(screen.getByText('1 item found')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(screen.queryByText('1 item found')).toBeNull();
  expect(screen.getByRole('heading', { name: 'Problem bank' })).toBeTruthy();
});

it('opens a linked chapter and searches the syllabus by chapter or lesson', () => {
  const { onSelectChapter } = renderSyllabus({ chapterId: 'bank' });
  expect(document.activeElement?.getAttribute('data-section-id')).toBe('bank');
  const search = screen.getByRole<HTMLInputElement>('searchbox', {
    name: 'Search chapters and lessons',
  });
  fireEvent.change(search, { target: { value: 'Searching' } });
  expect(screen.getByRole('heading', { name: 'Searching' })).not.toBeNull();
  expect(screen.queryByRole('heading', { name: 'Problem bank' })).toBeNull();
  fireEvent.change(search, { target: { value: 'extra-2' } });
  expect(screen.getByRole('heading', { name: 'Problem bank' })).not.toBeNull();
  expect(screen.queryByRole('heading', { name: 'Searching' })).toBeNull();
  fireEvent.click(
    within(screen.getByRole('navigation', { name: 'Sections' })).getByRole('button', {
      name: /Searching/,
    }),
  );
  expect(onSelectChapter).toHaveBeenCalledWith('search');
  expect(search.value).toBe('');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('CourseSyllabus', () => {
  it('leads with the next step and splits each section into Learn, Practice and Check', () => {
    const { onOpenCard, onBack } = renderSyllabus();
    fireEvent.click(screen.getByRole('button', { name: /Resume: solve/ }));
    expect(onOpenCard).toHaveBeenCalledWith(expect.objectContaining({ refId: 'solve' }));

    const section = screen.getByRole('region', { name: 'Searching' });
    expect(within(section).getByText('Learn')).toBeTruthy();
    expect(within(section).getByText('Practice')).toBeTruthy();
    expect(within(section).getByText('Check')).toBeTruthy();
    expect(within(section).getByText('Up next')).toBeTruthy();
    expect(within(section).getByText('1/3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All courses' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('keeps prerequisite-locked rows closed but lets plan-locked rows open', () => {
    const { onOpenCard } = renderSyllabus();
    const locked = screen.getByRole('button', {
      name: /check, Checkpoint, locked, unlocks after solve/,
    });
    // Focusable (not `disabled`) so its unlock reason is reachable, but inert.
    expect((locked as HTMLButtonElement).disabled).toBe(false);
    expect(locked.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(locked);
    expect(onOpenCard).not.toHaveBeenCalled();
    expect(screen.getByText('After solve')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /extra-1, Problem, locked by plan/ }));
    expect(onOpenCard).toHaveBeenCalledWith(expect.objectContaining({ refId: 'extra-1' }));
  });

  it('labels optional sections once instead of tagging every row', () => {
    renderSyllabus();
    const bank = screen.getByRole('region', { name: 'Problem bank' });
    expect(within(bank).getByText('Extra practice')).toBeTruthy();
    expect(within(bank).queryByText('Optional')).toBeNull();
  });

  it('filters by material and hides finished work', () => {
    renderSyllabus();
    const material = screen.getByRole('group', { name: 'Material' });
    for (const filter of within(material).getAllByRole('button')) {
      expect(filter.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('button', { name: /^Check/ }));
    expect(screen.queryByRole('region', { name: 'Problem bank' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^read,/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^All\s*\d+$/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hide finished' }));
    expect(screen.queryByRole('button', { name: /^read,/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^solve,/ })).toBeTruthy();
  });

  it('defaults to the structured list layout and remembers switching to cards', () => {
    renderSyllabus();
    const section = screen.getByRole('region', { name: 'Searching' });
    expect(section.querySelectorAll('.syllabus-row').length).toBe(3);
    expect(section.querySelectorAll('.syllabus-card').length).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Cards' }));
    expect(localStorage.getItem('linearbits:syllabus-layout')).toBe('cards');
    expect(section.querySelectorAll('.syllabus-row').length).toBe(0);
    expect(section.querySelectorAll('.syllabus-card').length).toBe(3);
  });

  it('filters by difficulty when the course has rated problems', () => {
    renderSyllabus();
    fireEvent.change(screen.getByRole('combobox', { name: 'Difficulty' }), {
      target: { value: 'Medium' },
    });
    expect(screen.getByRole('button', { name: /^solve,/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^read,/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Problem bank' })).toBeNull();
  });

  it('goes back with Escape unless a field has focus', () => {
    const { onBack } = renderSyllabus();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Difficulty' }), { key: 'Escape' });
    expect(onBack).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('button', { name: /^solve,/ }), { key: 'Escape' });
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('ignores Escape from a dialog opened over the page', () => {
    const { onBack } = renderSyllabus();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const inside = document.createElement('button');
    dialog.append(inside);
    screen.getByTestId('course-syllabus').append(dialog);
    fireEvent.keyDown(inside, { key: 'Escape' });
    expect(onBack).not.toHaveBeenCalled();
  });

  it('opens the due review from the main button and keeps due items under Hide finished', () => {
    const cards = CARDS.map((card) =>
      card.refId === 'read' ? { ...card, status: 'review-due' as const } : card,
    );
    const { onOpenCard } = renderSyllabus({
      cards,
      summary: {
        ...SUMMARY,
        state: 'review-due',
        review: {
          id: 'read',
          title: 'read',
          kind: 'reading',
          courseId: 'arrays',
          sectionTitle: 'Searching',
        },
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Review: read/ }));
    expect(onOpenCard).toHaveBeenCalledWith(expect.objectContaining({ refId: 'read' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hide finished' }));
    expect(screen.getByRole('button', { name: /^read,.*review due/ })).toBeTruthy();
  });

  it('says why there is no next step when the rest is locked', () => {
    renderSyllabus({ summary: { ...SUMMARY, next: null } });
    expect(screen.getByText(/check unlocks after solve\./)).toBeTruthy();
  });

  it('names the plan-lock reason from the map label', () => {
    renderSyllabus({
      lockLabels: new Map([['extra-1', 'extra-1, problem, Locked, sign in to open']]),
    });
    expect(
      screen.getByRole('button', { name: 'extra-1, problem, Locked, sign in to open' }),
    ).toBeTruthy();
  });

  it('switches between the topics of its course from the hero', () => {
    const onOpenTopic = vi.fn();
    render(
      <CourseSyllabus
        course={COURSE}
        summary={SUMMARY}
        cards={CARDS}
        trackTitle="Data Structures"
        backLabel="Data Structures"
        onBack={vi.fn()}
        onOpenCard={vi.fn()}
        courseTopics={[
          { id: 'arrays', title: 'Arrays' },
          { id: 'trees', title: 'Trees' },
        ]}
        onOpenTopic={onOpenTopic}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Topics in Data Structures' });
    expect(
      within(nav)
        .getByRole('button', { name: /Arrays/ })
        .getAttribute('aria-current'),
    ).toBe('page');
    fireEvent.click(within(nav).getByRole('button', { name: /Arrays/ }));
    expect(onOpenTopic).not.toHaveBeenCalled();
    fireEvent.click(within(nav).getByRole('button', { name: /Trees/ }));
    expect(onOpenTopic).toHaveBeenCalledWith('trees');
  });

  it('keeps the topic switcher focused and starts the next topic with clean filters', () => {
    const topics = [
      { id: 'arrays', title: 'Arrays' },
      { id: 'trees', title: 'Trees' },
    ];
    const props = {
      summary: SUMMARY,
      cards: CARDS,
      trackTitle: 'Data Structures',
      backLabel: 'Data Structures',
      onBack: vi.fn(),
      onOpenCard: vi.fn(),
      courseTopics: topics,
      onOpenTopic: vi.fn(),
    };
    const { rerender } = render(<CourseSyllabus course={COURSE} {...props} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hide finished' }));
    const treesChip = screen.getByRole('button', { name: /Trees/ });
    treesChip.focus();

    rerender(<CourseSyllabus course={{ ...COURSE, id: 'trees', title: 'Trees' }} {...props} />);
    // Same element, still focused: the page was not rebuilt under the keyboard.
    expect(document.activeElement).toBe(treesChip);
    expect(treesChip.getAttribute('aria-current')).toBe('page');
    expect(
      (screen.getByRole('checkbox', { name: 'Hide finished' }) as HTMLInputElement).checked,
    ).toBe(false);
  });
});
