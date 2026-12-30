// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { writeStorageJson } from '@/store/persistence';
import { CourseTree } from './CourseTree';

const items = vi.hoisted(() => {
  const lockedItem = {
    id: 'three-sum',
    kind: 'problem',
    title: 'Three Sum',
    pluginId: 'three-sum',
    tags: [],
    courseId: 'arrays',
    topicId: 'basics',
    status: 'active',
    prereqs: [],
    locked: true,
    unlock: { required_plan: 'pro' },
  };
  const freeItem = {
    id: 'two-sum',
    difficulty: 'Easy',
    kind: 'problem',
    title: 'Two Sum',
    pluginId: 'two-sum',
    tags: [],
    courseId: 'arrays',
    topicId: 'basics',
    status: 'active',
    prereqs: [],
  };
  return { lockedItem, freeItem, all: [freeItem, lockedItem] } as unknown as {
    lockedItem: Item;
    freeItem: Item;
    all: Item[];
  };
});

vi.mock('@/content/taxonomy', () => {
  const tracks = [{ id: 'algos', title: 'Algorithms' }];
  return {
    useContentTracks: () => tracks,
    getCategoriesForTrack: () => [{ id: 'arrays', title: 'Arrays' }],
  };
});

vi.mock('@/content/browse', () => ({
  getBrowseItemsForCategory: () => items.all,
}));

vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  catalog: {
    items: items.all,
    getItem: (id: string) => items.all.find((it) => it.id === id),
  },
}));

vi.mock('@/store/study', () => ({
  useLearningStateResolver: () => (item: Item) => ({
    completed: item.id === 'two-sum',
    mastered: false,
  }),
}));

vi.mock('@/store/persistence', () => ({
  readStorageJson: <T,>(_key: string, fallback: T) => fallback,
  writeStorageJson: vi.fn(),
}));

const access = vi.hoisted(() => ({ signedIn: false }));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => (id: string) =>
    !access.signedIn && id === items.lockedItem.id
      ? { locked: true, reason: 'sign-in' as const }
      : { locked: false },
}));

describe('CourseTree lock indicator', () => {
  beforeEach(() => {
    access.signedIn = false;
  });
  afterEach(cleanup);

  it('combines completion and difficulty and restores the original tree on clear', () => {
    render(
      <CourseTree
        showBulkToggle
        initialOpen={{ trackId: 'algos', categoryId: 'arrays' }}
        onProblem={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Course difficulty' }), {
      target: { value: 'Easy' },
    });
    expect(screen.getByText('Two Sum')).toBeTruthy();
    expect(screen.queryByText('Three Sum')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Course progress' }), {
      target: { value: 'todo' },
    });
    expect(screen.getByRole('status').textContent).toContain('No lessons or problems');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('Three Sum')).toBeTruthy();
  });

  it('searches by keyboard and preserves hidden branches through filtered expansion and collapse', () => {
    render(
      <CourseTree
        showBulkToggle
        storageKey="course-tree-test"
        initialOpen={{ trackId: 'other-track', categoryId: 'other-category' }}
        onProblem={vi.fn()}
      />,
    );
    const expand = screen.getByRole('button', { name: 'Expand all' });
    fireEvent.keyDown(expand, { key: '/' });
    const search = screen.getByRole('searchbox', { name: 'Search courses' });
    expect(document.activeElement).toBe(search);
    fireEvent.change(search, { target: { value: 'two sum' } });
    expect(screen.getByRole('status').textContent).toContain('1 matching item');
    fireEvent.click(expand);
    expect(screen.getByText('Two Sum')).toBeTruthy();
    expect(screen.queryByText('Three Sum')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(writeStorageJson).toHaveBeenLastCalledWith('course-tree-test', {
      tracks: ['other-track'],
      cats: ['other-category'],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect((search as HTMLInputElement).value).toBe('');
  });

  it('marks anonymous problem restrictions as sign-in requirements', () => {
    render(
      <CourseTree initialOpen={{ trackId: 'algos', categoryId: 'arrays' }} onProblem={vi.fn()} />,
    );

    // One chip, on the locked row only.
    const chips = screen.getAllByTestId('course-tree-lock');
    expect(chips).toHaveLength(1);
    expect(chips[0]?.textContent).toContain('Sign in');
    expect(chips[0]?.getAttribute('data-lock')).toBe('sign-in');

    // Non-interactive: the chip must not add a nested button to the row.
    expect(chips[0]?.tagName).toBe('SPAN');
    expect(chips[0]?.querySelector('button')).toBeNull();

    // The lock reaches assistive tech through the row button's name, not the chip,
    // and it is appended to the existing name rather than replacing it.
    expect(chips[0]?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('button', { name: /Three Sum/ }).textContent).toContain(
      'locked — sign in to unlock',
    );
    expect(screen.getByRole('button', { name: /Two Sum$/ })).toBeTruthy();
  });

  it('opens every problem for a signed-in account despite stale catalog Pro flags', () => {
    access.signedIn = true;
    const onProblem = vi.fn();
    render(
      <CourseTree initialOpen={{ trackId: 'algos', categoryId: 'arrays' }} onProblem={onProblem} />,
    );

    expect(screen.queryByTestId('course-tree-lock')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Three Sum$/ }));
    expect(onProblem).toHaveBeenCalledWith(items.lockedItem, 'arrays');
  });
});
