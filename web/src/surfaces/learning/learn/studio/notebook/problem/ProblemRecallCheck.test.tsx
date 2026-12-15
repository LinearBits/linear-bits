// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { ProblemRecallCheck } from './ProblemRecallCheck';

const stubs = vi.hoisted(() => ({
  auth: { configured: true, isAnonymous: false, userId: 'learner' },
  openAuthDialog: vi.fn(),
  pullRecallCheck: vi.fn(),
  gradeRecallCheck: vi.fn(),
  markRecallProblemCompleted: vi.fn(),
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => stubs.auth }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: stubs.openAuthDialog }));
vi.mock('@/platform/api/learningApi', () => stubs);
vi.mock('@/store/persistence/assessments', () => ({
  markRecallProblemCompleted: stubs.markRecallProblemCompleted,
}));

const item = { id: 'two-sum-sorted', pluginId: 'two-sum-sorted', title: 'Two Sum' } as Item;

describe('ProblemRecallCheck', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubs.auth.isAnonymous = false;
  });

  it('offers a guest practice without writing course evidence', async () => {
    stubs.auth.isAnonymous = true;
    stubs.pullRecallCheck.mockResolvedValue({
      ok: true,
      data: {
        contentVersion: 'current',
        levels: [
          {
            id: 'one',
            prompt: 'Which pattern applies?',
            options: [{ id: 'match', label: 'Two pointers' }],
          },
        ],
        progress: { completedLevelIds: [], completed: false },
      },
    });
    stubs.gradeRecallCheck.mockResolvedValue({
      ok: true,
      data: {
        correct: true,
        explanation: 'Move inward.',
        progress: { completedLevelIds: ['one'], completed: true },
        saved: false,
      },
    });
    render(<ProblemRecallCheck item={item} />);
    fireEvent.click(screen.getByRole('button', { name: 'Recall check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Two pointers' }));
    expect(await screen.findByText('Recall complete for this visit.')).toBeTruthy();
    expect(stubs.openAuthDialog).not.toHaveBeenCalled();
    expect(stubs.markRecallProblemCompleted).not.toHaveBeenCalled();
  });

  it('honors an explicit sign-in gate on the problem', () => {
    stubs.auth.isAnonymous = true;
    render(
      <ProblemRecallCheck
        item={{ ...item, locked: true, unlock: { requires_auth: true } } as Item}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Recall check' }));
    expect(stubs.openAuthDialog).toHaveBeenCalledWith({
      tab: 'signup',
      source: 'problem-recall-check',
    });
    expect(stubs.pullRecallCheck).not.toHaveBeenCalled();
  });

  it('loads the real grading route and credits the signed-in learner when it passes', async () => {
    stubs.pullRecallCheck.mockResolvedValue({
      ok: true,
      data: {
        contentVersion: 'current',
        levels: [
          {
            id: 'one',
            prompt: 'Which pattern applies?',
            options: [{ id: 'match', label: 'Two pointers' }],
          },
        ],
        progress: { completedLevelIds: [], completed: false },
      },
    });
    stubs.gradeRecallCheck.mockResolvedValue({
      ok: true,
      data: {
        correct: true,
        explanation: 'Move inward.',
        progress: { completedLevelIds: ['one'], completed: true },
      },
    });
    render(<ProblemRecallCheck item={item} />);
    fireEvent.click(screen.getByRole('button', { name: 'Recall check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Two pointers' }));
    await waitFor(() => expect(stubs.markRecallProblemCompleted).toHaveBeenCalledWith(item.id));
    expect(stubs.gradeRecallCheck).toHaveBeenCalledWith(
      item.id,
      {
        contentVersion: 'current',
        levelId: 'one',
        optionId: 'match',
      },
      expect.any(AbortSignal),
    );
    expect(screen.getByText('Recall complete. This counts toward course completion.')).toBeTruthy();
  });
});
