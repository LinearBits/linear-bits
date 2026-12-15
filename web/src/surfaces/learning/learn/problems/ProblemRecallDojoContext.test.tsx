/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

/**
 * A dojo session is its OWN purchase — `dojo_session`, keyed by game id, the
 * same key `useDojoTokenGate` reads behind the click. The chip therefore has to
 * quote that price rather than call the dojo part of a subscription: a learner
 * whose allowance already covers the session was being sold a plan they did not
 * need to buy.
 */
const access = vi.hoisted(() => ({
  state: 'locked' as 'open' | 'locked' | 'resolving',
  reason: 'plan' as 'plan' | 'sign-in',
  proOnly: false,
}));
const wallet = vi.hoisted(() => ({
  signedIn: true,
  unlimited: false,
  balance: 0,
  cost: 2 as number | null,
  known: true,
  errored: false,
}));
const billing = vi.hoisted(() => ({
  meError: false,
  includeMe: false,
  me: null as null,
  refresh: vi.fn(async () => undefined),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => {
    // Same object every render. A fresh one would rebuild the launch callback
    // and the context value, which the identity test treats as a change.
    if (!billing.includeMe) delete (billing as { me?: unknown }).me;
    return billing;
  },
}));

const prompts = vi.hoisted(() => ({
  promptLockedAccess: vi.fn(),
  reloadWallet: vi.fn(async () => undefined),
}));
const launches = vi.hoisted(() => ({ openArcade: vi.fn((_launch: unknown) => true) }));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({ useFeatureFlag: () => true }));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () =>
    access.state === 'locked'
      ? { state: 'locked', reason: access.reason, ...(access.proOnly ? { proOnly: true } : {}) }
      : { state: access.state },
}));

vi.mock('@/surfaces/learning/learn/premium/unlockPrompt', () => ({
  useUnlockPrompt: () => ({ planLabel: 'Pro' }),
}));

vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => prompts,
}));

vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    identityResolved: true,
    ready: true,
    loading: false,
    errored: wallet.errored,
    signedIn: wallet.signedIn,
    available: wallet.signedIn && wallet.known,
    unlimited: wallet.unlimited,
    balance: wallet.balance,
    allowance: 1000,
    cap: 3000,
    periodEnd: null,
    costOf: () => wallet.cost,
    canAfford: () => wallet.cost !== null && wallet.balance >= wallet.cost,
    isUnlocked: () => false,
    spend: async () => ({ ok: true }),
    refresh: async () => undefined,
    noteCharged: async () => undefined,
  }),
}));

vi.mock('@/store/dojo/openProblemArcadeDojo', () => ({
  openProblemArcadeDojo: (launch: unknown) => launches.openArcade(launch),
  problemArcadeGameIdForLaunch: () => 'problem-arcade:two-sum',
}));

vi.mock('@/store/dojo/dojoDialogStore', () => {
  const dialog = { open: false, mode: null, gameId: null };
  return {
    useDojoDialog: () => dialog,
    useDojoDialogSelector: <T,>(select: (state: typeof dialog) => T) => select(dialog),
  };
});

const progressSync = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useDojoProgressSync', () => ({ useDojoProgressSync: () => progressSync() }));

const { useProblemGameDojoLaunch, useProblemGameOnlyDojoLaunch } =
  await import('./ProblemRecallDojoContext');

const ITEM = { id: 'two-sum', pluginId: 'two-sum', title: 'Two Sum', difficulty: 'Easy' as const };

beforeEach(() => {
  Object.assign(access, { state: 'locked', reason: 'plan', proOnly: false });
  Object.assign(wallet, {
    signedIn: true,
    unlimited: false,
    balance: 0,
    cost: 2,
    known: true,
    errored: false,
  });
  prompts.promptLockedAccess.mockClear();
  prompts.reloadWallet.mockClear();
  billing.meError = false;
  billing.includeMe = false;
  billing.me = null;
  billing.refresh.mockClear();
  launches.openArcade.mockClear();
});

describe('locked dojo chip copy', () => {
  it('quotes the session price when the allowance covers it', () => {
    wallet.balance = 40;
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current.locked).toBe(true);
    expect(result.current.lockedHint).toBe('Opens this Game Dojo for 2 tokens — 40 left');
    expect(result.current.lockedHint).not.toMatch(/\bPro\b/);
  });

  it('spends against the game id the dojo gate reads', () => {
    wallet.balance = 40;
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));
    result.current.openGame();

    expect(prompts.promptLockedAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'token',
        source: 'locked-game-dojo',
        token: { action: 'dojo_session', targetKind: 'dojo', targetId: 'problem-arcade:two-sum' },
      }),
    );
    expect(launches.openArcade).not.toHaveBeenCalled();
  });

  it('asks an anonymous visitor for the free account first', () => {
    wallet.signedIn = false;
    access.reason = 'sign-in';
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current.lockedHint).toBe('Sign in free to open this Game Dojo');
    result.current.openGame();
    expect(prompts.promptLockedAccess).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'sign-in' }),
    );
  });

  it('waits for the wallet instead of pitching Pro', () => {
    wallet.known = false;
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current.lockedHint).toBe('Checking your tokens before this Game Dojo opens');
    expect(result.current.openGame()).toBe(false);
    expect(prompts.promptLockedAccess).not.toHaveBeenCalled();
    expect(prompts.reloadWallet).not.toHaveBeenCalled();
  });

  it('re-reads the wallet when a locked dojo is opened and the balance could not be read', () => {
    wallet.known = false;
    wallet.errored = true;
    prompts.reloadWallet.mockClear();
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current.openGame()).toBe(false);
    expect(prompts.reloadWallet).toHaveBeenCalledOnce();
    expect(prompts.promptLockedAccess).not.toHaveBeenCalled();
  });

  it('does not price a locked dojo while the plan has not loaded', () => {
    wallet.balance = 40;
    billing.includeMe = true;
    billing.me = null;
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current.lockedHint).toBe('Checking your plan before this Game Dojo opens');
    expect(result.current.openGame()).toBe(false);
    expect(prompts.promptLockedAccess).not.toHaveBeenCalled();
    expect(billing.refresh).not.toHaveBeenCalled();
  });

  it('checks the plan again when billing could not be read and the wallet has answered', () => {
    wallet.known = true;
    wallet.balance = 40;
    billing.meError = true;
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current.lockedHint).toBe(
      'We could not confirm your plan before this Game Dojo opens',
    );
    expect(result.current.openGame()).toBe(false);
    expect(billing.refresh).toHaveBeenCalledOnce();
    expect(prompts.reloadWallet).not.toHaveBeenCalled();
    expect(prompts.promptLockedAccess).not.toHaveBeenCalled();
  });

  it('pitches the plan without naming a token balance', () => {
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current.lockedHint).toBe('Pro opens this Game Dojo');
    result.current.openGame();
    expect(prompts.promptLockedAccess).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'plan' }),
    );
  });

  it('names no leftover when the wallet cannot cover the session price', () => {
    wallet.balance = 1;
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current.lockedHint).toBe('Pro opens this Game Dojo');
    expect(result.current.lockedHint).not.toMatch(/token|every Game Dojo/);
  });

  it('prompts Pro for a guest on a Medium/Hard problem', () => {
    Object.assign(access, { state: 'locked', reason: 'sign-in', proOnly: true });
    wallet.signedIn = false;
    wallet.known = false;
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current.lockedHint).toBe('Pro opens this Game Dojo');
    expect(result.current.openGame()).toBe(false);
    expect(prompts.promptLockedAccess).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'plan' }),
    );
  });
});

describe('open dojo launch', () => {
  it('opens the game straight away once the problem is open', () => {
    access.state = 'open';
    const { result } = renderHook(() => useProblemGameDojoLaunch(ITEM));

    expect(result.current).toMatchObject({ hasGame: true, canPlay: true, locked: false });
    expect(result.current.openGame()).toBe(true);
    expect(launches.openArcade).toHaveBeenCalledWith(
      expect.objectContaining({ pluginId: 'two-sum', title: 'Two Sum' }),
    );
    expect(prompts.promptLockedAccess).not.toHaveBeenCalled();
  });
});

describe('synced dojo progress', () => {
  it('pulls the account’s synced levels for every host, not only once a game opens', () => {
    progressSync.mockClear();
    renderHook(() => useProblemGameOnlyDojoLaunch(ITEM));
    expect(progressSync).toHaveBeenCalled();
  });
});

describe('dojo context value identity', () => {
  it('hands consumers the same value when a provider re-renders with nothing changed', () => {
    wallet.balance = 40;
    const { result, rerender } = renderHook(() => useProblemGameOnlyDojoLaunch(ITEM));
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
    expect(result.current.game).toBe(first.game);
    expect(result.current.game.openGame).toBe(first.game.openGame);
  });
});
