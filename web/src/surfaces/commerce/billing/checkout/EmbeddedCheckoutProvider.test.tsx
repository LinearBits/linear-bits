/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { EmbeddedCheckoutApi } from './embeddedCheckoutContext';
import type { PremiumUpgradeApi } from '@/store/billing/premiumUpgradeContext';

const billing = vi.hoisted(() => ({
  mounted: false,
  plan: 'free',
  meError: false,
  includeMe: false,
  me: null as { plan_id: string } | null,
  refresh: vi.fn(async () => undefined),
}));

const mocks = vi.hoisted(() => ({
  auth: null as {
    configured: boolean;
    profile: {
      id: string;
      plan_id?: string;
      subscription_status?: string;
    } | null;
    isAnonymous: boolean;
    loading?: boolean;
    impersonating?: boolean;
    refreshProfile?: () => Promise<void>;
  } | null,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.mounted
      ? {
          effectivePlanId: billing.plan,
          refresh: billing.refresh,
          meError: billing.meError,
          ...(billing.includeMe ? { me: billing.me } : {}),
        }
      : null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => mocks.auth,
}));

const toastPush = vi.hoisted(() => vi.fn());
vi.mock('@/shell/ToastProvider', () => ({
  useToast: () => ({ push: toastPush }),
}));

const reloadTokens = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@/store/billing/tokensStore', () => ({
  refreshTokens: () => reloadTokens(),
}));

vi.mock('./EmbeddedCheckoutDialog', () => ({
  EmbeddedCheckoutDialog: ({ clientSecret }: { clientSecret: string | null }) =>
    clientSecret ? <div data-testid="checkout-secret">{clientSecret}</div> : null,
}));

const upgradeDialog = vi.hoisted(() => ({ onClose: null as (() => void) | null }));
vi.mock('./PremiumUpgradeDialog', () => ({
  PremiumUpgradeDialog: ({
    request,
    onClose,
  }: {
    request: { title?: string };
    onClose: () => void;
    children?: ReactNode;
  }) => {
    upgradeDialog.onClose = onClose;
    return <div data-testid="upgrade-dialog">{request.title}</div>;
  },
}));

import { EmbeddedCheckoutProvider } from './EmbeddedCheckoutProvider';
import { STAFF_VIEW_UPGRADE_NOTICE } from '@/store/billing/staffAccess';
import { useOptionalEmbeddedCheckout } from './embeddedCheckoutContext';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { readPendingPremiumAction, storePendingPremiumAction } from './pendingPremiumAction';
import {
  registerPremiumActionIntentHandler,
  resetPremiumActionResumeForTests,
} from './premiumActionResume';

let checkoutApi: EmbeddedCheckoutApi | null = null;
let upgradeApi: PremiumUpgradeApi | null = null;
let runtime: AppRuntime;

function account(id: string) {
  return { configured: true, profile: { id }, isAnonymous: false };
}

function anonymous() {
  return { configured: true, profile: null, isAnonymous: true };
}

function Probe() {
  checkoutApi = useOptionalEmbeddedCheckout();
  upgradeApi = useOptionalPremiumUpgrade();
  return null;
}

function view() {
  return (
    <RuntimeProvider runtime={runtime}>
      <EmbeddedCheckoutProvider>
        <Probe />
      </EmbeddedCheckoutProvider>
    </RuntimeProvider>
  );
}

describe('EmbeddedCheckoutProvider account boundary', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    billing.mounted = false;
    billing.plan = 'free';
    billing.meError = false;
    billing.includeMe = false;
    billing.me = null;
    billing.refresh.mockReset().mockResolvedValue(undefined);
    reloadTokens.mockClear();
    toastPush.mockClear();
    mocks.auth = account('owner-a');
    checkoutApi = null;
    upgradeApi = null;
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/learn/studio?item=locked-one');
    resetPremiumActionResumeForTests(runtime);
  });

  afterEach(() => {
    cleanup();
    runtime.dispose();
  });

  it('synchronously removes an open Stripe client secret on sign-out', async () => {
    const rendered = render(view());
    act(() => checkoutApi!.open('cs_owner_a'));
    expect((await screen.findByTestId('checkout-secret')).textContent).toBe('cs_owner_a');

    mocks.auth = anonymous();
    rendered.rerender(view());

    expect(screen.queryByTestId('checkout-secret')).toBeNull();
    expect(screen.queryByText('cs_owner_a')).toBeNull();
  });

  it('rejects a late owner-A checkout response after owner B becomes current', async () => {
    const rendered = render(view());
    const ownerACheckout = checkoutApi!;

    mocks.auth = account('owner-b');
    rendered.rerender(view());
    const ownerBCheckout = checkoutApi!;

    act(() => ownerACheckout.open('cs_owner_a_late'));
    expect(screen.queryByTestId('checkout-secret')).toBeNull();
    expect(screen.queryByText('cs_owner_a_late')).toBeNull();

    act(() => ownerBCheckout.open('cs_owner_b'));
    expect((await screen.findByTestId('checkout-secret')).textContent).toBe('cs_owner_b');
  });

  it('does not open Stripe while the plan could not be loaded', async () => {
    billing.mounted = true;
    billing.meError = true;
    render(view());
    act(() => checkoutApi!.open('cs_should_stay_shut'));
    expect(screen.queryByTestId('checkout-secret')).toBeNull();
  });

  it('shows a locked problem prompt once a guest is known without waiting for account billing', async () => {
    billing.mounted = true;
    billing.includeMe = true;
    mocks.auth = { ...anonymous(), loading: true };
    const rendered = render(view());
    act(() => upgradeApi!.open({ source: 'locked-problem', title: 'Unlock Two Sum' }));
    expect(screen.queryByTestId('upgrade-dialog')).toBeNull();
    mocks.auth = anonymous();
    rendered.rerender(view());
    expect((await screen.findByTestId('upgrade-dialog')).textContent).toBe('Unlock Two Sum');
    expect(checkoutApi).toBeTruthy();
    expect(screen.queryByTestId('checkout-secret')).toBeNull();
  });

  it('opens a held upgrade only after billing shows the plan is not already held', async () => {
    billing.mounted = true;
    billing.includeMe = true;
    billing.me = null;
    const view = render(
      <EmbeddedCheckoutProvider>
        <Probe />
      </EmbeddedCheckoutProvider>,
    );
    act(() => upgradeApi!.open({ source: 'test', title: 'Wait for the plan', planId: 'pro' }));
    expect(screen.queryByTestId('upgrade-dialog')).toBeNull();

    billing.me = { plan_id: 'free' };
    view.rerender(
      <EmbeddedCheckoutProvider>
        <Probe />
      </EmbeddedCheckoutProvider>,
    );
    expect((await screen.findByTestId('upgrade-dialog')).textContent).toBe('Wait for the plan');
  });

  it('drops a held upgrade when billing shows the account already holds it', async () => {
    billing.mounted = true;
    billing.includeMe = true;
    billing.me = null;
    const view = render(
      <EmbeddedCheckoutProvider>
        <Probe />
      </EmbeddedCheckoutProvider>,
    );
    act(() => upgradeApi!.open({ source: 'test', title: 'Already held', planId: 'pro' }));

    billing.plan = 'pro';
    billing.me = { plan_id: 'pro' };
    view.rerender(
      <EmbeddedCheckoutProvider>
        <Probe />
      </EmbeddedCheckoutProvider>,
    );
    expect(screen.queryByTestId('upgrade-dialog')).toBeNull();
  });

  it('does not open the upgrade dialog for a plan the account already holds', async () => {
    billing.mounted = true;
    billing.includeMe = true;
    billing.me = { plan_id: 'pro' };
    billing.plan = 'pro';
    render(view());
    act(() => upgradeApi!.open({ source: 'test', title: 'Already Pro', planId: 'pro' }));
    expect(screen.queryByTestId('upgrade-dialog')).toBeNull();
  });

  it('never sells a plan to staff viewing as a learner', async () => {
    billing.mounted = true;
    billing.includeMe = true;
    billing.me = { plan_id: 'free' };
    mocks.auth = { ...account('learner-a'), impersonating: true };
    render(view());
    act(() => upgradeApi!.open({ source: 'test', title: 'Save with Pro', planId: 'pro' }));
    expect(screen.queryByTestId('upgrade-dialog')).toBeNull();
    let opened = true;
    act(() => {
      opened = checkoutApi!.open('cs_test_secret');
    });
    expect(opened).toBe(false);
    expect(screen.queryByTestId('checkout-secret')).toBeNull();
    expect(toastPush).toHaveBeenCalledWith(STAFF_VIEW_UPGRADE_NOTICE, 'info');
  });

  it('does not open the upgrade dialog while the plan could not be loaded', async () => {
    billing.mounted = true;
    billing.meError = true;
    render(view());
    act(() => upgradeApi!.open({ source: 'test', title: 'Should stay shut' }));
    expect(screen.queryByTestId('upgrade-dialog')).toBeNull();
  });

  it('drops the upgrade flow and rejects its stale owner callback on account switch', async () => {
    const rendered = render(view());
    const ownerAUpgrade = upgradeApi!;
    act(() => ownerAUpgrade.open({ source: 'test', title: 'Owner A upgrade' }));
    expect((await screen.findByTestId('upgrade-dialog')).textContent).toBe('Owner A upgrade');

    mocks.auth = account('owner-b');
    rendered.rerender(view());
    const ownerBUpgrade = upgradeApi!;
    expect(screen.queryByTestId('upgrade-dialog')).toBeNull();

    act(() => ownerAUpgrade.open({ source: 'test', title: 'Stale owner A upgrade' }));
    expect(screen.queryByTestId('upgrade-dialog')).toBeNull();

    act(() => ownerBUpgrade.open({ source: 'test', title: 'Owner B upgrade' }));
    expect((await screen.findByTestId('upgrade-dialog')).textContent).toBe('Owner B upgrade');
  });

  it('forgets the saved action when the learner dismisses the upgrade dialog', async () => {
    render(view());
    act(() =>
      upgradeApi!.open({
        source: 'test',
        title: 'Unlock the trace',
        intent: { kind: 'start-debug-trace', itemId: 'locked-one' },
      }),
    );
    await screen.findByTestId('upgrade-dialog');
    expect(readPendingPremiumAction()?.returnPath).toBe('/learn/studio?item=locked-one');

    act(() => upgradeDialog.onClose!());

    expect(screen.queryByTestId('upgrade-dialog')).toBeNull();
    expect(readPendingPremiumAction()).toBeNull();
  });

  it('resumes one retained in-page action after the paid profile is confirmed', async () => {
    mocks.auth = {
      configured: true,
      profile: {
        id: 'owner-a',
        plan_id: 'pro',
        subscription_status: 'active',
      },
      isAnonymous: false,
      loading: false,
      refreshProfile: async () => {},
    };
    window.history.replaceState(null, '', '/learn/studio?item=locked-one&billing=success');
    storePendingPremiumAction('pro', '/learn/studio?item=locked-one', {
      kind: 'start-debug-trace',
      itemId: 'locked-one',
    });
    const restored = vi.fn(() => true);
    const unregister = registerPremiumActionIntentHandler(restored, runtime);

    render(view());

    await waitFor(() => expect(restored).toHaveBeenCalledOnce());
    expect(reloadTokens).toHaveBeenCalled();
    expect(restored).toHaveBeenCalledWith({
      kind: 'start-debug-trace',
      itemId: 'locked-one',
    });
    expect(`${location.pathname}${location.search}`).toBe('/learn/studio?item=locked-one');
    expect(readPendingPremiumAction()).toBeNull();
    unregister();
  });

  it('waits until billing agrees the plan is paid before replaying the action', async () => {
    billing.mounted = true;
    billing.plan = 'free';
    billing.refresh.mockImplementation(async () => {
      billing.plan = 'pro';
    });
    mocks.auth = {
      configured: true,
      profile: {
        id: 'owner-a',
        plan_id: 'pro',
        subscription_status: 'active',
      },
      isAnonymous: false,
      loading: false,
      refreshProfile: async () => {},
    };
    window.history.replaceState(null, '', '/learn/studio?item=locked-one&billing=success');
    storePendingPremiumAction('pro', '/learn/studio?item=locked-one', {
      kind: 'start-debug-trace',
      itemId: 'locked-one',
    });
    const restored = vi.fn(() => true);
    const unregister = registerPremiumActionIntentHandler(restored, runtime);

    render(view());

    expect(restored).not.toHaveBeenCalled();
    await waitFor(() => expect(restored).toHaveBeenCalledOnce());
    expect(billing.refresh).toHaveBeenCalled();
    unregister();
  });

  it('resumes a retained action from the profile when billing could not be read', async () => {
    billing.mounted = true;
    billing.plan = 'free';
    billing.meError = true;
    mocks.auth = {
      configured: true,
      profile: {
        id: 'owner-a',
        plan_id: 'pro',
        subscription_status: 'active',
      },
      isAnonymous: false,
      loading: false,
      refreshProfile: async () => {},
    };
    window.history.replaceState(null, '', '/learn/studio?item=locked-one&billing=success');
    storePendingPremiumAction('pro', '/learn/studio?item=locked-one', {
      kind: 'start-debug-trace',
      itemId: 'locked-one',
    });
    const restored = vi.fn(() => true);
    const unregister = registerPremiumActionIntentHandler(restored, runtime);

    render(view());

    await waitFor(() => expect(restored).toHaveBeenCalledOnce());
    expect(`${location.pathname}${location.search}`).toBe('/learn/studio?item=locked-one');
    expect(readPendingPremiumAction()).toBeNull();
    unregister();
  });

  it('gives up a legacy success return after the last poll and clears its traces', async () => {
    vi.useFakeTimers();
    try {
      billing.mounted = true;
      billing.plan = 'free';
      const refreshProfile = vi.fn(async () => {});
      mocks.auth = {
        configured: true,
        profile: { id: 'owner-a', plan_id: 'free', subscription_status: 'none' },
        isAnonymous: false,
        loading: false,
        refreshProfile,
      };
      window.history.replaceState(null, '', '/learn/studio?item=locked-one&billing=success');
      storePendingPremiumAction('pro', '/learn/studio?item=locked-one', {
        kind: 'start-debug-trace',
        itemId: 'locked-one',
      });
      const restored = vi.fn(() => true);
      const unregister = registerPremiumActionIntentHandler(restored, runtime);

      render(view());
      for (let i = 0; i < 6; i += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2_100);
        });
      }

      expect(refreshProfile).toHaveBeenCalledTimes(5);
      expect(restored).not.toHaveBeenCalled();
      expect(`${location.pathname}${location.search}`).toBe('/learn/studio?item=locked-one');
      expect(readPendingPremiumAction()).toBeNull();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(refreshProfile).toHaveBeenCalledTimes(5);
      unregister();
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves /subscribed to confirm the plan before replaying a retained action', async () => {
    mocks.auth = {
      configured: true,
      profile: {
        id: 'owner-a',
        plan_id: 'pro',
        subscription_status: 'active',
      },
      isAnonymous: false,
      loading: false,
      refreshProfile: async () => {},
    };
    window.history.replaceState(null, '', '/subscribed?billing=success');
    storePendingPremiumAction('pro', '/learn/studio?item=locked-one', {
      kind: 'start-debug-trace',
      itemId: 'locked-one',
    });
    const restored = vi.fn(() => true);
    const unregister = registerPremiumActionIntentHandler(restored, runtime);

    render(view());
    await act(async () => {
      await Promise.resolve();
    });

    expect(restored).not.toHaveBeenCalled();
    expect(readPendingPremiumAction()?.returnPath).toBe('/learn/studio?item=locked-one');
    expect(`${location.pathname}${location.search}`).toBe('/subscribed?billing=success');
    unregister();
  });
});
