/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const catalogPull = vi.hoisted(() => ({ fail: false }));
const focus = vi.hoisted(() => vi.fn());
const invalidate = vi.hoisted(() => vi.fn());

vi.mock('./coursesApi', () => ({
  fetchAdminCourseSources: vi.fn(async () => ({
    catalogDigest: 'abcdef0123456789',
    courses: [
      {
        id: 'arrays',
        title: 'Arrays & Hashing',
        archived: false,
        topics: 2,
        lessons: 1,
        problems: 2,
        checkpoints: 1,
      },
      {
        id: 'ext-math-calculus',
        title: 'Calculus',
        packId: 'math',
        archived: true,
        topics: 3,
        lessons: 7,
        problems: 0,
        checkpoints: 3,
      },
      {
        id: 'graphs',
        title: 'Graphs',
        archived: false,
        topics: 1,
        lessons: 1,
        problems: 3,
        checkpoints: 1,
      },
    ],
  })),
}));

const item = (id: string, kind: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind,
  title: id,
  estimatedMinutes: 10,
  ...extra,
});

vi.mock('../contentSelection', () => ({
  invalidateAdminCatalogPull: invalidate,
  pullAdminCatalogShared: vi.fn(async () => {
    if (catalogPull.fail) throw new Error('offline');
    return [
      {
        id: 'arrays',
        title: 'Arrays & Hashing',
        summary: 'Arrays summary.',
        icon: 'Table',
        group: 'curated',
        family: 'DataStructures',
        problemCount: 2,
        topics: [
          {
            id: 'search',
            title: 'Searching',
            items: [
              item('a-read', 'reading'),
              item('a-p1', 'problem'),
              item('a-p2', 'problem'),
              item('a-draft', 'problem', { published: false }),
              item('a-quiz', 'quiz'),
            ],
          },
          { id: 'later', title: 'Later', items: [] },
        ],
      },
      {
        id: 'graphs',
        title: 'Graphs',
        group: 'curated',
        family: 'Algorithms',
        problemCount: 3,
        topics: [
          {
            id: 'bfs',
            title: 'BFS',
            items: [item('g1', 'reading'), item('g2', 'problem'), item('g3', 'quiz')],
          },
        ],
      },
    ];
  }),
}));

vi.mock('../quality/courseHealth', () => ({
  validateCatalogHealth: () => [
    {
      contractVersion: 1,
      generatedAt: '',
      courseId: 'arrays',
      status: 'needs_attention',
      requiredItems: 3,
      issues: [
        {
          code: 'missing_practice',
          severity: 'warning',
          courseId: 'arrays',
          topicId: 'later',
          message: 'Later has no practice.',
        },
        {
          code: 'missing_objectives',
          severity: 'warning',
          courseId: 'arrays',
          itemId: 'a-p1',
          message: 'a-p1 has no objectives.',
        },
      ],
    },
    {
      contractVersion: 1,
      generatedAt: '',
      courseId: 'graphs',
      status: 'healthy',
      requiredItems: 3,
      issues: [],
    },
  ],
}));

vi.mock('@linearbits/shared/api/contentApi', () => ({
  pullContentBrowse: vi.fn(async () => ({
    tracks: [
      {
        id: 'data-structures',
        title: 'Data Structures',
        summary: '',
        icon: 'ListTree',
        categoryIds: ['arrays'],
      },
      {
        id: 'algorithms',
        title: 'Algorithms',
        summary: '',
        icon: 'Network',
        categoryIds: ['graphs'],
      },
    ],
    categories: [
      {
        id: 'arrays',
        title: 'Arrays',
        itemMode: 'problems',
        curriculumContract: 'teach-practice-assess',
        sources: [{ courseId: 'arrays' }],
      },
      {
        id: 'graphs',
        title: 'Graphs',
        itemMode: 'problems',
        curriculumContract: 'teach-practice-assess',
        sources: [{ courseId: 'graphs' }],
      },
    ],
  })),
}));

vi.mock('@/lib/extensions/installedPacks', () => ({
  installedPluginPacks: [],
  inTreePlatformModules: [],
  packTrackSections: new Map(),
}));

vi.mock('../catalogFocus', () => ({ requestCatalogCourseFocus: focus }));

import { CoursesPanel } from './CoursesPanel';

afterEach(() => {
  cleanup();
  catalogPull.fail = false;
  focus.mockClear();
  invalidate.mockClear();
});

function rowFor(title: string): HTMLElement {
  return screen.getByText(title).closest('li') as HTMLElement;
}

describe('CoursesPanel', () => {
  it('groups live courses by track with their source, composition and health', async () => {
    render(<CoursesPanel />);
    expect(await screen.findByRole('heading', { name: /Data Structures/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Algorithms/ })).toBeTruthy();

    const arrays = within(rowFor('Arrays & Hashing'));
    expect(arrays.getByText('Built-in')).toBeTruthy();
    expect(arrays.getByText('2 problems')).toBeTruthy();
    expect(arrays.getByText('1 draft')).toBeTruthy();
    expect(arrays.getByText('2 warnings')).toBeTruthy();
    expect(within(rowFor('Graphs')).getByText('Healthy')).toBeTruthy();

    // Archived courses stay out of the default Live view.
    expect(screen.queryByText('Calculus')).toBeNull();
    expect(screen.getByText('3 courses · 1 from packs')).toBeTruthy();
    expect(screen.getByText('catalog abcdef012345')).toBeTruthy();
  });

  it('filters to courses that need attention and to archived pack courses', async () => {
    render(<CoursesPanel />);
    await screen.findByText('Graphs');
    fireEvent.click(screen.getByRole('button', { name: /Needs attention/ }));
    expect(screen.getByText('Arrays & Hashing')).toBeTruthy();
    expect(screen.queryByText('Graphs')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Archived/ }));
    const calculus = within(rowFor('Calculus'));
    expect(calculus.getByText('math')).toBeTruthy();
    expect(calculus.getByText('not in this build')).toBeTruthy();
    expect(calculus.getAllByText('Archived').length).toBeGreaterThan(0);
  });

  it('expands a course into per-section counts and its health issues', async () => {
    render(<CoursesPanel />);
    await screen.findByText('Arrays & Hashing');
    fireEvent.click(screen.getByRole('button', { name: 'Show sections of Arrays & Hashing' }));
    const table = screen.getByRole('table');
    const later = within(
      within(table).getByRole('rowheader', { name: /Later/ }).closest('tr') as HTMLElement,
    );
    expect(later.getByText('empty')).toBeTruthy();
    // Issues tagged only with an item still land on that item's section.
    const searching = within(
      within(table)
        .getByRole('rowheader', { name: /Searching/ })
        .closest('tr') as HTMLElement,
    );
    expect(searching.getAllByRole('cell').at(-1)?.textContent).toBe('1');
    expect(screen.getByText('Later has no practice.')).toBeTruthy();
  });

  it('hands a course to the Catalog editor', async () => {
    const onEditCourse = vi.fn();
    render(<CoursesPanel onEditCourse={onEditCourse} />);
    await screen.findByText('Graphs');
    fireEvent.click(screen.getByRole('button', { name: 'Edit Graphs in Catalog' }));
    expect(focus).toHaveBeenCalledWith('graphs');
    expect(onEditCourse).toHaveBeenCalledWith('graphs');
    expect(
      screen.getByRole('link', { name: 'Open Graphs as a learner' }).getAttribute('href'),
    ).toBe('/learn/map/graphs');
  });

  it('still lists courses when the full catalog cannot load', async () => {
    catalogPull.fail = true;
    render(<CoursesPanel />);
    expect(await screen.findByText(/The full catalog did not load/)).toBeTruthy();
    expect(within(rowFor('Graphs')).getByText('3 problems')).toBeTruthy();
    expect(within(rowFor('Graphs')).getByText('Live')).toBeTruthy();
  });

  it('counts only live pack courses and offers no learner link for archived ones', async () => {
    render(<CoursesPanel />);
    await screen.findByText('Graphs');
    expect(
      within(
        screen.getByText('From course packs').closest('.admin-stat-card') as HTMLElement,
      ).getByText('0'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Archived/ }));
    expect(screen.queryByRole('link', { name: 'Open Calculus as a learner' })).toBeNull();
  });

  it('drops the cached catalog when Refresh is pressed', async () => {
    render(<CoursesPanel />);
    await screen.findByText('Graphs');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh courses' }));
    expect(invalidate).toHaveBeenCalledOnce();
  });
});
