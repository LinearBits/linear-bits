// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanStudyTools } from './PlanStudyTools';

const state = vi.hoisted(() => ({
  auth: {
    userId: 'viewer-a',
    profile: null as { id: string } | null,
    isAnonymous: false,
  },
  billingUnread: false,
  context: {
    activePlan: null as { id: string; title: string; items: { itemId: string }[] } | null,
    repo: { kind: 'cloud', get: vi.fn() },
    loadPlan: vi.fn(),
    stopRun: vi.fn(),
  },
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => state.auth }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () =>
      state.billingUnread ? { me: null, meError: false } : actual.useOptionalEntitlements(),
  };
});
vi.mock('./PlanContext', () => ({ usePlan: () => state.context }));
vi.mock('@/surfaces/career/interview/practice/MockAssessmentStartButton', () => ({
  MockAssessmentStartButton: ({ planId, itemIds }: { planId: string; itemIds: string[] }) => (
    <button data-testid="assessment-controls" data-plan={planId}>
      {itemIds.join(',')}
    </button>
  ),
}));
vi.mock('@/store/workspace', () => ({
  useOptionalWorkspaceNavigation: () => ({ enterScratch: vi.fn() }),
  useWorkspaceNavigation: () => ({ enterScratch: vi.fn() }),
}));
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess: vi.fn() }),
}));
vi.mock('@/surfaces/learning/learn/scratch/ScratchPadCard', () => ({
  ScratchPadCard: () => <h3>My Scratch</h3>,
}));

const plans = ['a', 'b'].map((id) => ({
  id,
  title: `Plan ${id.toUpperCase()}`,
  itemCount: 2,
  completedCount: 0,
  updatedAt: '2026-09-09T12:00:00Z',
}));

function makePlan(id: string) {
  return {
    id,
    title: `Plan ${id.toUpperCase()}`,
    items: [{ itemId: `${id}-one` }, { itemId: `${id}-two` }],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  state.auth.userId = 'viewer-a';
  state.auth.profile = null;
  state.billingUnread = false;
  state.context.activePlan = null;
  state.context.repo.get.mockReset().mockImplementation(async (id: string) => makePlan(id));
});
afterEach(cleanup);

describe('PlanStudyTools', () => {
  it('distinguishes saved plans with the same title and problem count', () => {
    const duplicates = [
      { ...plans[0]!, title: '30-min session · Oct 13', updatedAt: '2026-10-13T12:00:00Z' },
      { ...plans[1]!, title: '30-min session · Oct 13', updatedAt: '2026-10-13T13:00:00Z' },
    ];
    render(<PlanStudyTools plans={duplicates} loading={false} />);

    const options = Array.from(
      (screen.getByRole('combobox', { name: 'Choose a practice set' }) as HTMLSelectElement)
        .options,
    ).map((option) => option.textContent);
    expect(options).toHaveLength(2);
    expect(options[0]).toContain('Updated');
    expect(options[1]).toContain('Updated');
    expect(options[0]).not.toBe(options[1]);
  });

  it('numbers otherwise identical saved-plan choices', () => {
    const duplicates = plans.map((plan) => ({
      ...plan,
      title: '30-min session · Oct 13',
      updatedAt: '2026-10-13T12:00:00Z',
    }));
    render(<PlanStudyTools plans={duplicates} loading={false} />);

    const options = Array.from(
      (screen.getByRole('combobox', { name: 'Choose a practice set' }) as HTMLSelectElement)
        .options,
    ).map((option) => option.textContent);
    expect(options[0]).toMatch(/^1 of 2 · Updated/);
    expect(options[1]).toMatch(/^2 of 2 · Updated/);
  });

  it('presents timed assessment practice as free while billing is loading', () => {
    state.auth.profile = { id: 'viewer-a' };
    state.billingUnread = true;
    render(<PlanStudyTools plans={plans} loading={false} />);
    expect(screen.getByText(/Timed assessments are free; Pro saves your results/)).toBeTruthy();
    expect(screen.queryByText(/Three tokens|Pro never counts/)).toBeNull();
  });

  it('uses the current saved plan for the assessment without changing the active run', async () => {
    state.context.activePlan = makePlan('b');
    render(<PlanStudyTools plans={plans} loading={false} />);
    await waitFor(() =>
      expect(screen.getByTestId('assessment-controls').getAttribute('data-plan')).toBe('b'),
    );
    expect(screen.getByTestId('assessment-controls').textContent).toBe('b-one,b-two');
    expect(
      (screen.getByRole('combobox', { name: 'Choose a practice set' }) as HTMLSelectElement).value,
    ).toBe('b');
    // The builder already holds that plan: no second fetch of it.
    expect(state.context.repo.get).not.toHaveBeenCalled();
    expect(state.context.loadPlan).not.toHaveBeenCalled();
    expect(state.context.stopRun).not.toHaveBeenCalled();
  });

  it('keeps the tools mounted through a same-plan summaries refresh and fetches nothing', async () => {
    const { rerender } = render(<PlanStudyTools plans={plans} loading={false} />);
    await screen.findByTestId('assessment-controls');
    expect(state.context.repo.get).toHaveBeenCalledTimes(1);

    // A completion save re-lists the same plans (fresh array, same revisions).
    rerender(<PlanStudyTools plans={plans.map((plan) => ({ ...plan }))} loading={false} />);

    expect(screen.getByTestId('assessment-controls').getAttribute('data-plan')).toBe('a');
    expect(screen.queryByRole('status')).toBeNull();
    expect(state.context.repo.get).toHaveBeenCalledTimes(1);
  });

  it('switches both tools and ignores a slower response for the previous selection', async () => {
    let resolveFirst!: (plan: ReturnType<typeof makePlan>) => void;
    state.context.repo.get.mockImplementation((id: string) =>
      id === 'a'
        ? new Promise((resolve) => {
            resolveFirst = resolve;
          })
        : Promise.resolve(makePlan(id)),
    );
    render(<PlanStudyTools plans={plans} loading={false} />);
    await waitFor(() => expect(state.context.repo.get).toHaveBeenCalledWith('a'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'b' } });
    await waitFor(() =>
      expect(screen.getByTestId('assessment-controls').getAttribute('data-plan')).toBe('b'),
    );
    await act(async () => resolveFirst(makePlan('a')));
    expect(screen.getByTestId('assessment-controls').getAttribute('data-plan')).toBe('b');
  });

  it('removes old controls immediately while another plan is loading', async () => {
    const { rerender } = render(<PlanStudyTools plans={plans} loading={false} />);
    await screen.findByTestId('assessment-controls');
    rerender(<PlanStudyTools plans={plans} loading />);
    expect(screen.queryByTestId('assessment-controls')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/Loading/);
  });

  it('holds the open plan behind the loading status until the list settles', async () => {
    state.context.activePlan = makePlan('b');
    const { rerender } = render(<PlanStudyTools plans={plans} loading />);
    expect(screen.queryByTestId('assessment-controls')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/Loading/);

    rerender(<PlanStudyTools plans={plans} loading={false} />);
    expect(screen.getByTestId('assessment-controls').getAttribute('data-plan')).toBe('b');
    expect(screen.queryByRole('status')).toBeNull();
    expect(state.context.repo.get).not.toHaveBeenCalled();
  });

  it('discards a previous account response even when the plan ID is unchanged', async () => {
    let resolvePrevious!: (plan: ReturnType<typeof makePlan>) => void;
    state.context.repo.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePrevious = resolve;
        }),
    );
    const { rerender } = render(<PlanStudyTools plans={plans} loading={false} />);
    await waitFor(() => expect(state.context.repo.get).toHaveBeenCalledTimes(1));
    state.auth.userId = 'viewer-b';
    state.context.repo.get.mockResolvedValueOnce(null);
    rerender(<PlanStudyTools plans={plans} loading={false} />);
    await screen.findByRole('alert');
    await act(async () => resolvePrevious(makePlan('a')));
    expect(screen.queryByTestId('assessment-controls')).toBeNull();
  });

  it('allows a failed plan load to be retried', async () => {
    state.context.repo.get.mockRejectedValueOnce(new Error('offline'));
    render(<PlanStudyTools plans={plans} loading={false} />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    await screen.findByTestId('assessment-controls');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(state.context.repo.get).toHaveBeenCalledTimes(2);
  });

  it('keeps practice tools discoverable before a learner has saved a plan', () => {
    render(<PlanStudyTools plans={[]} loading={false} />);
    expect(screen.queryByRole('heading', { name: 'Paper study kit' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Timed assessment' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'My Scratch' })).toBeTruthy();
    expect(screen.getByRole('combobox').hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Build a session or choose a curated set/)).toBeTruthy();
    expect(state.context.repo.get).not.toHaveBeenCalled();
  });
});
