/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: {
    current: {
      loading: false,
      authUnavailable: false,
      isAnonymous: false,
      impersonating: false,
      userId: 'learner-a',
      profile: { id: 'learner-a' },
      identityEpoch: 1,
    } as Record<string, unknown>,
  },
  deleteHistory: vi.fn<() => Promise<void>>(),
  clearHighlights: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => mocks.auth.current,
}));
vi.mock('@/platform/api/learningAi', () => ({
  deleteLearningAiHistory: mocks.deleteHistory,
}));
vi.mock('@/store/user-prefs/coachHighlights', () => ({
  clearCoachHighlightsForAccount: mocks.clearHighlights,
}));

import { SavedAiCoachDataSection } from './SavedAiCoachDataSection';
import { subscribeAiCoachHistoryDeletion } from '@/store/study/aiCoachHistoryEvents';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.auth.current = {
    loading: false,
    authUnavailable: false,
    isAnonymous: false,
    impersonating: false,
    userId: 'learner-a',
    profile: { id: 'learner-a' },
    identityEpoch: 1,
  };
});

describe('SavedAiCoachDataSection', () => {
  it('lets a Free member delete only after a second explicit action', async () => {
    mocks.deleteHistory.mockResolvedValue();
    const deletions: string[] = [];
    const unsubscribe = subscribeAiCoachHistoryDeletion((event) => deletions.push(event.accountId));
    render(<SavedAiCoachDataSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved answers' }));
    expect(mocks.deleteHistory).not.toHaveBeenCalled();
    expect(screen.getByText(/Your manual circles and learning progress stay/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('deleted'));
    expect(mocks.deleteHistory).toHaveBeenCalledTimes(1);
    expect(mocks.clearHighlights).toHaveBeenCalledWith('learner-a', expect.anything());
    expect(deletions).toEqual(['learner-a']);
    unsubscribe();
  });

  it('cancels without a request and keeps local highlights after a failed delete', async () => {
    mocks.deleteHistory.mockRejectedValue(new Error('network'));
    render(<SavedAiCoachDataSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved answers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mocks.deleteHistory).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved answers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('could not be deleted'),
    );
    expect(mocks.clearHighlights).not.toHaveBeenCalled();
  });

  it('ignores a stale completion after the signed-in account changes', async () => {
    const deletions: string[] = [];
    const unsubscribe = subscribeAiCoachHistoryDeletion((event) => deletions.push(event.accountId));
    let resolveDelete!: () => void;
    mocks.deleteHistory.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    const view = render(<SavedAiCoachDataSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved answers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
    mocks.auth.current = {
      loading: false,
      authUnavailable: false,
      isAnonymous: false,
      impersonating: false,
      userId: 'learner-b',
      profile: { id: 'learner-b' },
      identityEpoch: 2,
    };
    view.rerender(<SavedAiCoachDataSection />);
    await act(async () => resolveDelete());
    expect(mocks.clearHighlights).toHaveBeenCalledWith('learner-a', expect.anything());
    expect(deletions).toEqual(['learner-a']);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete saved answers' })).toBeTruthy();
    unsubscribe();
  });

  it('hides the account deletion action for guests and impersonated sessions', () => {
    mocks.auth.current = { ...mocks.auth.current, isAnonymous: true };
    const view = render(<SavedAiCoachDataSection />);
    expect(screen.queryByRole('button')).toBeNull();
    mocks.auth.current = { ...mocks.auth.current, isAnonymous: false, impersonating: true };
    view.rerender(<SavedAiCoachDataSection />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
