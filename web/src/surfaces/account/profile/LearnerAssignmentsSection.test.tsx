/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Assignment } from '@linearbits/shared';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import { LearnerAssignmentsSection } from './LearnerAssignmentsSection';

const getLearnerAssignments = vi.hoisted(() => vi.fn());
const saveLearnerAssignmentStatus = vi.hoisted(() => vi.fn());
const enterProblemInMode = vi.hoisted(() => vi.fn());
const requestPlanProblemAccess = vi.hoisted(() => vi.fn());
const lockVerdictFor = vi.hoisted(() =>
  vi.fn((): CatalogAccessVerdict => ({ locked: false, read: true, practice: true })),
);

const personalization = vi.hoisted(() => ({
  canMark: true,
  needsSignIn: false,
  pending: false,
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({
    ...personalization,
    hideForGuest: false,
    requireAccount: () => true,
  }),
}));
vi.mock('@/surfaces/learning/learn/premium/PremiumFeatureUpsell', () => ({
  PremiumFeatureUpsell: ({ title }: { title: string }) => <p>{title}</p>,
}));
vi.mock('@/platform/api/coachingApi', () => ({
  getLearnerAssignments: (...args: unknown[]) => getLearnerAssignments(...args),
  saveLearnerAssignmentStatus: (...args: unknown[]) => saveLearnerAssignmentStatus(...args),
}));

const auth = vi.hoisted(() => ({
  userId: 'user-1' as string | null,
  isAnonymous: false,
  loading: false,
  identityEpoch: 1,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth,
  useAuthOptional: () => auth,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterProblemInMode }),
}));

vi.mock('@/surfaces/learning/learn/plans/planProblemAccessRequest', () => ({
  requestPlanProblemAccess: (...args: unknown[]) => requestPlanProblemAccess(...args),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => lockVerdictFor,
}));

vi.mock('@/core/pluginMetaSummary', () => ({
  PLUGIN_META_SUMMARY: {
    'two-sum': { t: 'Two Sum', d: 'Easy' },
  },
}));

const assignment: Assignment = {
  contractVersion: 1,
  id: 'asg-1',
  learnerId: 'learner-1',
  title: 'Arrays warm-up',
  itemIds: ['two-sum'],
  assignedAt: '2026-08-01T12:00:00Z',
  status: 'assigned',
  createdBy: 'coach-1',
  createdByName: 'Coach Ada',
  updatedAt: '2026-08-01T12:00:00Z',
};

describe('LearnerAssignmentsSection', () => {
  beforeEach(() => {
    auth.userId = 'user-1';
    auth.isAnonymous = false;
    auth.loading = false;
    auth.identityEpoch = 1;
    getLearnerAssignments.mockReset();
    saveLearnerAssignmentStatus.mockReset();
    enterProblemInMode.mockReset();
    requestPlanProblemAccess.mockReset();
    lockVerdictFor.mockReset();
    lockVerdictFor.mockReturnValue({ locked: false, read: true, practice: true });
  });

  it('renders an empty state when there are no assignments', async () => {
    getLearnerAssignments.mockResolvedValue({ ok: true, status: 200, data: { assignments: [] } });
    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText(/No open assignments/i)).toBeTruthy();
  });

  it('lists assignments and starts the first item', async () => {
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: { assignments: [assignment] },
    });
    saveLearnerAssignmentStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...assignment, status: 'in_progress' },
    });

    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();
    expect(screen.getByText(/from Coach Ada/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Two Sum' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => {
      expect(saveLearnerAssignmentStatus).toHaveBeenCalledWith('asg-1', 'in_progress');
      expect(enterProblemInMode).toHaveBeenCalledWith('two-sum', 'learn');
    });
  });

  it('keeps the active filter visible after the last matching assignment is completed', async () => {
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        assignments: [
          { ...assignment, status: 'in_progress' },
          { ...assignment, id: 'asg-2', title: 'Graph review', status: 'completed' },
        ],
      },
    });
    saveLearnerAssignmentStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...assignment, status: 'completed' },
    });
    render(<LearnerAssignmentsSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'In progress 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(await screen.findByText('No loaded assignments are in progress.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'In progress 0', pressed: true })).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show all assignments' }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Arrays warm-up')));
    expect(getLearnerAssignments).toHaveBeenCalledTimes(1);
    expect(saveLearnerAssignmentStatus).toHaveBeenCalledTimes(1);
  });

  it('filters the loaded set by status without fetching or updating assignments', async () => {
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        assignments: [
          assignment,
          { ...assignment, id: 'asg-2', title: 'Graph review', status: 'completed' },
        ],
      },
    });
    render(<LearnerAssignmentsSection />);
    const filters = within(
      await screen.findByRole('group', { name: 'Filter loaded assignments by status' }),
    );
    const completed = filters.getByRole('button', { name: 'Completed 1' });
    fireEvent.click(completed);
    expect(completed.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('article', { name: 'Arrays warm-up' })).toBeNull();
    expect(screen.getByRole('article', { name: 'Graph review' })).toBeTruthy();
    fireEvent.click(filters.getByRole('button', { name: 'All 2' }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(getLearnerAssignments).toHaveBeenCalledTimes(1);
    expect(saveLearnerAssignmentStatus).not.toHaveBeenCalled();
  });

  it('does not open a problem when marking in progress fails', async () => {
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: { assignments: [assignment] },
    });
    saveLearnerAssignmentStatus.mockResolvedValue({
      ok: false,
      status: 503,
      error: 'Unavailable',
    });

    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/went wrong on our side/i);
    expect(enterProblemInMode).not.toHaveBeenCalled();
  });

  it('asks for access instead of opening a locked assignment item', async () => {
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: { assignments: [assignment] },
    });
    lockVerdictFor.mockReturnValue({ locked: true, reason: 'plan', read: true, practice: false });

    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Two Sum/i }));
    await waitFor(() => {
      expect(requestPlanProblemAccess).toHaveBeenCalledWith('two-sum', 'plan', expect.anything());
    });
    expect(enterProblemInMode).not.toHaveBeenCalled();
    expect(saveLearnerAssignmentStatus).not.toHaveBeenCalled();
  });

  it('asks for access when the verdict carries a reason without locking', async () => {
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: { assignments: [assignment] },
    });
    lockVerdictFor.mockReturnValue({
      locked: false,
      reason: 'sign-in',
      read: true,
      practice: true,
    });

    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Two Sum/i }));
    await waitFor(() => {
      expect(requestPlanProblemAccess).toHaveBeenCalledWith(
        'two-sum',
        'sign-in',
        expect.anything(),
      );
    });
    expect(enterProblemInMode).not.toHaveBeenCalled();
    expect(saveLearnerAssignmentStatus).not.toHaveBeenCalled();
  });

  it('offers Mark complete only once an assignment with problems is started', async () => {
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        assignments: [
          assignment,
          { ...assignment, id: 'asg-2', title: 'Reading only', itemIds: [] },
        ],
      },
    });

    render(<LearnerAssignmentsSection />);
    const fresh = (await screen.findByText('Arrays warm-up')).closest('article')!;
    const reading = screen.getByText('Reading only').closest('article')!;
    expect(within(fresh).queryByRole('button', { name: 'Mark complete' })).toBeNull();
    expect(within(fresh).getByRole('button', { name: 'Start' })).toBeTruthy();
    expect(within(reading).getByRole('button', { name: 'Mark complete' })).toBeTruthy();
  });

  it('loads the next assignment page without dropping the first page', async () => {
    const secondAssignment: Assignment = {
      ...assignment,
      id: 'asg-2',
      title: 'Graphs follow-up',
      assignedAt: '2026-08-02T12:00:00Z',
      updatedAt: '2026-08-02T12:00:00Z',
    };
    getLearnerAssignments
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { assignments: [assignment], nextCursor: 'opaque-page-2' },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { assignments: [secondAssignment] },
      });

    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Load more assignments' }));

    expect(await screen.findByText('Graphs follow-up')).toBeTruthy();
    expect(screen.getByText('Arrays warm-up')).toBeTruthy();
    expect(getLearnerAssignments).toHaveBeenNthCalledWith(1, undefined);
    expect(getLearnerAssignments).toHaveBeenNthCalledWith(2, 'opaque-page-2');
    expect(screen.queryByRole('button', { name: 'Load more assignments' })).toBeNull();
  });

  it('keeps loaded assignments when a later page fails', async () => {
    getLearnerAssignments
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { assignments: [assignment], nextCursor: 'opaque-page-2' },
      })
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'Unavailable' });

    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Load more assignments' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/Assignments are unavailable/i);
    expect(screen.getByText('Arrays warm-up')).toBeTruthy();
  });

  it('marks an assignment complete', async () => {
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: { assignments: [{ ...assignment, status: 'in_progress' }] },
    });
    saveLearnerAssignmentStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...assignment, status: 'completed' },
    });

    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark complete' }));

    await waitFor(() => {
      expect(saveLearnerAssignmentStatus).toHaveBeenCalledWith('asg-1', 'completed');
    });
    expect(await screen.findByText(/Completed/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mark complete' })).toBeNull();
  });

  it('does not offer status changes for a canceled assignment', async () => {
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: { assignments: [{ ...assignment, status: 'cancelled' }] },
    });

    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();
    expect(screen.getByText(/Canceled/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark complete' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Two Sum' }));
    expect(enterProblemInMode).toHaveBeenCalledWith('two-sum', 'learn');
    expect(saveLearnerAssignmentStatus).not.toHaveBeenCalled();
  });

  it('keeps each assignment busy until its own save finishes', async () => {
    const started: Assignment = { ...assignment, status: 'in_progress' };
    const secondAssignment: Assignment = {
      ...started,
      id: 'asg-2',
      title: 'Graphs follow-up',
    };
    getLearnerAssignments.mockResolvedValue({
      ok: true,
      status: 200,
      data: { assignments: [started, secondAssignment], nextCursor: 'page-2' },
    });
    let finishFirst!: (value: unknown) => void;
    saveLearnerAssignmentStatus.mockImplementation((id: string) => {
      if (id === 'asg-1') {
        return new Promise((resolve) => {
          finishFirst = resolve;
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        data: { ...secondAssignment, status: 'completed' },
      });
    });

    render(<LearnerAssignmentsSection />);
    const first = (await screen.findByText('Arrays warm-up')).closest('article')!;
    const second = screen.getByText('Graphs follow-up').closest('article')!;
    fireEvent.click(within(first).getByRole('button', { name: 'Mark complete' }));
    fireEvent.click(within(second).getByRole('button', { name: 'Mark complete' }));

    await waitFor(() => expect(within(second).getByText(/Completed/)).toBeTruthy());
    expect(within(first).getByRole('button', { name: 'Mark complete' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(within(first).getByRole('button', { name: 'Two Sum' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Refresh' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Load more assignments' })).toHaveProperty(
      'disabled',
      true,
    );
    await act(async () => {
      finishFirst({ ok: true, status: 200, data: { ...assignment, status: 'completed' } });
    });
    expect(within(first).getByText(/Completed/)).toBeTruthy();
    expect(saveLearnerAssignmentStatus).toHaveBeenCalledTimes(2);
  });

  it('does not fetch assignments when there is no account', async () => {
    auth.userId = null;
    auth.isAnonymous = true;
    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText(/Sign in free to see assignments/i)).toBeTruthy();
    expect(getLearnerAssignments).not.toHaveBeenCalled();
    expect(screen.queryByText(/No open assignments/i)).toBeNull();
  });

  it('hides the previous account assignments and reloads when the account changes', async () => {
    const otherAssignment: Assignment = {
      ...assignment,
      id: 'asg-other',
      learnerId: 'learner-2',
      title: 'Second account set',
    };
    getLearnerAssignments
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { assignments: [assignment] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { assignments: [otherAssignment] },
      });

    const view = render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();

    auth.userId = 'user-2';
    view.rerender(<LearnerAssignmentsSection />);

    expect(screen.queryByText('Arrays warm-up')).toBeNull();
    expect(await screen.findByText('Second account set')).toBeTruthy();
    expect(getLearnerAssignments).toHaveBeenCalledTimes(2);
  });

  it('reloads assignments when the same account receives a replacement session', async () => {
    const refreshedAssignment: Assignment = {
      ...assignment,
      id: 'asg-refreshed',
      title: 'Replacement session set',
    };
    getLearnerAssignments
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { assignments: [assignment] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { assignments: [refreshedAssignment] },
      });

    const view = render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();

    auth.identityEpoch = 2;
    view.rerender(<LearnerAssignmentsSection />);

    expect(screen.queryByText('Arrays warm-up')).toBeNull();
    expect(await screen.findByText('Replacement session set')).toBeTruthy();
    expect(getLearnerAssignments).toHaveBeenCalledTimes(2);
  });

  it('does not apply a stale load-more after refresh', async () => {
    const secondAssignment: Assignment = {
      ...assignment,
      id: 'asg-2',
      title: 'Graphs follow-up',
      assignedAt: '2026-08-02T12:00:00Z',
      updatedAt: '2026-08-02T12:00:00Z',
    };
    let finishLoadMore: ((value: unknown) => void) | undefined;
    getLearnerAssignments
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { assignments: [assignment], nextCursor: 'opaque-page-2' },
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishLoadMore = resolve;
          }),
      )
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          assignments: [{ ...assignment, title: 'Refreshed set' }],
          nextCursor: 'refreshed-page-2',
        },
      });

    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText('Arrays warm-up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Load more assignments' }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Refreshed set')).toBeTruthy();

    finishLoadMore?.({
      ok: true,
      status: 200,
      data: { assignments: [secondAssignment] },
    });
    await waitFor(() => {
      expect(screen.queryByText('Graphs follow-up')).toBeNull();
    });
    expect(screen.getByRole('button', { name: 'Load more assignments' })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('does not fetch assignments for a guest session', async () => {
    auth.userId = 'guest-1';
    auth.isAnonymous = true;
    render(<LearnerAssignmentsSection />);
    expect(await screen.findByText(/Sign in free to see assignments/i)).toBeTruthy();
    expect(getLearnerAssignments).not.toHaveBeenCalled();
  });
});
