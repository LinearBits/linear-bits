/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Item } from '@/content';
import { STORAGE_KEYS } from '@/store/storageKeys';

const api = vi.hoisted(() => ({
  listLearningAiHistory: vi.fn(),
  deleteLearningAiHistory: vi.fn(),
}));
const highlights = vi.hoisted(() => ({
  registerCoachHighlights: vi.fn(),
  removeCoachHighlightsForAnswer: vi.fn(),
  clearCoachHighlightsForAccount: vi.fn(),
}));

vi.mock('@/platform/api/learningAi', () => api);
vi.mock('@/store/user-prefs/coachHighlights', () => highlights);

import { SavedGuidance } from './SavedGuidance';
import { publishAiCoachHistoryDeletion } from '@/store/study/aiCoachHistoryEvents';
import {
  deleteScratch,
  getMultiScratches,
  resetMultiScratchesForTests,
} from '@/store/persistence/multiScratchStore';

const item: Item = {
  id: 'two-sum',
  kind: 'problem',
  pluginId: 'two-sum',
  title: 'Two Sum',
  tags: ['array'],
  status: 'todo',
  prereqs: [],
  courseId: 'arrays',
  topicId: 'searching',
  curriculumRole: 'practice',
  requiredForCompletion: true,
  skillIds: ['hash-map'],
  learningObjectives: ['Maintain a map of values already seen.'],
  contentVersion: '1',
};

const saved = {
  id: 'saved-1',
  itemId: item.id,
  mode: 'concept_explanation',
  text: 'Track what has already appeared.',
  citations: [{ id: 'two-sum', title: 'Two Sum' }],
  policyVersion: 'learning-ai-v1',
  provider: 'test-provider',
  createdAt: '2026-10-29T12:00:00Z',
};

describe('SavedGuidance', () => {
  beforeEach(() => {
    api.listLearningAiHistory.mockReset();
    api.deleteLearningAiHistory.mockReset();
    highlights.registerCoachHighlights.mockReset();
    highlights.removeCoachHighlightsForAnswer.mockReset();
    highlights.clearCoachHighlightsForAccount.mockReset();
    api.listLearningAiHistory.mockResolvedValue([saved]);
    api.deleteLearningAiHistory.mockResolvedValue(undefined);
    resetMultiScratchesForTests();
  });

  it('loads privately on demand, reopens without AI, and deletes one saved answer', async () => {
    render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    expect(api.listLearningAiHistory).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await screen.findByText(saved.text);
    expect(api.listLearningAiHistory).toHaveBeenCalledWith(item.id, expect.any(Object));
    expect(highlights.registerCoachHighlights).toHaveBeenCalledWith({
      accountId: 'learner-a',
      item,
      historyId: saved.id,
      text: saved.text,
    });

    fireEvent.click(screen.getByText(/Plain-language explanation/));
    fireEvent.click(screen.getByRole('button', { name: 'Delete this answer' }));
    await waitFor(() => expect(api.deleteLearningAiHistory).toHaveBeenCalledWith(saved.id));
    expect(highlights.removeCoachHighlightsForAnswer).toHaveBeenCalledWith({
      accountId: 'learner-a',
      itemId: item.id,
      historyId: saved.id,
    });
    await waitFor(() => expect(screen.queryByText(saved.text)).toBeNull());
  });

  it('filters guidance by source or text and sorts it without another request', async () => {
    const earlier = {
      ...saved,
      id: 'saved-2',
      text: 'Use an index.',
      citations: [],
      createdAt: '2026-10-01T12:00:00Z',
    };
    api.listLearningAiHistory.mockResolvedValue([saved, earlier]);
    render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    const search = await screen.findByRole('searchbox', { name: 'Search saved guidance' });
    fireEvent.change(search, { target: { value: 'two sum' } });
    expect(screen.queryByText(earlier.text)).toBeNull();
    fireEvent.change(search, { target: { value: 'index' } });
    expect(screen.queryByText(saved.text)).toBeNull();
    fireEvent.change(search, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Sort saved guidance'), { target: { value: 'oldest' } });
    expect(screen.getAllByRole('listitem')[0]?.textContent).toContain(earlier.text);
    expect(api.listLearningAiHistory).toHaveBeenCalledTimes(1);
  });

  it('requires a second action before clearing all saved answers and highlights', async () => {
    render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await screen.findByText(saved.text);

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete saved Coach answers for every problem' }),
    );
    expect(api.deleteLearningAiHistory).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Confirm: delete saved Coach answers for every problem' }),
    );
    await waitFor(() => expect(api.deleteLearningAiHistory).toHaveBeenCalledWith());
    expect(highlights.clearCoachHighlightsForAccount).toHaveBeenCalledWith('learner-a');
    await waitFor(() => expect(screen.queryByText(saved.text)).toBeNull());
  });

  it('hides old-account answers immediately and keeps account-wide deletion available', async () => {
    api.listLearningAiHistory.mockResolvedValueOnce([saved]);
    api.listLearningAiHistory.mockImplementationOnce(() => new Promise(() => undefined));
    const { rerender } = render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await screen.findByText(saved.text);

    rerender(<SavedGuidance accountId="learner-b" item={item} refreshKey={0} />);
    expect(screen.queryByText(saved.text)).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Delete saved Coach answers for every problem' }),
    ).toBeTruthy();
  });

  it('removes an individually deleted answer from every mounted Coach panel', async () => {
    render(
      <>
        <SavedGuidance accountId="learner-a" item={item} refreshKey={0} />
        <SavedGuidance accountId="learner-a" item={item} refreshKey={0} />
      </>,
    );
    for (const toggle of screen.getAllByRole('button', { name: 'Saved guidance' })) {
      fireEvent.click(toggle);
    }
    await waitFor(() => expect(screen.getAllByText(saved.text)).toHaveLength(2));

    fireEvent.click(screen.getAllByText(/Plain-language explanation/)[0]!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete this answer' })[0]!);
    await waitFor(() => expect(screen.queryByText(saved.text)).toBeNull());
    expect(api.listLearningAiHistory).toHaveBeenCalledTimes(1);
  });

  it('clears all mounted answers and ignores an in-flight stale list after external deletion', async () => {
    let resolveList!: (entries: (typeof saved)[]) => void;
    api.listLearningAiHistory.mockImplementationOnce(
      () =>
        new Promise<(typeof saved)[]>((resolve) => {
          resolveList = resolve;
        }),
    );
    render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await waitFor(() => expect(api.listLearningAiHistory).toHaveBeenCalledTimes(1));

    publishAiCoachHistoryDeletion({ accountId: 'learner-a' });
    resolveList([saved]);
    await waitFor(() => expect(screen.queryByText(saved.text)).toBeNull());
    expect(api.listLearningAiHistory).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await waitFor(() => expect(api.listLearningAiHistory).toHaveBeenCalledTimes(2));
  });

  it('refetches remaining answers after one is deleted while its list is loading', async () => {
    let resolveList!: (entries: (typeof saved)[]) => void;
    const remaining = { ...saved, id: 'saved-2', text: 'Use a second pointer.' };
    api.listLearningAiHistory.mockImplementationOnce(
      () =>
        new Promise<(typeof saved)[]>((resolve) => {
          resolveList = resolve;
        }),
    );
    api.listLearningAiHistory.mockResolvedValueOnce([remaining]);
    render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await waitFor(() => expect(api.listLearningAiHistory).toHaveBeenCalledTimes(1));

    publishAiCoachHistoryDeletion({ accountId: 'learner-a', historyId: saved.id });
    resolveList([saved, remaining]);
    await waitFor(() => expect(api.listLearningAiHistory).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(remaining.text)).toBeTruthy();
    expect(screen.queryByText(saved.text)).toBeNull();
  });

  it('clears a loaded answer when another tab broadcasts account deletion', async () => {
    render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await screen.findByText(saved.text);

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEYS.AI_COACH_HISTORY_INVALIDATION,
          newValue: JSON.stringify({ accountId: 'learner-a', nonce: 'remote-tab' }),
        }),
      );
    });
    expect(screen.queryByText(saved.text)).toBeNull();
    expect(api.listLearningAiHistory).toHaveBeenCalledTimes(1);
  });

  it('cleans the original account after an individual delete resolves during an account switch', async () => {
    let resolveDelete!: () => void;
    api.deleteLearningAiHistory.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    const view = render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await screen.findByText(saved.text);
    fireEvent.click(screen.getByText(/Plain-language explanation/));
    fireEvent.click(screen.getByRole('button', { name: 'Delete this answer' }));

    view.rerender(<SavedGuidance accountId="learner-b" item={item} refreshKey={0} />);
    await waitFor(() => expect(api.listLearningAiHistory).toHaveBeenCalledTimes(2));
    await screen.findByText(saved.text);
    await act(async () => resolveDelete());

    expect(highlights.removeCoachHighlightsForAnswer).toHaveBeenCalledWith({
      accountId: 'learner-a',
      itemId: item.id,
      historyId: saved.id,
    });
    expect(screen.getByText(saved.text)).toBeTruthy();
  });

  it('cleans the original account after delete-all resolves during an account switch', async () => {
    let resolveDelete!: () => void;
    api.deleteLearningAiHistory.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    const view = render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await screen.findByText(saved.text);
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete saved Coach answers for every problem' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Confirm: delete saved Coach answers for every problem' }),
    );

    view.rerender(<SavedGuidance accountId="learner-b" item={item} refreshKey={0} />);
    await waitFor(() => expect(api.listLearningAiHistory).toHaveBeenCalledTimes(2));
    await screen.findByText(saved.text);
    await act(async () => resolveDelete());

    expect(highlights.clearCoachHighlightsForAccount).toHaveBeenCalledWith('learner-a');
    expect(screen.getByText(saved.text)).toBeTruthy();
  });

  it('saves an answer to scratch once and shows it saved until that pad is deleted', async () => {
    const coachPads = () => getMultiScratches().filter((pad) => pad.tags.includes('ai-coach'));
    render(<SavedGuidance accountId="learner-a" item={item} refreshKey={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Saved guidance' }));
    await screen.findByText(saved.text);

    const save = screen.getByRole('button', { name: 'Save to scratch' }) as HTMLButtonElement;
    fireEvent.click(save);
    fireEvent.click(save);
    expect(coachPads()).toHaveLength(1);
    const button = screen.getByRole('button', { name: 'Saved to scratch' }) as HTMLButtonElement;
    // Marked unavailable without `disabled`, which would drop the keyboard focus.
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(coachPads()).toHaveLength(1);

    act(() => void deleteScratch(coachPads()[0]!.id));
    fireEvent.click(screen.getByRole('button', { name: 'Save to scratch' }));
    expect(coachPads()).toHaveLength(1);
  });
});
