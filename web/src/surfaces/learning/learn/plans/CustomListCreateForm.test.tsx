/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudyListRecord } from '@/store/persistence/studyLists';

const createStudyList = vi.hoisted(() => vi.fn());
vi.mock('@/store/persistence/studyLists', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/persistence/studyLists')>()),
  createStudyList,
}));

const { CustomListCreateForm } = await import('./CustomListCreateForm');

const list: StudyListRecord = {
  id: 'list-1',
  title: 'Graphs',
  description: '',
  color: 'blue',
  itemIds: ['union-find', 'dijkstra'],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};
const plan = {
  id: 'binary-search-mastery',
  title: 'Binary Search Mastery',
  itemIds: ['binary-search', 'imp-52-missing-number', 'imp-54-find-peak-element'],
};
const onError = vi.fn();

function renderForm() {
  render(
    <CustomListCreateForm
      lists={[list]}
      plans={[plan]}
      isSolved={(itemId) => itemId === 'binary-search'}
      onError={onError}
    />,
  );
}

const titleField = () => screen.getByLabelText<HTMLInputElement>('New custom list title');
const start = (value: string) =>
  fireEvent.change(screen.getByLabelText('Start from'), { target: { value } });

beforeEach(() => {
  createStudyList.mockReset().mockResolvedValue(list);
  onError.mockReset();
});
afterEach(cleanup);

describe('CustomListCreateForm', () => {
  it('starts empty unless a source is chosen', async () => {
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Mistakes to redo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(createStudyList).toHaveBeenCalledWith({
        title: 'Mistakes to redo',
        color: 'blue',
        itemIds: [],
      }),
    );
    await waitFor(() => expect(titleField().value).toBe(''));
  });

  it('fills the list from a plan and can leave out solved problems', async () => {
    renderForm();
    start('plan:binary-search-mastery');
    expect(titleField().value).toBe('Binary Search Mastery');
    expect(screen.getByRole('status').textContent).toBe('3 problems');
    fireEvent.click(screen.getByLabelText('Leave out problems I solved'));
    expect(screen.getByRole('status').textContent).toBe('2 problems');
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(createStudyList).toHaveBeenCalledWith({
        title: 'Binary Search Mastery',
        color: 'blue',
        itemIds: ['imp-52-missing-number', 'imp-54-find-peak-element'],
      }),
    );
  });

  it('keeps a typed name when the source changes', () => {
    renderForm();
    fireEvent.change(titleField(), { target: { value: 'My own name' } });
    start('list:list-1');
    expect(titleField().value).toBe('My own name');
    fireEvent.change(titleField(), { target: { value: '' } });
    start('empty');
    start('list:list-1');
    expect(titleField().value).toBe('Graphs (copy)');
  });

  it('keeps the form when the list could not be made', async () => {
    createStudyList.mockResolvedValue(null);
    renderForm();
    start('list:list-1');
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(onError).toHaveBeenLastCalledWith('Could not create study list. Please try again.'),
    );
    expect(titleField().value).toBe('Graphs (copy)');
  });
});
