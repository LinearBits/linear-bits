// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAuthDialogOpen, resetAuthDialogForTests } from '@/platform/session/authDialogStore';
import { PlanRunComplete } from './PlanRunComplete';

const premiumState = vi.hoisted(() => ({
  printable: { allowed: true, loading: false, resolved: true, minPlan: 'pro' },
}));

const authState = vi.hoisted(() => ({
  current: {
    profile: { id: 'learner-a' } as { id: string } | null,
    isAnonymous: false,
    loading: false,
  },
}));

const operationMocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  print: vi.fn(),
  cancelPrint: vi.fn(),
}));

const planState = vi.hoisted(() => ({
  activePlan: { id: 'plan-1', title: 'Blind 75', notes: '' },
  itemIds: ['p1'] as string[],
  completedCount: 1,
  /** Ids the viewer cannot open, by lock reason. */
  locked: {} as Record<string, 'sign-in' | 'plan'>,
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: {
      getItem: (id: string) => ({ id, title: id, kind: 'problem', tags: [], difficulty: 'Easy' }),
    },
  }),
}));

vi.mock('@/shell/ToastProvider', () => ({
  useToast: () => ({ push: vi.fn() }),
}));

vi.mock('@/platform/api/learningApi', async (importOriginal) => ({
  premiumOperationRefusalMessage: (
    await importOriginal<typeof import('@/platform/api/learningApi')>()
  ).premiumOperationRefusalMessage,
  authorizePremiumLearningOperation: operationMocks.authorize,
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => authState.current }));

vi.mock('./usePlanPrint', () => ({
  usePlanPrint: () => ({
    printing: null,
    reserve: () => ({ print: operationMocks.print, cancel: operationMocks.cancelPrint }),
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterPlans: vi.fn() }),
}));

vi.mock('./PlanContext', () => ({
  usePlan: () => ({
    activePlan: planState.activePlan,
    itemIds: planState.itemIds,
    completedCount: planState.completedCount,
  }),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => (itemId: string) => {
    const reason = planState.locked[itemId];
    return reason
      ? { locked: true, read: false, practice: false, reason }
      : { locked: false, read: true, practice: true };
  },
}));

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PRINTABLE_PACKS: 'printable_packs',
  usePremiumFeature: () => premiumState.printable,
}));

vi.mock('@/surfaces/learning/learn/premium/PremiumFeatureUpsell', () => ({
  PremiumFeatureUpsell: ({ title, intent }: { title: string; intent?: unknown }) => (
    <div role="note" data-intent={JSON.stringify(intent ?? null)}>
      {title}
    </div>
  ),
}));

vi.mock('@/surfaces/career/interview/practice/MockAssessmentStartButton', () => ({
  MockAssessmentStartButton: () => (
    <button tabIndex={0} type="button">
      Start timed assessment
    </button>
  ),
}));

vi.mock('@linearbits/code-puzzle/assemble/gameUi', () => ({
  ConfettiBurst: () => null,
}));

beforeEach(() => {
  resetAuthDialogForTests();
  vi.clearAllMocks();
  operationMocks.authorize.mockResolvedValue({
    ok: true,
    status: 200,
    data: { authorized: true, operation: 'printable-packs' },
  });
  premiumState.printable = { allowed: true, loading: false, resolved: true, minPlan: 'pro' };
  planState.activePlan = { id: 'plan-1', title: 'Blind 75', notes: '' };
  planState.itemIds = ['p1'];
  planState.completedCount = 1;
  planState.locked = {};
  authState.current = { profile: { id: 'learner-a' }, isAnonymous: false, loading: false };
});

afterEach(() => {
  cleanup();
});

describe('PlanRunComplete printable packs gate', () => {
  it('shows the print booklet control when printable packs are allowed', () => {
    render(<PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Print practice booklet' })).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('requires server authorization before printing the completed run booklet', async () => {
    render(<PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Print practice booklet' }));

    await waitFor(() =>
      expect(operationMocks.authorize).toHaveBeenCalledWith('printable-packs', expect.any(String)),
    );
    expect(operationMocks.print).toHaveBeenCalledWith(
      'problems',
      expect.objectContaining({ title: 'Blind 75' }),
    );
  });

  it('authorizes and prints once when the booklet button is double-clicked', async () => {
    let release: (value: unknown) => void = () => undefined;
    operationMocks.authorize.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    render(<PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />);

    const button = screen.getByRole('button', { name: 'Print practice booklet' });
    fireEvent.click(button);
    fireEvent.click(button);
    release({ ok: true, status: 200, data: { authorized: true, operation: 'printable-packs' } });

    await waitFor(() => expect(operationMocks.print).toHaveBeenCalledTimes(1));
    expect(operationMocks.authorize).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending booklet print after the completion dialog closes', async () => {
    let authorize!: (result: Awaited<ReturnType<typeof operationMocks.authorize>>) => void;
    operationMocks.authorize.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          authorize = resolve;
        }),
    );
    const { rerender } = render(
      <PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Print practice booklet' }));
    rerender(
      <PlanRunComplete open={false} elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />,
    );

    await act(async () =>
      authorize({
        ok: true,
        status: 200,
        data: { authorized: true, operation: 'printable-packs' },
      }),
    );

    expect(operationMocks.print).not.toHaveBeenCalled();
    expect(operationMocks.cancelPrint).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending booklet print when the completed plan changes', async () => {
    let authorize!: (result: Awaited<ReturnType<typeof operationMocks.authorize>>) => void;
    operationMocks.authorize.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          authorize = resolve;
        }),
    );
    const { rerender } = render(
      <PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Print practice booklet' }));
    planState.activePlan = { id: 'plan-2', title: 'New plan', notes: '' };
    planState.itemIds = ['p2'];
    rerender(<PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />);

    await act(async () =>
      authorize({
        ok: true,
        status: 200,
        data: { authorized: true, operation: 'printable-packs' },
      }),
    );

    expect(operationMocks.print).not.toHaveBeenCalled();
    expect(operationMocks.cancelPrint).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending booklet print after the signed-in account changes', async () => {
    let authorize!: (result: Awaited<ReturnType<typeof operationMocks.authorize>>) => void;
    operationMocks.authorize.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          authorize = resolve;
        }),
    );
    const { rerender } = render(
      <PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Print practice booklet' }));
    authState.current = { profile: { id: 'learner-b' }, isAnonymous: false, loading: false };
    rerender(<PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />);

    await act(async () =>
      authorize({
        ok: true,
        status: 200,
        data: { authorized: true, operation: 'printable-packs' },
      }),
    );

    expect(operationMocks.print).not.toHaveBeenCalled();
    expect(operationMocks.cancelPrint).toHaveBeenCalledTimes(1);
  });

  it('lets a signed-out visitor print the booklet while the Free plan includes it', () => {
    authState.current = { profile: null, isAnonymous: true, loading: false };
    render(<PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Print practice booklet' })).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('asks a signed-out visitor through the upsell once the booklet leaves Free', () => {
    authState.current = { profile: null, isAnonymous: true, loading: false };
    premiumState.printable = { allowed: false, loading: false, resolved: true, minPlan: 'pro' };
    render(<PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Print practice booklet' })).toBeNull();
    expect(screen.getByRole('note')).toBeTruthy();
  });

  it('keeps the plan pitch for a signed-in account whose plan lacks printable packs', () => {
    premiumState.printable = { allowed: false, loading: false, resolved: true, minPlan: 'pro' };
    render(<PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />);

    const upsell = screen.getByRole('note');
    expect(upsell.textContent).not.toMatch(/Pro feature/);
    expect(upsell.getAttribute('data-intent')).toBe(
      JSON.stringify({ kind: 'printable-pack', planId: 'plan-1', pack: 'problems' }),
    );
    expect(screen.queryByRole('button', { name: 'Print practice booklet' })).toBeNull();
  });

  it('holds a loading placeholder while printable packs entitlement settles', () => {
    premiumState.printable = { allowed: false, loading: true, resolved: false, minPlan: 'pro' };
    render(<PlanRunComplete open elapsedMs={12_000} onExit={vi.fn()} onRestart={vi.fn()} />);

    expect(screen.getByTestId('printable-packs-gate-loading')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Print practice booklet' })).toBeNull();
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('PlanRunComplete with steps the viewer cannot open', () => {
  it('celebrates the whole plan only when nothing is locked', () => {
    render(<PlanRunComplete open elapsedMs={4000} onExit={vi.fn()} onRestart={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Plan complete' })).toBeTruthy();
    expect(screen.getByText('You finished every problem in Blind 75.')).toBeTruthy();
    expect(screen.queryByTestId('plan-complete-locked')).toBeNull();
    expect(screen.queryByTestId('plan-complete-signin')).toBeNull();
  });

  it('counts the locked steps and offers the free account that opens them', async () => {
    planState.itemIds = ['p1', 'p2', 'p3'];
    planState.locked = { p2: 'sign-in', p3: 'sign-in' };
    render(<PlanRunComplete open elapsedMs={4000} onExit={vi.fn()} onRestart={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Run complete' })).toBeTruthy();
    expect(screen.getByText('You finished every problem you can open in Blind 75.')).toBeTruthy();
    expect(screen.getByTestId('plan-complete-locked').textContent).toMatch(/Still locked2/);

    const signIn = screen.getByTestId('plan-complete-signin');
    expect(signIn.textContent).toMatch(/Sign in free to unlock 2 more/);
    expect(isAuthDialogOpen()).toBe(false);

    signIn.click();
    await waitFor(() => expect(isAuthDialogOpen()).toBe(true));
  });

  it('does not sell a free account when the locks need an upgrade', () => {
    planState.itemIds = ['p1', 'p2'];
    planState.locked = { p2: 'plan' };
    render(<PlanRunComplete open elapsedMs={4000} onExit={vi.fn()} onRestart={vi.fn()} />);

    expect(screen.queryByTestId('plan-complete-signin')).toBeNull();
    expect(screen.getByText('1 problem in this session still locked.')).toBeTruthy();
  });
});
