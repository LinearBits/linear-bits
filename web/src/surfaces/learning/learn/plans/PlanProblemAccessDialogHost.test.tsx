/** @vitest-environment happy-dom */
import type { ReactElement, ReactNode } from 'react';
import { cleanup, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let runtime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
    ),
  });
}
import { buildCatalog } from '@/content/catalog';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { PremiumUpgradeContext } from '@/store/billing/premiumUpgradeContext';
import { PlanProblemAccessDialogHost } from './PlanProblemAccessDialogHost';
import {
  requestPlanProblemAccess,
  resetPlanProblemAccessForTests,
} from './planProblemAccessRequest';

const billing = vi.hoisted(() => ({
  meError: false,
  me: { plan_id: 'free' } as { plan_id: string } | null,
  effectivePlanId: 'free',
  refresh: vi.fn(async () => undefined),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => billing,
}));

const access = vi.hoisted(() => ({
  verdict: { locked: false, reason: undefined as 'plan' | 'sign-in' | undefined },
  openProblem: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => () => access.verdict,
}));

/** The wallet answer for the clicked problem, driven per test. */
const wallet = vi.hoisted(() => ({
  signedIn: false,
  ask: 'plan' as 'sign-in' | 'token' | 'plan',
  pending: false,
  known: true,
  cost: 1,
  balance: 940,
}));

vi.mock('@/surfaces/learning/learn/tokens/useProblemTokenAccess', () => ({
  useProblemTokenAccess: () => ({
    unlockedFor: () => false,
    targetIdFor: (itemId: string) => itemId,
  }),
}));

vi.mock('@/surfaces/learning/learn/premium/unlockOutcome', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/unlockOutcome')>()),
  useUnlockOffer: (target: unknown) => ({
    outcome: !target && wallet.ask === 'token' ? 'plan' : wallet.ask,
    ask: !target && wallet.ask === 'token' ? 'plan' : wallet.ask,
    signedIn: wallet.signedIn,
    unlimited: false,
    cost: wallet.cost,
    balance: wallet.balance,
    periodEnd: null,
    target,
    walletPending: wallet.pending,
    walletKnown: wallet.known,
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem: access.openProblem }),
}));

vi.mock('./PlanProblemAccessDialog', () => ({
  PlanProblemAccessDialog: ({ reason }: { reason: string }) => (
    <div data-testid="access-dialog">{reason}</div>
  ),
}));

describe('PlanProblemAccessDialogHost', () => {
  beforeEach(() => {
    resetPlanProblemAccessForTests(runtime);
    access.verdict = { locked: false, reason: undefined };
    wallet.signedIn = false;
    wallet.ask = 'plan';
    wallet.pending = false;
    wallet.known = true;
    wallet.cost = 1;
    wallet.balance = 940;
    billing.meError = false;
    billing.me = { plan_id: 'free' };
    billing.effectivePlanId = 'free';
    access.openProblem.mockReset();
    setLiveCatalog(staticCatalog, 'static', runtime);
  });

  afterEach(() => {
    cleanup();
    runtime.dispose();
    runtime = createTestRuntime();
    resetPlanProblemAccessForTests(runtime);
  });

  it('asks a guest to sign in even when the catalog labelled the wall as a plan', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = false;
    wallet.ask = 'plan';
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByTestId('access-dialog').textContent).toBe('sign-in'));
    expect(open).not.toHaveBeenCalled();
  });

  it('hands a plan lock to the app-wide premium dialog once', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    const open = vi.fn();
    const item = staticCatalog.getItem(staticCatalog.firstItemId)!;
    requestPlanProblemAccess(item.id, 'plan', runtime);

    const rendered = render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'locked-problem',
        planId: 'pro',
        featureLabel: item.title,
        intent: { kind: 'open-problem', itemId: item.id },
      }),
    );

    rendered.rerender(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );
    expect(open).toHaveBeenCalledOnce();
  });

  it('names a step the catalog cannot resolve by a readable title, not its raw id', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    const open = vi.fn();
    requestPlanProblemAccess('prep-arrays-two-sum-retired', 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Unlock Two sum retired',
        featureLabel: 'Two sum retired',
        intent: { kind: 'open-problem', itemId: 'prep-arrays-two-sum-retired' },
      }),
    );
  });

  it('opens a currently accessible problem instead of a stale Pro upgrade request', async () => {
    const open = vi.fn();
    const item = staticCatalog.getItem(staticCatalog.firstItemId)!;
    requestPlanProblemAccess(item.id, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(access.openProblem).toHaveBeenCalledWith(item.id));
    expect(open).not.toHaveBeenCalled();
    expect(screen.queryByTestId('access-dialog')).toBeNull();
  });

  it('offers the spend to a signed-in learner whose balance covers the problem', async () => {
    // The clicking surface only ever guesses 'plan'; the wallet is what knows
    // whether this learner can simply open the problem out of their allowance.
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'token';
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByTestId('access-dialog').textContent).toBe('token'));
    expect(open).not.toHaveBeenCalled();
  });

  it('never offers a token spend on a Pro-library problem', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'token';
    const open = vi.fn();
    const proItem = staticCatalog.items.find((item) => item.kind === 'problem')!;
    setLiveCatalog(
      buildCatalog([
        {
          id: 'gated-course',
          title: 'Gated course',
          topics: [
            {
              id: 'gated-topic',
              title: 'Gated topic',
              items: [
                {
                  id: proItem.id,
                  title: proItem.title,
                  kind: 'problem',
                  accessTier: 'pro',
                  locked: true,
                },
              ],
            },
          ],
        },
      ]),
      'api',
      runtime,
    );
    requestPlanProblemAccess(proItem.id, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(screen.queryByTestId('access-dialog')).toBeNull();
  });

  it('waits for the wallet before opening checkout', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    wallet.pending = true;
    wallet.known = false;
    const open = vi.fn();
    const item = staticCatalog.getItem(staticCatalog.firstItemId)!;
    requestPlanProblemAccess(item.id, 'plan', runtime);

    const rendered = render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(screen.queryByTestId('access-dialog')).toBeNull());
    expect(open).not.toHaveBeenCalled();

    wallet.pending = false;
    wallet.known = true;
    wallet.ask = 'token';
    rendered.rerender(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByTestId('access-dialog').textContent).toBe('token'));
    expect(open).not.toHaveBeenCalled();
  });

  it('explains a failed token read instead of selling Pro', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    wallet.pending = false;
    wallet.known = false;
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByTestId('access-dialog').textContent).toBe('unread'));
    expect(open).not.toHaveBeenCalled();
  });

  it('does not sell Pro while the plan has not loaded', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    billing.me = null;
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);
    const rendered = render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(screen.queryByTestId('access-dialog')).toBeNull());
    expect(open).not.toHaveBeenCalled();

    billing.me = { plan_id: 'free' };
    rendered.rerender(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );
    await waitFor(() => expect(open).toHaveBeenCalledOnce());
  });

  it('does not sell Pro when the loaded plan is already held', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    billing.me = { plan_id: 'pro' };
    billing.effectivePlanId = 'pro';
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);
    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    // The held plan gets the "could not confirm" sheet (with its own Check
    // again and close) instead of nothing — an unanswered request disabled the
    // run's keys and deduped every later click on the step's lock.
    await waitFor(() => expect(screen.getByTestId('access-dialog').textContent).toBe('plan-hold'));
    expect(open).not.toHaveBeenCalled();
  });

  it('still pitches Pro to a legacy starter holder', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    billing.me = { plan_id: 'starter' };
    billing.effectivePlanId = 'starter';
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);
    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ planId: 'pro' }));
    expect(screen.queryByTestId('access-dialog')).toBeNull();
  });

  it('explains a failed plan read instead of blaming the token balance', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    wallet.pending = false;
    wallet.known = true;
    billing.meError = true;
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByTestId('access-dialog').textContent).toBe('plan-hold'));
    expect(open).not.toHaveBeenCalled();
  });

  it('falls back to the plan pitch once the allowance is spent', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(screen.queryByTestId('access-dialog')).toBeNull();
  });

  it('quotes the server price when the spent allowance opens Pro', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    wallet.cost = 4;
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(open.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        lede: expect.stringContaining(
          '4 tokens open this problem whole, and your allowance is spent',
        ),
      }),
    );
  });

  it('names a leftover that cannot cover the problem price', async () => {
    access.verdict = { locked: true, reason: 'plan' };
    wallet.signedIn = true;
    wallet.ask = 'plan';
    wallet.cost = 4;
    wallet.balance = 1;
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(open.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        lede: expect.stringContaining('1 token left cannot cover it'),
      }),
    );
  });

  it('replaces a stale Pro request with the current sign-in requirement', async () => {
    access.verdict = { locked: true, reason: 'sign-in' };
    const open = vi.fn();
    requestPlanProblemAccess(staticCatalog.firstItemId, 'plan', runtime);

    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PlanProblemAccessDialogHost />
      </PremiumUpgradeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByTestId('access-dialog').textContent).toBe('sign-in'));
    expect(open).not.toHaveBeenCalled();
    expect(access.openProblem).not.toHaveBeenCalled();
  });
});
