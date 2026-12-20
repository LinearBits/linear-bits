/** @vitest-environment happy-dom */
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OutOfTokensNotice,
  outOfTokensUpgradeLede,
  RUN_PLAN_UNCONFIRMED,
  RunWalletPendingNotice,
  useRunMeter,
} from './runMeter';

const prices = vi.hoisted(() => ({ run: 1 as number | null, debug: 3 as number | null }));
const wallet = vi.hoisted(() => ({
  available: true,
  unlimited: false,
  balance: 0,
  allowance: 1000,
  periodEnd: null as Date | null,
  signedIn: true,
  ready: true,
  loading: false,
  errored: false,
  identityResolved: true,
  cap: 3000,
  costOf: (action: string) => (action === 'debug_trace' ? prices.debug : prices.run),
  canAfford: () => false,
  isUnlocked: () => false,
  spend: vi.fn(),
  refresh: vi.fn(),
  noteCharged: vi.fn(),
}));

vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => wallet,
}));
const promptLockedAccess = vi.hoisted(() => vi.fn());
const noteRun = vi.hoisted(() => vi.fn());
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess, planLabel: 'Pro' }),
}));
const runAccess = vi.hoisted(() => ({
  planName: 'Pro',
  allowed: true,
  debugAllowed: true,
  allowanceMetered: false,
  executionPolicyInactive: false,
  needsSignIn: false,
  pending: false,
  quota: {
    signedIn: true,
    loading: false,
    ready: true,
    errored: false,
    unlimited: true,
    none: false,
    limit: 0,
    remaining: 0,
    resetsAt: null as Date | null,
    exhausted: false,
    refresh: async () => undefined,
    noteRun,
  },
  requestRun: vi.fn(() => true),
  requestDebug: vi.fn(() => true),
}));
vi.mock('@/surfaces/learning/learn/premium/useCodeRunAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/useCodeRunAccess')>()),
  useCodeRunAccess: () => runAccess,
}));
vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => false,
}));
/** The `debug_trace` plan answer: Free includes it today, so it starts open. */
const debugPlan = vi.hoisted(() => ({ locked: false, prompt: vi.fn() }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', () => ({
  useFeaturePlanPrompt: () => debugPlan,
}));
const billing = vi.hoisted(() => ({
  meError: false,
  includeMe: false,
  me: null as { plan_id: string } | null,
  refresh: vi.fn(async () => true),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({
    meError: billing.meError,
    refresh: billing.refresh,
    ...(billing.includeMe ? { me: billing.me } : {}),
  }),
}));

describe('useRunMeter', () => {
  beforeEach(() => {
    // Go and Python only reach a metered sandbox when a same-origin runner is
    // configured, which a clean checkout does not have.
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
    wallet.available = true;
    wallet.unlimited = false;
    wallet.balance = 0;
    wallet.signedIn = true;
    wallet.identityResolved = true;
    wallet.errored = false;
    wallet.ready = true;
    wallet.loading = false;
    prices.run = 1;
    prices.debug = 3;
    billing.meError = false;
    billing.includeMe = false;
    billing.me = null;
    runAccess.allowed = true;
    runAccess.debugAllowed = true;
    runAccess.allowanceMetered = false;
    runAccess.executionPolicyInactive = false;
    runAccess.needsSignIn = false;
    runAccess.pending = false;
    runAccess.quota = {
      ...runAccess.quota,
      unlimited: true,
      errored: false,
      limit: 0,
      remaining: 0,
      exhausted: false,
    };
    runAccess.requestRun.mockReset();
    runAccess.requestRun.mockReturnValue(true);
    runAccess.requestDebug.mockReset();
    runAccess.requestDebug.mockReturnValue(true);
    promptLockedAccess.mockReset();
    noteRun.mockReset();
    debugPlan.locked = false;
    debugPlan.prompt.mockReset();
  });

  it('asks for the plan instead of starting a trace once debug_trace leaves it', () => {
    debugPlan.locked = true;
    prices.debug = 0;
    prices.run = 0;
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    expect(result.current.allowRun('debug_trace', 'go')).toBe(false);
    expect(debugPlan.prompt).toHaveBeenCalledTimes(1);
    expect(result.current.allowRun('debug_trace', 'javascript')).toBe(false);
    expect(debugPlan.prompt).toHaveBeenCalledTimes(2);
    expect(runAccess.requestDebug).not.toHaveBeenCalled();
    // Runs are not the debug entitlement.
    expect(result.current.allowRun('code_run', 'go')).toBe(true);
    expect(result.current.allowRun('code_run', 'javascript')).toBe(true);
    expect(debugPlan.prompt).toHaveBeenCalledTimes(2);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('lets locked viewers run JavaScript locally and prompts only for hosted execution', () => {
    prices.run = null;
    prices.debug = null;
    runAccess.allowed = false;
    runAccess.debugAllowed = false;
    runAccess.requestRun.mockReturnValue(false);
    runAccess.requestDebug.mockReturnValue(false);
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    expect(result.current.runLocked).toBe(true);
    expect(result.current.allowRun('code_run', 'javascript')).toBe(true);
    expect(result.current.allowRun('code_run', 'go')).toBe(false);
    expect(result.current.allowRun('debug_trace', 'python')).toBe(false);
    expect(runAccess.requestRun).toHaveBeenCalledTimes(1);
    expect(runAccess.requestDebug).toHaveBeenCalledTimes(1);
  });

  it('keeps debug traces off the daily allowance: a Free member with runs left still gets the plan prompt', () => {
    prices.run = null;
    prices.debug = null;
    runAccess.debugAllowed = false;
    runAccess.quota = { ...runAccess.quota, unlimited: false, limit: 10, remaining: 7 };
    runAccess.requestDebug.mockReturnValue(false);
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    expect(result.current.runLocked).toBe(false);
    expect(result.current.quotaLabel).toBe('7 of 10 runs left today');
    expect(result.current.allowRun('code_run', 'go')).toBe(true);
    expect(result.current.allowRun('debug_trace', 'go')).toBe(false);
    expect(runAccess.requestDebug).toHaveBeenCalledTimes(1);
  });

  it('refreshes the debug allowance after a trace so the third Free trace closes the taster', () => {
    const refresh = vi.fn(async () => undefined);
    runAccess.quota = { ...runAccess.quota, unlimited: false, refresh };
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    result.current.noteCharged(undefined, undefined, 'debug_trace');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('paints the server count after a run and on a stale-client quota refusal', () => {
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));
    const quota = { limit: 10, remaining: 6, resetsAt: '2026-10-16T00:00:00Z' };

    result.current.noteCharged(-1, quota);
    expect(noteRun).toHaveBeenCalledWith(quota);

    const spent = { limit: 10, remaining: 0, resetsAt: '2026-10-16T00:00:00Z' };
    expect(result.current.handleDenial({ reason: 'quota', message: 'used', quota: spent })).toBe(
      true,
    );
    expect(noteRun).toHaveBeenLastCalledWith(spent);
    expect(promptLockedAccess).not.toHaveBeenCalled();
  });

  it('asks a locked guest to sign in first', () => {
    runAccess.allowed = false;
    runAccess.needsSignIn = true;
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    expect(result.current.runLocked).toBe(true);
    expect(result.current.runNeedsSignIn).toBe(true);
  });

  it('does not show a lock while the plan is still resolving', () => {
    runAccess.allowed = false;
    runAccess.pending = true;
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    expect(result.current.runLocked).toBe(false);
  });

  it('answers a server Pro refusal with the upgrade prompt', () => {
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    expect(
      result.current.handleDenial({ reason: 'pro', message: 'Running code is part of Pro.' }),
    ).toBe(true);
    expect(promptLockedAccess).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'plan', source: 'run-studio-pro' }),
    );
  });

  it('drops the empty-wallet notice once the plan stops metering', () => {
    const { result, rerender } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    act(() => {
      expect(result.current.allowRun('code_run', 'go')).toBe(false);
    });
    expect(result.current.denial?.reason).toBe('insufficient');
    expect(result.current.denial?.message).toBe('You are out of tokens for this month.');

    wallet.unlimited = true;
    rerender();

    expect(result.current.denial).toBeNull();
    expect(result.current.allowRun('code_run', 'go')).toBe(true);
  });

  it('names a leftover that cannot cover the run', () => {
    wallet.balance = 1;
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));
    act(() => {
      expect(result.current.allowRun('debug_trace', 'python')).toBe(false);
    });
    expect(result.current.denial?.message).toBe('1 token left cannot cover it.');
  });

  it('drops the notice when a refill covers the price', () => {
    const { result, rerender } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    act(() => {
      expect(result.current.allowRun('debug_trace', 'python')).toBe(false);
    });
    expect(result.current.denial?.cost).toBe(3);

    wallet.balance = 3;
    rerender();

    expect(result.current.denial).toBeNull();
  });

  it('does not debit a sandbox run while the plan could not be loaded', () => {
    wallet.balance = 100;
    billing.meError = true;
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));
    expect(result.current.planUnconfirmed).toBe(true);
    expect(result.current.allowRun('code_run', 'go')).toBe(false);
    expect(result.current.denial).toBeNull();
    expect(result.current.allowRun('code_run', 'javascript')).toBe(true);
  });

  it('does not debit a sandbox run while the plan has not loaded', () => {
    wallet.balance = 100;
    billing.includeMe = true;
    billing.me = null;
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));
    expect(result.current.planPending).toBe(true);
    expect(result.current.allowRun('code_run', 'go')).toBe(false);
    expect(result.current.denial).toBeNull();
    expect(result.current.allowRun('code_run', 'javascript')).toBe(true);
  });

  it('does not start a run while a signed-in wallet is still loading', () => {
    wallet.available = false;
    wallet.ready = false;
    wallet.loading = true;
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));
    expect(result.current.allowRun('code_run', 'go')).toBe(false);
    expect(result.current.denial).toBeNull();
    expect(result.current.walletPending).toBe(true);
    expect(result.current.allowRun('code_run', 'javascript')).toBe(true);
  });

  it('lets the server decide after an expired wallet could not be refreshed', () => {
    wallet.available = false;
    wallet.ready = false;
    wallet.errored = true;
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    expect(result.current.allowRun('code_run', 'go')).toBe(true);
    expect(result.current.denial).toBeNull();
  });

  it('keeps browser execution available when the hosted allowance is unreadable', () => {
    prices.run = null;
    prices.debug = null;
    // useCodeRunAccess lets an unreadable allowance through for debug traces, so
    // a Free member in this state still reads debugAllowed: true.
    runAccess.debugAllowed = true;
    runAccess.allowanceMetered = true;
    runAccess.quota = { ...runAccess.quota, ready: false, errored: true };
    const { result, rerender } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    act(() => {
      expect(result.current.allowRun('code_run', 'javascript')).toBe(true);
    });
    expect(result.current.denial).toBeNull();
    expect(result.current.allowRun('code_run', 'go')).toBe(true);

    runAccess.quota = { ...runAccess.quota, ready: true, errored: false };
    rerender();
    expect(result.current.denial).toBeNull();
    expect(result.current.allowRun('code_run', 'javascript')).toBe(true);
  });

  it('keeps entitled browser execution available during a quota read failure', () => {
    prices.run = null;
    prices.debug = null;
    runAccess.debugAllowed = true;
    runAccess.quota = { ...runAccess.quota, ready: false, errored: true };
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    expect(result.current.allowRun('code_run', 'javascript')).toBe(true);
    expect(result.current.denial).toBeNull();
  });

  it('opens free sandbox runs and traces while billing is unavailable', () => {
    prices.run = null;
    prices.debug = null;
    wallet.available = false;
    wallet.identityResolved = false;
    billing.meError = true;
    const { result } = renderHook(() => useRunMeter('the Run stage', 'run-studio'));

    expect(result.current.planUnconfirmed).toBe(false);
    expect(result.current.planPending).toBe(false);
    expect(result.current.walletPending).toBe(false);
    expect(result.current.runCost).toBeNull();
    expect(result.current.debugCost).toBeNull();
    expect(result.current.allowRun('code_run', 'go')).toBe(true);
    expect(result.current.allowRun('debug_trace', 'python')).toBe(true);
  });
});

describe('RunWalletPendingNotice', () => {
  it('re-reads billing when a sandbox run is held because the plan could not be loaded', () => {
    billing.refresh.mockClear();
    render(<RunWalletPendingNotice message={RUN_PLAN_UNCONFIRMED} />);
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(billing.refresh).toHaveBeenCalledOnce();
  });

  it('leaves a wallet that is still loading without a second billing read', () => {
    render(<RunWalletPendingNotice />);
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
  });
});

describe('outOfTokensUpgradeLede', () => {
  it('keeps the plan sentence when a run still costs one token', () => {
    expect(outOfTokensUpgradeLede('Running code', 1)).toBe(
      'Pro stops the counting: run and trace your code as much as you like, with no monthly token budget.',
    );
  });

  it('quotes the server price when a run costs more than one token', () => {
    expect(outOfTokensUpgradeLede('A debug trace', 4)).toBe(
      'A debug trace costs 4 tokens, and your allowance is spent. Pro stops the counting: run and trace your code as much as you like, with no monthly token budget.',
    );
  });

  it('names a leftover that cannot cover the price', () => {
    expect(outOfTokensUpgradeLede('A debug trace', 4, 1)).toBe(
      'A debug trace costs 4 tokens, and 1 token left cannot cover it. Pro stops the counting: run and trace your code as much as you like, with no monthly token budget.',
    );
  });
});

describe('OutOfTokensNotice', () => {
  it('shows an unreadable allowance without offering a purchase', () => {
    render(
      <OutOfTokensNotice
        denial={{ reason: 'unavailable', message: 'Allowance could not be checked.' }}
        label="Running code"
        feature="code_run"
        source="lesson"
        onDismiss={() => undefined}
      />,
    );

    expect(screen.getByTestId('run-allowance-unavailable').textContent).toContain(
      'Allowance could not be checked.',
    );
    expect(screen.queryByTestId('run-out-of-tokens')).toBeNull();
  });

  it('shows an account change without offering an upgrade', () => {
    render(
      <OutOfTokensNotice
        denial={{ reason: 'account_changed', message: 'Account changed. Try again.' }}
        label="Running code"
        feature="code_run"
        source="lesson"
        onDismiss={() => undefined}
      />,
    );

    expect(screen.getByTestId('run-account-changed').textContent).toContain('Account changed');
    expect(screen.queryByTestId('run-out-of-tokens')).toBeNull();
  });

  it('says a leftover cannot cover the refused price', () => {
    render(
      <OutOfTokensNotice
        denial={{ reason: 'insufficient', message: 'refused', cost: 4, balance: 1 }}
        label="A debug trace"
        feature="debug_trace"
        source="lesson"
        onDismiss={() => undefined}
      />,
    );
    expect(screen.getByTestId('run-out-of-tokens').textContent).toContain(
      'A debug trace costs 4 tokens, and 1 token left cannot cover it.',
    );
    expect(screen.getByText('Not enough tokens')).toBeTruthy();
  });
});
