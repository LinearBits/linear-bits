// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockAssessmentStartButton } from './MockAssessmentStartButton';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { storePendingPremiumAction } from '@/surfaces/commerce/billing/checkout/pendingPremiumAction';
import { resumePendingPremiumAction } from '@/surfaces/commerce/billing/checkout/premiumActionResume';
import {
  beginMockAssessment,
  mockAssessmentAudienceForAuth,
  mockAssessmentSnapshot,
  resetMockAssessmentForTests,
} from '@/store/interview/mockAssessmentStore';

interface FakeItem {
  id: string;
  kind: string;
  title: string;
  tags?: string[];
  cases: number;
}

const items = new Map<string, FakeItem>();
const catalogReads = { count: 0 };
const practiceBlocked = new Set<string>();
const authState = vi.hoisted(() => ({
  configured: true,
  loading: false,
  authUnavailable: false,
  userId: 'learner-a',
  identityEpoch: 1,
  isAnonymous: false,
}));
const authorizePremiumLearningOperation = vi.hoisted(() =>
  vi.fn(async () => ({
    ok: true as const,
    status: 200,
    data: { authorized: true as const, operation: 'timed-assessments' as const },
  })),
);

type Authorization = Awaited<ReturnType<typeof authorizePremiumLearningOperation>>;

function authorized(): Authorization {
  return {
    ok: true,
    status: 200,
    data: { authorized: true, operation: 'timed-assessments' },
  };
}

function deferredAuthorization() {
  let resolve!: (value: Authorization) => void;
  const promise = new Promise<Authorization>((resolvePromise) => {
    resolve = resolvePromise;
  });
  authorizePremiumLearningOperation.mockReturnValueOnce(promise);
  return { promise, resolve };
}

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => authState }));
const personalization = vi.hoisted(() => ({ canMark: true }));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => personalization,
}));
vi.mock('@/platform/api/learningApi', async (importOriginal) => ({
  premiumOperationRefusalMessage: (
    await importOriginal<typeof import('@/platform/api/learningApi')>()
  ).premiumOperationRefusalMessage,
  authorizePremiumLearningOperation,
}));

// One catalog identity, as the real hook provides: memos keyed on it must hold.
vi.mock('@/content/catalogLive', () => {
  const catalog = {
    getItem: (id: string) => {
      catalogReads.count += 1;
      return items.get(id) ?? null;
    },
  };
  return { useCatalog: () => ({ catalog }) };
});

vi.mock('@/content/problemBriefs', () => ({
  briefFor: (item: FakeItem) => ({ runnerCases: Array.from({ length: item.cases }, () => ({})) }),
}));

// Keep the dynamic-import graph from pulling generated content after happy-dom
// teardown when the mock factory is raced by another worker.
vi.mock('@/content/gists', () => ({ gistFor: () => '' }));
vi.mock('@/content/problemShape', () => ({ shapeFor: () => null }));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  // Stable callbacks, as the real hooks return: the pool memos are keyed on them.
  const isPracticeBlocked = (id: string) => practiceBlocked.has(id);
  const verdictFor = (id: string) =>
    practiceBlocked.has(id)
      ? { locked: true, read: false, practice: false, reason: 'plan' as const }
      : { locked: false, read: true, practice: true };
  return {
    // Keeps pure helpers (withheldLockReason) real; only the hooks are stubbed.
    ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>()),
    useIsPracticeBlocked: () => isPracticeBlocked,
    useCatalogItemVerdict: () => verdictFor,
  };
});

const premiumState = vi.hoisted(() => ({
  allowed: true,
  loading: false,
  resolved: true,
  minPlan: 'pro' as const,
}));

const billing = vi.hoisted(() => ({
  meError: false,
  me: { plan_id: 'free' } as { plan_id: string } | null,
  refresh: vi.fn(async () => undefined),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => billing,
}));

const walletCost = vi.hoisted(() => ({
  problem: null as number | null,
  balance: null as number | null,
}));
const reloadTokens = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@/store/billing/tokensStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/billing/tokensStore')>();
  return {
    ...actual,
    refreshTokens: () => reloadTokens(),
    tokenCostOf: (
      action: Parameters<typeof actual.tokenCostOf>[0],
      state: Parameters<typeof actual.tokenCostOf>[1],
    ) =>
      action === 'problem_unlock' && walletCost.problem !== null
        ? walletCost.problem
        : actual.tokenCostOf(action, state),
  };
});

vi.mock('@/hooks/useTokens', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useTokens')>();
  return {
    ...actual,
    useTokens: () => {
      const tokens = actual.useTokens();
      return walletCost.balance == null ? tokens : { ...tokens, balance: walletCost.balance };
    },
  };
});

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  TIMED_ASSESSMENTS: 'timed_assessments',
  PREMIUM_CONTENT: 'premium_content',
  PERSONALIZATION: 'personalization',
  usePremiumFeature: () => premiumState,
}));

// The wallet answer for THIS plan's assessment, driven per test: 'open' is an
// unlimited plan or a 3-token unlock already held, 'token' an affordable
// balance, 'sign-in' a visitor with no wallet at all.
const offerState = vi.hoisted(() => ({
  outcome: 'plan' as 'sign-in' | 'token' | 'plan' | 'open',
  ask: 'plan' as 'sign-in' | 'token' | 'plan',
  signedIn: true,
  walletKnown: true,
  walletPending: false,
}));

vi.mock('@/surfaces/learning/learn/premium/unlockOutcome', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/unlockOutcome')>()),
  useUnlockOffer: (target: unknown) => ({
    outcome: offerState.outcome,
    ask: offerState.ask,
    signedIn: offerState.ask === 'sign-in' ? false : offerState.signedIn,
    unlimited: false,
    cost: 3,
    balance: 500,
    periodEnd: null,
    walletKnown: offerState.walletKnown,
    walletPending: offerState.walletPending,
    target,
  }),
}));

vi.mock('@/surfaces/learning/learn/premium/PremiumFeatureUpsell', () => ({
  PremiumFeatureUpsell: ({
    title,
    intent,
    token,
  }: {
    title: string;
    intent?: unknown;
    token?: unknown;
  }) => (
    <div
      role="note"
      data-intent={JSON.stringify(intent ?? null)}
      data-token={JSON.stringify(token ?? null)}
    >
      {title}
    </div>
  ),
}));

function problem(id: string, cases: number): void {
  items.set(id, { id, kind: 'problem', title: id, cases });
}

function renderButton(ids: string[]) {
  return render(<MockAssessmentStartButton planId="plan-1" planTitle="Blind 75" itemIds={ids} />);
}

function snapshot() {
  return mockAssessmentSnapshot(mockAssessmentAudienceForAuth(authState));
}

beforeEach(() => {
  vi.clearAllMocks();
  items.clear();
  catalogReads.count = 0;
  practiceBlocked.clear();
  premiumState.allowed = true;
  premiumState.loading = false;
  premiumState.resolved = true;
  offerState.outcome = 'plan';
  offerState.ask = 'plan';
  offerState.signedIn = true;
  offerState.walletKnown = true;
  offerState.walletPending = false;
  walletCost.problem = null;
  walletCost.balance = null;
  billing.meError = false;
  billing.me = { plan_id: 'free' };
  billing.refresh.mockClear();
  authState.configured = true;
  authState.loading = false;
  authState.authUnavailable = false;
  authState.userId = 'learner-a';
  authState.identityEpoch = 1;
  authState.isAnonymous = false;
  personalization.canMark = true;
  resetMockAssessmentForTests();
});

afterEach(async () => {
  // Let the dynamic problemBriefs import settle before tearing down happy-dom.
  await Promise.resolve();
  await Promise.resolve();
  cleanup();
  resetMockAssessmentForTests();
});

describe('MockAssessmentStartButton', () => {
  it('restores the plan after checkout and waits for Start before authorizing the clock', async () => {
    const returnPath = '/learn/plans?practiceView=sessions#plan/plan-1';
    window.history.replaceState(null, '', '/subscribed?billing=success');
    storePendingPremiumAction('pro', returnPath, {
      kind: 'start-timed-assessment',
      planId: 'plan-1',
    });
    const navigate = (url: string) => window.history.replaceState(null, '', url);
    expect(resumePendingPremiumAction(navigate, currentAppRuntime())).toBe(true);
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      returnPath,
    );

    problem('free-1', 3);
    renderButton(['free-1']);
    await screen.findByText(/1 problem, 70 minutes/);
    expect(authorizePremiumLearningOperation).not.toHaveBeenCalled();
    expect(snapshot().session).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Start timed assessment/ }));
    await waitFor(() => expect(snapshot().session?.id).toBe('plan-1'));
    expect(authorizePremiumLearningOperation).toHaveBeenCalledOnce();
  });

  it('lets a guest run a timed assessment without saving it', async () => {
    authState.userId = '';
    authState.isAnonymous = true;
    personalization.canMark = false;
    problem('free-1', 3);

    renderButton(['free-1']);
    await screen.findByText(/1 problem, 70 minutes/);
    fireEvent.click(screen.getByRole('button', { name: /Start timed assessment/ }));

    await waitFor(() => expect(snapshot().session?.itemIds).toEqual(['free-1']));
    expect(localStorage.getItem('linear-pad:mock-assessment')).toBeNull();
  });

  // The candidate pool resolves through a dynamic problemBriefs import, so
  // every copy assertion waits for the async state to land.
  // Readable is not enough: the mock is graded, so the pool is practice-gated.
  it('never draws a problem the viewer cannot practise', async () => {
    problem('free-1', 3);
    problem('pro-1', 3);
    problem('pro-2', 3);
    practiceBlocked.add('pro-1');
    practiceBlocked.add('pro-2');

    renderButton(['free-1', 'pro-1', 'pro-2']);
    // Was "1 problems". The blurb agrees with its own count now.
    expect(await screen.findByText(/1 problem, 70 minutes/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Start timed assessment/ }));

    await waitFor(() => expect(snapshot().session?.itemIds).toEqual(['free-1']));
    // The plan id is what a 3-token assessment unlock was bought against, so
    // the server can admit the grant instead of demanding the Pro flag.
    expect(authorizePremiumLearningOperation).toHaveBeenCalledWith('timed-assessments', 'plan-1');
  });

  it('does not re-read the catalog on a re-render with the same pool', async () => {
    problem('free-1', 3);
    problem('free-2', 3);
    const ids = ['free-1', 'free-2'];
    const view = renderButton(ids);
    await screen.findByText(/2 problems, 70 minutes/);

    // A parent re-render (a completion toggle republishing the plan) with the
    // same pool must not rebuild the pool key item by item.
    catalogReads.count = 0;
    view.rerender(<MockAssessmentStartButton planId="plan-1" planTitle="Blind 75" itemIds={ids} />);
    expect(catalogReads.count).toBe(0);
    expect(screen.getByRole('button', { name: /Start timed assessment/ })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('does not start for a stale audience when authorization resolves after an account swap', async () => {
    problem('free-1', 3);
    const authorization = deferredAuthorization();
    const view = renderButton(['free-1']);
    await screen.findByText(/1 problem, 70 minutes/);
    fireEvent.click(screen.getByRole('button', { name: /Start timed assessment/ }));

    authState.userId = 'learner-b';
    authState.identityEpoch = 2;
    view.rerender(
      <MockAssessmentStartButton planId="plan-1" planTitle="Blind 75" itemIds={['free-1']} />,
    );
    await act(async () => authorization.resolve(authorized()));

    expect(snapshot().session).toBeNull();
    expect(localStorage.getItem('linear-pad:mock-assessment')).toBeNull();
  });

  it('allows only one authorization request while a start is pending', async () => {
    problem('free-1', 3);
    const authorization = deferredAuthorization();
    renderButton(['free-1']);
    await screen.findByText(/1 problem, 70 minutes/);
    const button = screen.getByRole('button', { name: /Start timed assessment/ });

    fireEvent.click(button);
    fireEvent.click(button);

    expect(authorizePremiumLearningOperation).toHaveBeenCalledTimes(1);
    expect(button).toHaveProperty('disabled', true);
    await act(async () => authorization.resolve(authorized()));
    await waitFor(() => expect(snapshot().session?.id).toBe('plan-1'));
  });

  it('does not start after it unmounts while authorization is pending', async () => {
    problem('free-1', 3);
    const authorization = deferredAuthorization();
    const view = renderButton(['free-1']);
    await screen.findByText(/1 problem, 70 minutes/);
    fireEvent.click(screen.getByRole('button', { name: /Start timed assessment/ }));

    view.unmount();
    await act(async () => authorization.resolve(authorized()));

    expect(snapshot().session).toBeNull();
    expect(localStorage.getItem('linear-pad:mock-assessment')).toBeNull();
  });

  it('ignores an old authorization after the same account changes plans', async () => {
    problem('free-1', 3);
    const oldAuthorization = deferredAuthorization();
    const newAuthorization = deferredAuthorization();
    const view = renderButton(['free-1']);
    await screen.findByText(/1 problem, 70 minutes/);
    fireEvent.click(screen.getByRole('button', { name: /Start timed assessment/ }));

    view.rerender(
      <MockAssessmentStartButton planId="plan-2" planTitle="Top 100" itemIds={['free-1']} />,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Start timed assessment/ })).toHaveProperty(
        'disabled',
        false,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /Start timed assessment/ }));
    expect(authorizePremiumLearningOperation).toHaveBeenCalledTimes(2);

    oldAuthorization.resolve(authorized());
    await oldAuthorization.promise;
    await Promise.resolve();
    expect(snapshot().session).toBeNull();
    expect(screen.getByRole('button', { name: /Start timed assessment/ })).toHaveProperty(
      'disabled',
      true,
    );

    await act(async () => newAuthorization.resolve(authorized()));
    await waitFor(() => expect(snapshot().session?.id).toBe('plan-2'));
  });

  it('does not replace a session that appears while authorization is pending', async () => {
    problem('free-1', 3);
    const authorization = deferredAuthorization();
    renderButton(['free-1']);
    await screen.findByText(/1 problem, 70 minutes/);
    fireEvent.click(screen.getByRole('button', { name: /Start timed assessment/ }));

    let started = false;
    act(() => {
      started = beginMockAssessment(mockAssessmentAudienceForAuth(authState), {
        id: 'already-started',
        title: 'Already started assessment',
        candidates: [{ itemId: 'free-1', title: 'free-1', runnerCaseCount: 3 }],
      });
    });
    expect(started).toBe(true);
    await act(async () => authorization.resolve(authorized()));

    expect(snapshot().session?.id).toBe('already-started');
  });

  it('does not expose candidates from the previous plan while the new pool loads', async () => {
    problem('gradable', 3);
    problem('ungradable', 0);
    const view = renderButton(['gradable']);
    await screen.findByText(/1 problem, 70 minutes/);
    expect(screen.getByRole('button', { name: /Start timed assessment/ })).toHaveProperty(
      'disabled',
      false,
    );

    view.rerender(
      <MockAssessmentStartButton planId="plan-2" planTitle="Top 100" itemIds={['ungradable']} />,
    );

    expect(screen.getByRole('button', { name: /Start timed assessment/ })).toHaveProperty(
      'disabled',
      true,
    );
    expect(await screen.findByText(/Needs at least one problem with a test suite/)).toBeTruthy();
  });

  it('waits to name the allowance while the token balance is still loading', async () => {
    problem('pro-1', 3);
    practiceBlocked.add('pro-1');
    offerState.walletKnown = false;
    offerState.walletPending = true;

    renderButton(['pro-1']);

    expect(
      await screen.findByText(/Checking your tokens before these problems can be included/),
    ).toBeTruthy();
    expect(screen.queryByText(/current allowance/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Unlock them/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('re-reads the wallet when the pool is waiting on a balance that could not be read', async () => {
    problem('pro-1', 3);
    practiceBlocked.add('pro-1');
    offerState.walletKnown = false;
    offerState.walletPending = false;
    reloadTokens.mockClear();

    renderButton(['pro-1']);

    expect(await screen.findByText(/could not be read/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloadTokens).toHaveBeenCalledOnce();
    expect(screen.queryByText(/current allowance/)).toBeNull();
  });

  it('waits on the plan before selling an assessment', async () => {
    premiumState.allowed = false;
    billing.me = null;
    renderButton(['pro-1']);

    expect(await screen.findByText('Checking your plan…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Pro/ })).toBeNull();
  });

  it('checks the plan again when billing could not be read and the wallet has answered', async () => {
    problem('pro-1', 3);
    practiceBlocked.add('pro-1');
    offerState.walletKnown = true;
    offerState.walletPending = false;
    billing.meError = true;
    reloadTokens.mockClear();

    renderButton(['pro-1']);

    expect(await screen.findByText(/Nothing was charged/)).toBeTruthy();
    expect(screen.queryByText(/could not be read/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(billing.refresh).toHaveBeenCalledOnce();
    expect(reloadTokens).not.toHaveBeenCalled();
  });

  it('says the pool is closed rather than blaming missing test suites', async () => {
    problem('pro-1', 3);
    practiceBlocked.add('pro-1');

    renderButton(['pro-1']);

    expect(await screen.findByText(/None of these problems are open yet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Start timed assessment/ })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('names Pro, never a token price, when the pool is shut', async () => {
    problem('pro-1', 3);
    practiceBlocked.add('pro-1');
    walletCost.problem = 4;
    walletCost.balance = 1;

    renderButton(['pro-1']);

    const line = await screen.findByText(/None of these problems are open yet/);
    expect(line.textContent).toMatch(/Pro opens them/);
    expect(line.textContent).not.toMatch(/token|allowance/i);
  });

  it('names Pro when only some problems are shut and the rest cannot be graded', async () => {
    problem('pro-1', 3);
    problem('essay', 0);
    practiceBlocked.add('pro-1');
    walletCost.problem = 4;
    walletCost.balance = 1;

    renderButton(['pro-1', 'essay']);

    const line = await screen.findByText(/1 problem here need Pro/);
    expect(line.textContent).not.toMatch(/token/i);
  });

  it('refuses a pool the judge cannot score', async () => {
    problem('essay', 0);

    renderButton(['essay']);

    expect(await screen.findByText(/Needs at least one problem with a test suite/)).toBeTruthy();
    expect(snapshot().session).toBeNull();
  });

  it('offers the token spend before the subscription', () => {
    // An assessment is priced at 3 tokens; selling a plan to an account that
    // already holds the price is the dishonest version of this gate.
    premiumState.allowed = false;
    offerState.outcome = 'token';
    offerState.ask = 'token';
    problem('free-1', 3);

    renderButton(['free-1']);

    const upsell = screen.getByRole('note');
    expect(upsell.textContent).toMatch(/Timed assessment/);
    expect(upsell.textContent).not.toMatch(/Pro feature/);
    expect(upsell.getAttribute('data-token')).toBe(
      JSON.stringify({
        action: 'timed_assessment',
        targetKind: 'assessment',
        targetId: 'plan-1',
      }),
    );
    expect(upsell.getAttribute('data-intent')).toBe('null');
    expect(screen.queryByRole('button', { name: /Start timed assessment/ })).toBeNull();
  });

  it('asks a visitor to sign in rather than pitching a subscription', () => {
    premiumState.allowed = false;
    offerState.outcome = 'sign-in';
    offerState.ask = 'sign-in';
    problem('free-1', 3);

    renderButton(['free-1']);

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(
      screen.getByText(/minute mock with up to 4 problems\. It comes with Pro\./),
    ).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('hides the sign-in lede in compact mode', () => {
    premiumState.allowed = false;
    offerState.outcome = 'sign-in';
    offerState.ask = 'sign-in';
    problem('free-1', 3);

    render(
      <MockAssessmentStartButton
        compact
        planId="plan-1"
        planTitle="Blind 75"
        itemIds={['free-1']}
      />,
    );

    expect(
      screen.getByText(/minute mock with up to 4 problems\. It comes with Pro\./).className,
    ).toContain('sr-only');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it('keeps the entitled mock control compact without a visible blurb', async () => {
    problem('free-1', 3);

    render(
      <MockAssessmentStartButton
        compact
        planId="plan-1"
        planTitle="Blind 75"
        itemIds={['free-1']}
      />,
    );

    expect(await screen.findByRole('button', { name: /Start timed assessment/ })).toBeTruthy();
    expect((await screen.findByText(/1 problem, 70 minutes/)).className).toContain('sr-only');
    expect(
      screen.getByRole('button', { name: /Start timed assessment · 1 problem · 70 minutes/ })
        .textContent,
    ).toContain('Start mock · 1 problem');
  });

  it('starts the assessment for an unlock already bought with tokens', async () => {
    premiumState.allowed = false;
    offerState.outcome = 'open';
    offerState.ask = 'plan';
    problem('bought-1', 3);

    renderButton(['bought-1']);

    expect(await screen.findByRole('button', { name: /Start timed assessment/ })).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });
});
