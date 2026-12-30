/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CustomListsShelf } from './CustomListsShelf';

const openProblem = vi.hoisted(() => vi.fn());
const recordGalleryPagerSession = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useStudyListsSync', () => ({
  useSyncedStudyLists: () => ({
    source: 'cloud',
    lists: [
      { id: 'a', title: 'Graphs', description: 'Warmup', itemIds: ['done', 'next'], color: 'blue' },
      { id: 'b', title: 'Arrays', description: 'Warmup', itemIds: ['done'], color: 'blue' },
      { id: 'c', title: 'Trees', description: 'Stretch', itemIds: ['next'], color: 'blue' },
    ],
  }),
}));
vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog: { getItem: (id: string) => ({ id }) } }),
}));
vi.mock('@/store/study', () => ({
  useLearningStateResolver: () => (item: { id: string }) => ({ completed: item.id === 'done' }),
}));
vi.mock('@/store/workspace', () => ({ useOptionalWorkspaceNavigation: () => ({ openProblem }) }));
vi.mock('@/store/study/galleryPagerSession', () => ({ recordGalleryPagerSession }));
vi.mock('@/shell/ToastProvider', () => ({ useToast: () => ({ push: vi.fn() }) }));
vi.mock('./CustomListCreateForm', () => ({ CustomListCreateForm: () => null }));

afterEach(cleanup);

it('filters lists by text and progress without changing practice order', () => {
  render(<CustomListsShelf />);
  const search = screen.getByRole('searchbox', { name: 'Search custom lists' });
  fireEvent.change(search, { target: { value: 'Warmup' } });
  expect(screen.queryByText('Trees')).toBeNull();
  fireEvent.change(screen.getByRole('combobox', { name: 'Sort custom lists' }), {
    target: { value: 'progress' },
  });
  expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('Arrays');
  fireEvent.click(screen.getByRole('button', { name: 'Unfinished only' }));
  expect(screen.queryByText('Arrays')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
  expect(recordGalleryPagerSession).toHaveBeenCalledWith(
    expect.objectContaining({ itemIds: ['done', 'next'] }),
  );
  expect(openProblem).toHaveBeenCalledWith('next');
  fireEvent.change(search, { target: { value: 'arrays' } });
  expect(screen.getByText('No matching lists.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
});
