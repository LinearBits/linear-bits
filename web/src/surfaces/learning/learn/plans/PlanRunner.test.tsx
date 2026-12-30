// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { act, cleanup, fireEvent, render as rtlRender, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import { setLiveCatalog, resetLiveCatalogForTests } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { PlanRunner } from './PlanRunner';
import {
  dismissPlanProblemAccess,
  resetPlanProblemAccessForTests,
  usePlanProblemAccessRequest,
} from './planProblemAccessRequest';

function AccessProbe() {
  const request = usePlanProblemAccessRequest();
  return request ? (
    <output data-testid="access-request">{`${request.itemId}:${request.reason}`}</output>
  ) : null;
}

const planState = vi.hoisted(() => ({
  isRunning: true,
  runnerIndex: 1,
  completedCount: 1,
  completed: new Set<string>(),
  runStartedAt: 1_000 as number | null,
  itemIds: ['a', 'bfs-shortest', 'c'],
}));
const planActions = vi.hoisted(() => ({
  stopRun: vi.fn(),
  nextItem: vi.fn(),
  prevItem: vi.fn(),
  goToItem: vi.fn(),
  startRun: vi.fn(),
  toggleComplete: vi.fn(),
}));
const workspaceState = vi.hoisted(() => ({
  activeItemId: '',
  route: 'workspace' as string,
  problemFocused: true,
}));
const openProblem = vi.hoisted(() => vi.fn());
const enterPlans = vi.hoisted(() => vi.fn());
/** Item ids this viewer may read but not practise. */
const practiceBlocked = vi.hoisted(() => new Set<string>());
/** Item ids the server itself has frozen locked, independent of the client verdict. */
const serverLocked = vi.hoisted(() => new Set<string>());
const catalogState = vi.hoisted(() => ({
  current: {
    getItem: (id: string): { id: string; title: string } | undefined =>
      id === 'bfs-shortest' ? { id, title: 'Find Shortest Path with BFS' } : { id, title: id },
  },
}));
const catalogResponse = vi.hoisted(() => ({
  loading: false,
  error: null as string | null,
  refresh: vi.fn(async () => undefined),
}));

vi.mock('./PlanContext', () => {
  const activePlan = {
    id: 'graphs-deep-dive',
    title: 'Graphs Deep Dive',
    notes: '',
    get items() {
      return planState.itemIds.map((itemId) => ({ itemId, locked: serverLocked.has(itemId) }));
    },
  };
  return {
    usePlan: () => ({
      activePlan,
      itemIds: planState.itemIds,
      completed: planState.completed,
      completedCount: planState.completedCount,
      isRunning: planState.isRunning,
      runnerIndex: planState.runnerIndex,
      runStartedAt: planState.runStartedAt,
      ...planActions,
    }),
  };
});

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => ({
    openProblem,
    activeItemId: workspaceState.activeItemId,
    enterPlans,
  }),
  useWorkspaceNavigation: () => ({
    openProblem,
    activeItemId: workspaceState.activeItemId,
    enterPlans,
    route: workspaceState.route,
    problemFocused: workspaceState.problemFocused,
  }),
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog: catalogState.current, ...catalogResponse }),
}));

vi.mock('@/store/study/studioStageCarry', () => ({
  carryCurrentStage: vi.fn(),
}));

vi.mock('@/shell/ToastProvider', () => ({
  useToast: () => ({ push: vi.fn() }),
}));

// Printing follows the free-plan grant (printablePacksAccess), including for a
// signed-out learner, so the finish ritual's booklet control can render.
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: { id: 'learner-a' }, isAnonymous: false, loading: false }),
}));

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  EXTRA_SOLUTIONS: 'extra_solutions',
  PRINTABLE_PACKS: 'printable_packs',
  PREMIUM_CONTENT: 'premium_content',
  usePremiumFeature: () => ({ allowed: true, loading: false, resolved: true, minPlan: 'pro' }),
}));

const billing = vi.hoisted(() => ({
  meError: false,
  includeMe: false,
  me: null as null,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.includeMe ? { meError: billing.meError, me: billing.me } : { meError: billing.meError },
}));

/** Wallet answer for the running step; signed-out by default. */
const wallet = vi.hoisted(() => ({
  signedIn: false,
  ask: 'plan' as 'sign-in' | 'token' | 'plan',
  walletKnown: true,
  walletPending: false,
  cost: 1,
  balance: 940,
}));

vi.mock('@/surfaces/learning/learn/premium/unlockOutcome', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/unlockOutcome')>()),
  useUnlockOffer: (target: unknown) => ({
    outcome: wallet.ask,
    ask: wallet.ask,
    signedIn: wallet.signedIn,
    unlimited: false,
    cost: wallet.cost,
    balance: wallet.balance,
    periodEnd: null,
    target,
    walletKnown: wallet.walletKnown,
    walletPending: wallet.walletPending,
  }),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => {
  const verdictFor = (itemId: string) =>
    practiceBlocked.has(itemId) ? { locked: true, reason: 'plan' as const } : { locked: false };
  return { useCatalogItemVerdict: () => verdictFor };
});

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

describe('PlanRunner', () => {
  beforeEach(() => {
    planState.isRunning = true;
    planState.runnerIndex = 1;
    planState.completedCount = 1;
    planState.completed = new Set();
    planState.runStartedAt = 1_000;
    planState.itemIds = ['a', 'bfs-shortest', 'c'];
    workspaceState.activeItemId = '';
    workspaceState.route = 'workspace';
    workspaceState.problemFocused = true;
    practiceBlocked.clear();
    wallet.signedIn = false;
    wallet.ask = 'plan';
    wallet.walletKnown = true;
    billing.meError = false;
    billing.includeMe = false;
    billing.me = null;
    wallet.walletPending = false;
    wallet.cost = 1;
    wallet.balance = 940;
    serverLocked.clear();
    catalogState.current = {
      getItem: (id: string) =>
        id === 'bfs-shortest' ? { id, title: 'Find Shortest Path with BFS' } : { id, title: id },
    };
    catalogResponse.loading = false;
    catalogResponse.error = null;
    catalogResponse.refresh.mockClear();
    openProblem.mockReset();
    enterPlans.mockReset();
    resetPlanProblemAccessForTests(testRuntime);
    Object.values(planActions).forEach((action) => action.mockReset());
  });

  afterEach(() => {
    cleanup();
  });

  // A saved plan outlives the content it was built from. Until the authoritative
  // API catalog says otherwise nothing is retired, so these install it explicitly.
  describe('with a plan step whose item left the catalog', () => {
    afterEach(() => {
      resetLiveCatalogForTests(testRuntime);
    });

    it('steps over it instead of sitting on a problem that never opens', () => {
      setLiveCatalog(staticCatalog, 'api', testRuntime);
      planState.itemIds = ['a-problem-that-was-retired', 'prep-arrays-two-sum'];
      planState.runnerIndex = 0;

      render(<PlanRunner />);

      expect(planActions.goToItem).toHaveBeenCalledWith(1);
      expect(openProblem).not.toHaveBeenCalled();
    });

    it('wraps to an unfinished problem before a retired final step', () => {
      setLiveCatalog(staticCatalog, 'api', testRuntime);
      planState.itemIds = ['prep-arrays-two-sum', 'a-problem-that-was-retired'];
      planState.runnerIndex = 1;

      render(<PlanRunner />);

      expect(planActions.goToItem).toHaveBeenCalledWith(0);
      expect(planActions.stopRun).not.toHaveBeenCalled();
    });

    it('can revisit a completed problem when the current final step was retired', () => {
      setLiveCatalog(staticCatalog, 'api', testRuntime);
      planState.itemIds = ['prep-arrays-two-sum', 'a-problem-that-was-retired'];
      planState.runnerIndex = 1;
      planState.completed = new Set(['prep-arrays-two-sum']);

      render(<PlanRunner />);

      expect(planActions.goToItem).toHaveBeenCalledWith(0);
      expect(planActions.stopRun).not.toHaveBeenCalled();
    });

    it('stops the run when no step behind it can open either', () => {
      setLiveCatalog(staticCatalog, 'api', testRuntime);
      planState.itemIds = ['a-problem-that-was-retired', 'another-retired-problem'];
      planState.runnerIndex = 0;

      render(<PlanRunner />);

      expect(planActions.goToItem).not.toHaveBeenCalled();
      expect(planActions.stopRun).toHaveBeenCalled();
    });

    it('keeps every step while no catalog has loaded', () => {
      planState.itemIds = ['a', 'bfs-shortest'];
      planState.runnerIndex = 0;

      render(<PlanRunner />);

      expect(planActions.stopRun).not.toHaveBeenCalled();
      expect(openProblem).toHaveBeenCalledWith('a');
    });

    it('waits for a missing item to load before opening or completing it', () => {
      planState.itemIds = ['a', 'bfs-shortest'];
      planState.runnerIndex = 0;
      catalogState.current = {
        getItem: (id: string) =>
          id === 'bfs-shortest' ? { id, title: 'Find Shortest Path with BFS' } : undefined,
      };
      catalogResponse.loading = true;

      const view = render(<PlanRunner />);
      expect(screen.getByRole('status').textContent).toContain('Checking problem');
      expect(screen.queryByRole('button', { name: 'Mark as done (d)' })).toBeNull();
      expect(openProblem).not.toHaveBeenCalled();
      expect(planActions.stopRun).not.toHaveBeenCalled();

      catalogState.current = { getItem: (id: string) => ({ id, title: id }) };
      catalogResponse.loading = false;
      view.rerender(<PlanRunner />);
      expect(openProblem).toHaveBeenCalledWith('a');
    });

    it('offers catalog retry when a saved item cannot be loaded', () => {
      planState.itemIds = ['a'];
      planState.runnerIndex = 0;
      catalogState.current = { getItem: () => undefined };
      catalogResponse.error = 'Catalog unavailable';

      render(<PlanRunner />);
      expect(screen.getByRole('status').textContent).toContain('Problem unavailable right now');
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(catalogResponse.refresh).toHaveBeenCalledOnce();
      expect(openProblem).not.toHaveBeenCalled();
    });

    it('recomputes reachable progress when the authoritative catalog arrives', () => {
      const retiredId = 'imp-85-valid-palindrome-iii';
      expect(staticCatalog.getItem(retiredId)).toBeUndefined();
      planState.itemIds = ['prep-arrays-two-sum', retiredId];
      planState.runnerIndex = 0;
      planState.completed = new Set(['prep-arrays-two-sum']);

      const view = render(<PlanRunner />);
      expect(screen.getByText('50%')).toBeTruthy();

      act(() => {
        setLiveCatalog(staticCatalog, 'api', testRuntime);
        catalogState.current = { getItem: (id: string) => staticCatalog.getItem(id) };
        view.rerender(<PlanRunner />);
      });

      expect(screen.getByText('100%')).toBeTruthy();
    });
  });

  it('centers the plan problem pager (stage spine lives in book masthead / float)', () => {
    render(<PlanRunner />);

    expect(screen.getByLabelText('Active Practice run')).toBeTruthy();
    expect(screen.queryByLabelText('Learning steps')).toBeNull();
    expect(screen.getByText('Find Shortest Path with BFS')).toBeTruthy();
    expect(screen.getByText('Graphs Deep Dive')).toBeTruthy();
  });

  it('announces the current step and reachable progress through a polite live region', () => {
    planState.completed = new Set(['a']);
    render(<PlanRunner />);

    const live = screen.getByText('Find Shortest Path with BFS').closest('[aria-live="polite"]');
    expect(live).not.toBeNull();
    expect(live?.getAttribute('aria-atomic')).toBe('true');
    expect(live?.textContent).toContain('2/3');
    expect(live?.textContent).toContain('1 of 3 done');
  });

  it('opens the ordered queue on demand and jumps without marking skipped problems done', () => {
    render(<PlanRunner />);
    const trigger = screen.getByRole('button', { name: 'Show problem queue for Graphs Deep Dive' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Graphs Deep Dive' })).toBeTruthy();
    const current = screen.getByRole('menuitem', {
      name: /2. Find Shortest Path with BFS, open now/,
    });
    expect(document.activeElement).toBe(current);
    fireEvent.keyDown(window, { key: 'd' });
    expect(planActions.toggleComplete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('menuitem', { name: '3. c' }));
    expect(planActions.goToItem).toHaveBeenCalledWith(2);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('jumps to the first and last problem from controls and keyboard', () => {
    render(<PlanRunner />);

    fireEvent.click(screen.getByRole('button', { name: 'First problem (Home)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Last problem (End)' }));
    fireEvent.keyDown(window, { key: 'Home' });
    fireEvent.keyDown(window, { key: 'End' });

    expect(planActions.goToItem.mock.calls).toEqual([[0], [2], [0], [2]]);
  });

  it('disables backward controls on the first problem', () => {
    planState.runnerIndex = 0;
    render(<PlanRunner />);

    expect(
      (screen.getByRole('button', { name: 'First problem (Home)' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Previous problem (p)' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Next problem (n)' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('disables forward controls on the last problem', () => {
    planState.runnerIndex = 2;
    render(<PlanRunner />);

    expect(
      (screen.getByRole('button', { name: 'Next problem (n)' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Last problem (End)' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Previous problem (p)' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('pauses the run instead of stealing an item opened from the map', () => {
    workspaceState.activeItemId = 'go-tiny-program-shape-output';
    render(<PlanRunner />);

    expect(openProblem).not.toHaveBeenCalled();
    expect(planActions.stopRun).toHaveBeenCalled();
  });

  it('opens the plan item when nothing else claimed the workspace', () => {
    render(<PlanRunner />);

    expect(openProblem).toHaveBeenCalledWith('bfs-shortest');
    expect(planActions.stopRun).not.toHaveBeenCalled();
  });

  it('stops the run instead of reopening the plan item on My Learning', () => {
    workspaceState.route = 'learn';
    workspaceState.problemFocused = false;
    render(<PlanRunner />);

    expect(openProblem).not.toHaveBeenCalled();
    expect(planActions.stopRun).toHaveBeenCalled();
  });

  it('keeps a new run pending while Practice opens Studio', () => {
    workspaceState.route = 'plans';
    workspaceState.problemFocused = false;
    const { rerender } = render(<PlanRunner />);

    expect(openProblem).not.toHaveBeenCalled();
    expect(planActions.stopRun).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Active Practice run')).toBeNull();
    fireEvent.keyDown(window, { key: 'n' });
    expect(planActions.nextItem).not.toHaveBeenCalled();

    workspaceState.route = 'workspace';
    workspaceState.problemFocused = true;
    rerender(<PlanRunner />);

    expect(openProblem).toHaveBeenCalledWith('bfs-shortest');
    expect(screen.getByLabelText('Active Practice run')).toBeTruthy();
  });

  it('waits for Practice to open the first problem before running', () => {
    workspaceState.route = 'plans';
    workspaceState.problemFocused = false;
    const view = render(<PlanRunner />);

    expect(planActions.stopRun).not.toHaveBeenCalled();
    expect(openProblem).not.toHaveBeenCalled();

    workspaceState.route = 'workspace';
    workspaceState.problemFocused = true;
    workspaceState.activeItemId = 'bfs-shortest';
    view.rerender(<PlanRunner />);

    expect(planActions.stopRun).not.toHaveBeenCalled();
    expect(openProblem).not.toHaveBeenCalled();

    workspaceState.route = 'plans';
    workspaceState.problemFocused = false;
    view.rerender(<PlanRunner />);
    expect(planActions.stopRun).toHaveBeenCalled();
  });

  it('keeps a resumed run on a step the plan stores under a legacy alias', () => {
    // Curated templates still list plugin ids ("prep-sorting-3sum"); the
    // workspace lands on the catalog id they alias.
    planState.itemIds = ['two-sum-sorted', 'prep-sorting-3sum'];
    planState.runnerIndex = 1;
    catalogState.current = {
      getItem: (id: string) =>
        id === 'prep-sorting-3sum' ? { id: 'three-sum-core', title: '3Sum' } : { id, title: id },
    };
    workspaceState.route = 'plans';
    workspaceState.problemFocused = false;
    const view = render(<PlanRunner />);

    workspaceState.route = 'workspace';
    workspaceState.problemFocused = true;
    workspaceState.activeItemId = 'three-sum-core';
    view.rerender(<PlanRunner />);

    expect(planActions.stopRun).not.toHaveBeenCalled();
    expect(openProblem).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Active Practice run')).toBeTruthy();
  });

  it('keeps navigating on plan moves once the run owns the workspace', () => {
    const { rerender } = render(<PlanRunner />);
    openProblem.mockClear();

    // The workspace lags a tick behind the plan move; that must not read as a conflict.
    workspaceState.activeItemId = 'bfs-shortest';
    planState.runnerIndex = 2;
    rerender(<PlanRunner />);

    expect(openProblem).toHaveBeenCalledWith('c');
    expect(planActions.stopRun).not.toHaveBeenCalled();
  });

  it('marks done and advances to the next incomplete problem', () => {
    planState.completed = new Set();
    planState.completedCount = 0;
    planState.runnerIndex = 0;
    render(<PlanRunner />);

    fireEvent.click(screen.getByRole('button', { name: 'Mark as done (d)' }));

    expect(planActions.toggleComplete).toHaveBeenCalledWith('a');
    expect(planActions.goToItem).toHaveBeenCalledWith(1);
    expect(screen.queryByRole('dialog', { name: 'Plan complete' })).toBeNull();
  });

  it('opens the finish ritual when mark done completes the plan', () => {
    planState.completed = new Set(['a', 'c']);
    planState.completedCount = 2;
    planState.runnerIndex = 1;
    render(<PlanRunner />);

    fireEvent.click(screen.getByRole('button', { name: 'Mark as done (d)' }));

    expect(planActions.toggleComplete).toHaveBeenCalledWith('bfs-shortest');
    expect(planActions.goToItem).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Plan complete' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restart run' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Print practice booklet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Build next session' })).toBeTruthy();
  });

  it('shows a locked badge instead of mark-done on a problem it cannot open', () => {
    practiceBlocked.add('bfs-shortest');
    render(
      <>
        <PlanRunner />
        <AccessProbe />
      </>,
    );

    expect(screen.getByTestId('plan-runner-locked')).toBeTruthy();
    expect(screen.getByTestId('access-request').textContent).toBe('bfs-shortest:plan');
    expect(openProblem).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Mark as done (d)' })).toBeNull();
    // The shortcut must not tick it either — completion is a practice claim.
    fireEvent.keyDown(window, { key: 'd' });
    expect(planActions.toggleComplete).not.toHaveBeenCalled();
  });

  it('does not price a locked step while the plan has not loaded', () => {
    practiceBlocked.add('bfs-shortest');
    wallet.signedIn = true;
    wallet.ask = 'token';
    billing.includeMe = true;
    billing.me = null;
    render(<PlanRunner />);

    const badge = screen.getByTestId('plan-runner-locked');
    expect(badge.textContent).toMatch(/checking your plan/);
    expect(badge.textContent).not.toMatch(/1 token/);
    expect(badge.textContent).not.toMatch(/allowance is spent/);
  });

  it('names Pro, never a token balance, once nothing can be spent', () => {
    practiceBlocked.add('bfs-shortest');
    wallet.signedIn = true;
    wallet.ask = 'plan';
    wallet.cost = 4;
    wallet.balance = 1;
    render(<PlanRunner />);

    const badge = screen.getByTestId('plan-runner-locked');
    expect(badge.textContent).toMatch(/this problem needs Pro and cannot be marked done/);
    expect(badge.textContent).not.toMatch(/token|allowance is spent|left cannot cover/);
  });

  it('prices the locked step instead of demanding a higher plan', () => {
    // The badge's own click routes to the access host, which offers the spend
    // to anyone whose allowance covers the problem — the label must match.
    practiceBlocked.add('bfs-shortest');
    wallet.signedIn = true;
    wallet.ask = 'token';
    render(<PlanRunner />);

    const badge = screen.getByTestId('plan-runner-locked');
    expect(badge.textContent).toMatch(/1 token opens this problem/);
    expect(badge.textContent).not.toMatch(/higher plan/);
  });

  it('never prices a Pro-library step, matching the access host', () => {
    practiceBlocked.add('bfs-shortest');
    wallet.signedIn = true;
    wallet.ask = 'token';
    catalogState.current = {
      getItem: (id: string) =>
        ({ id, title: id, kind: 'problem', accessTier: 'pro' }) as { id: string; title: string },
    };
    render(<PlanRunner />);

    const badge = screen.getByTestId('plan-runner-locked');
    expect(badge.textContent).toMatch(/this problem needs Pro/);
    expect(badge.textContent).not.toMatch(/token|Pro library/);
  });

  it('does not call the allowance spent while the wallet is still loading', () => {
    practiceBlocked.add('bfs-shortest');
    wallet.signedIn = true;
    wallet.ask = 'plan';
    wallet.walletKnown = false;
    wallet.walletPending = true;
    render(<PlanRunner />);

    const badge = screen.getByTestId('plan-runner-locked');
    expect(badge.textContent).toMatch(/checking your tokens/);
    expect(badge.textContent).not.toMatch(/allowance is spent/);
  });

  it('names a failed plan read instead of a failed token read', () => {
    practiceBlocked.add('bfs-shortest');
    wallet.signedIn = true;
    wallet.ask = 'plan';
    wallet.walletKnown = true;
    wallet.walletPending = false;
    billing.meError = true;
    render(<PlanRunner />);

    const badge = screen.getByTestId('plan-runner-locked');
    expect(badge.textContent).toMatch(/could not confirm your plan/);
    expect(badge.textContent).not.toMatch(/token balance/);
    expect(badge.textContent).not.toMatch(/allowance is spent/);
  });

  it('names a failed token read when the plan has already answered', () => {
    practiceBlocked.add('bfs-shortest');
    wallet.signedIn = true;
    wallet.ask = 'plan';
    wallet.walletKnown = false;
    wallet.walletPending = false;
    render(<PlanRunner />);

    const badge = screen.getByTestId('plan-runner-locked');
    expect(badge.textContent).toMatch(/token balance could not be read/);
    expect(badge.textContent).not.toMatch(/allowance is spent/);
  });

  it('counts progress over the steps the server has not locked', () => {
    serverLocked.add('c');
    planState.completed = new Set(['a']);
    render(<PlanRunner />);
    const live = screen.getByText('Find Shortest Path with BFS').closest('[aria-live="polite"]');
    expect(live?.textContent).toContain('1 of 2 done');
    expect(screen.getByText('50%')).toBeTruthy();
  });

  it('opens and completes a running problem despite a historical plan lock', () => {
    serverLocked.add('bfs-shortest');
    render(
      <>
        <PlanRunner />
        <AccessProbe />
      </>,
    );

    expect(screen.queryByTestId('plan-runner-locked')).toBeNull();
    expect(screen.queryByTestId('access-request')).toBeNull();
    expect(openProblem).toHaveBeenCalledWith('bfs-shortest');
    fireEvent.click(screen.getByRole('button', { name: 'Mark as done (d)' }));
    expect(planActions.toggleComplete).toHaveBeenCalledWith('bfs-shortest');
  });

  it('opens the same running step after access is granted in the dialog', () => {
    practiceBlocked.add('bfs-shortest');
    const view = render(
      <>
        <PlanRunner />
        <AccessProbe />
      </>,
    );

    expect(openProblem).not.toHaveBeenCalled();
    practiceBlocked.delete('bfs-shortest');
    view.rerender(
      <>
        <PlanRunner />
        <AccessProbe />
      </>,
    );

    expect(openProblem).toHaveBeenCalledWith('bfs-shortest');
  });

  it('can advance past a locked problem', () => {
    practiceBlocked.add('bfs-shortest');
    render(<PlanRunner />);

    fireEvent.click(screen.getByRole('button', { name: 'Next problem (n)' }));
    expect(planActions.nextItem).toHaveBeenCalled();

    fireEvent.keyDown(window, { key: 'n' });
    expect(planActions.nextItem).toHaveBeenCalledTimes(1);

    act(() => dismissPlanProblemAccess(testRuntime));
    fireEvent.keyDown(window, { key: 'n' });
    expect(planActions.nextItem).toHaveBeenCalledTimes(2);
  });

  it('reopens the unlock dialog from the locked chip after dismiss', () => {
    practiceBlocked.add('bfs-shortest');
    render(
      <>
        <PlanRunner />
        <AccessProbe />
      </>,
    );
    act(() => dismissPlanProblemAccess(testRuntime));
    expect(screen.queryByTestId('access-request')).toBeNull();

    fireEvent.click(screen.getByTestId('plan-runner-locked'));
    expect(screen.getByTestId('access-request').textContent).toBe('bfs-shortest:plan');
  });

  it('ignores run hotkeys while a menu is open', () => {
    render(
      <>
        <PlanRunner />
        <button tabIndex={0} type="button" role="menuitem">
          Shuffle
        </button>
      </>,
    );
    fireEvent.keyDown(screen.getByRole('menuitem'), { key: 'n' });
    expect(planActions.nextItem).not.toHaveBeenCalled();
  });

  it('keeps run hotkeys while a non-modal banner is on screen', () => {
    render(
      <>
        <PlanRunner />
        <div role="dialog" aria-modal="false" aria-label="Cookie preferences">
          <button tabIndex={0} type="button">
            Reject
          </button>
        </div>
      </>,
    );
    fireEvent.keyDown(window, { key: 'n' });
    expect(planActions.nextItem).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Cookie preferences' }), { key: 'n' });
    expect(planActions.nextItem).toHaveBeenCalledTimes(1);
  });

  it('keeps stepping through the set while n is held', () => {
    render(<PlanRunner />);
    fireEvent.keyDown(window, { key: 'n' });
    fireEvent.keyDown(window, { key: 'n', repeat: true });
    expect(planActions.nextItem).toHaveBeenCalledTimes(2);
  });

  it('marks one step done for a held d, not one per key repeat', () => {
    render(<PlanRunner />);
    fireEvent.keyDown(window, { key: 'd' });
    fireEvent.keyDown(window, { key: 'd', repeat: true });
    fireEvent.keyDown(window, { key: 'd', repeat: true });
    expect(planActions.toggleComplete).toHaveBeenCalledTimes(1);
  });

  it('restarts from the top from the finish ritual', () => {
    planState.completed = new Set(['a', 'c']);
    planState.completedCount = 2;
    planState.runnerIndex = 1;
    render(<PlanRunner />);

    fireEvent.click(screen.getByRole('button', { name: 'Mark as done (d)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restart run' }));

    expect(planActions.startRun).toHaveBeenCalledWith(0);
    expect(screen.queryByRole('dialog', { name: 'Plan complete' })).toBeNull();
  });
});
