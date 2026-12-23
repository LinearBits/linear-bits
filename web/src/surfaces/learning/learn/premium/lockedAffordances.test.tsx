/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { PremiumUpgradeContext } from '@/store/billing/premiumUpgradeContext';
import { PracticeAccessContext, type CatalogItemAccessState } from './practiceAccess';
import { LockedAffordance, LockedPlate, LockedRibbon, LockedSection } from './lockedAffordances';
import { LOCKED_CODE_GHOST_LINES, LockedCodePreview } from './lockedCodePreview';

const authState = vi.hoisted(() => ({ signedIn: false }));
const openAuthDialog = vi.hoisted(() => vi.fn());

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    authState.signedIn
      ? { configured: true, loading: false, profile: { id: 'user-1' }, isAnonymous: false }
      : null,
}));
/**
 * Every affordance reads sign-in status, price and balance through the tokens
 * layer, so this double is what decides which of the three asks it draws.
 */
const tokens = vi.hoisted(() => ({
  signedIn: false,
  unlimited: false,
  balance: 0,
  cost: 1 as number | null,
  unlocked: false,
  known: true,
  errored: false,
}));
const reloadTokens = vi.hoisted(() => vi.fn(async () => undefined));
const billing = vi.hoisted(() => ({
  meError: false,
  refresh: vi.fn(async () => undefined),
  includeMe: false,
  me: null as { plan_id: string } | null,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.includeMe
      ? { meError: billing.meError, refresh: billing.refresh, me: billing.me }
      : { meError: billing.meError, refresh: billing.refresh },
}));
const useTokens = vi.hoisted(() =>
  vi.fn(() => ({
    identityResolved: true,
    ready: true,
    loading: false,
    errored: tokens.errored,
    signedIn: tokens.signedIn,
    available: tokens.signedIn && tokens.known,
    unlimited: tokens.unlimited,
    balance: tokens.balance,
    allowance: 1000,
    cap: 3000,
    periodEnd: new Date('2026-10-01T00:00:00Z'),
    costOf: () => tokens.cost,
    canAfford: () => tokens.unlimited || (tokens.cost !== null && tokens.balance >= tokens.cost),
    isUnlocked: () => tokens.unlocked,
    spend: vi.fn(),
    refresh: () => reloadTokens(),
  })),
);
vi.mock('@/hooks/useTokens', () => ({ useTokens }));

vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: {} }),
}));
vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', () => ({
  useSessionIntegrity: () => ({ sessionExpired: false }),
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    catalog: [],
    loading: false,
    can: () => false,
    minPlan: () => 'pro' as const,
    ensureCatalog: vi.fn(),
  }),
}));
vi.mock('./premiumFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./premiumFeatures')>()),
  usePremiumFeature: () => ({ minPlan: 'pro', sessionExpired: false }),
}));
vi.mock('@/surfaces/commerce/billing/checkout/SessionExpiredNotice', () => ({
  SessionExpiredNotice: () => null,
}));
vi.mock('@/lib/navigation/scrollToBillingAnchor', () => ({ scrollToBillingAnchor: vi.fn() }));

afterEach(() => {
  openAuthDialog.mockReset();
  useTokens.mockClear();
  authState.signedIn = false;
  tokens.signedIn = false;
  tokens.unlimited = false;
  tokens.balance = 0;
  tokens.cost = 1;
  tokens.unlocked = false;
  tokens.known = true;
  tokens.errored = false;
  billing.meError = false;
  billing.includeMe = false;
  billing.me = null;
  billing.refresh.mockClear();
});

/** Signed in with an empty wallet — the state where the plan is the only ask. */
function outOfTokens(): void {
  authState.signedIn = true;
  tokens.signedIn = true;
  tokens.balance = 0;
}

/** Signed in with enough to open the problem this surface belongs to. */
function holdingTokens(): void {
  authState.signedIn = true;
  tokens.signedIn = true;
  tokens.balance = 12;
}

const PLAN_LOCK: CatalogItemAccessState = { state: 'locked', reason: 'plan', read: true };
const SIGN_IN_LOCK: CatalogItemAccessState = { state: 'locked', reason: 'sign-in', read: true };
/** A lock that names the problem a token would open — what the gate publishes. */
const TOKEN_LOCK: CatalogItemAccessState = {
  state: 'locked',
  reason: 'plan',
  read: true,
  tokenTargetId: 'two-sum',
};

function withAccess(access: CatalogItemAccessState, children: ReactNode, open?: () => void) {
  const tree = (
    <PracticeAccessContext.Provider value={access}>{children}</PracticeAccessContext.Provider>
  );
  return render(
    open ? (
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        {tree}
      </PremiumUpgradeContext.Provider>
    ) : (
      tree
    ),
  );
}

describe('LockedAffordance', () => {
  it('renders the real control so the visitor can see what they would get', () => {
    withAccess(
      PLAN_LOCK,
      <LockedAffordance label="Run">
        <button tabIndex={0} type="button">
          Run
        </button>
      </LockedAffordance>,
    );
    expect(screen.getByText('Run')).toBeTruthy();
    expect(screen.getByTestId('locked-affordance').getAttribute('data-reason')).toBe('plan');
  });

  it('never lets the wrapped handler fire', () => {
    outOfTokens();
    const run = vi.fn();
    const open = vi.fn();
    withAccess(
      PLAN_LOCK,
      <LockedAffordance label="Run">
        <button tabIndex={0} type="button" onClick={run}>
          Run
        </button>
      </LockedAffordance>,
      open,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run is part of Pro' }));
    expect(run).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ planId: 'pro', featureLabel: 'Run' }),
    );
  });

  it('quotes the server price on a spent control when a problem costs more than one token', () => {
    outOfTokens();
    tokens.cost = 4;
    withAccess(
      TOKEN_LOCK,
      <LockedAffordance label="Run">
        <button tabIndex={0} type="button">
          Run
        </button>
      </LockedAffordance>,
    );
    expect(
      screen.getByRole('button', {
        name: '4 tokens open this problem, and Run is part of Pro',
      }),
    ).toBeTruthy();
  });

  it('waits for the wallet instead of naming the plan', () => {
    outOfTokens();
    tokens.known = false;
    const open = vi.fn();
    withAccess(
      PLAN_LOCK,
      <LockedAffordance label="Run">
        <button tabIndex={0} type="button">
          Run
        </button>
      </LockedAffordance>,
      open,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Checking your tokens…' }));
    expect(open).not.toHaveBeenCalled();
  });

  it('re-reads the wallet when a locked control is clicked and the balance could not be read', () => {
    outOfTokens();
    tokens.known = false;
    tokens.errored = true;
    reloadTokens.mockClear();
    const open = vi.fn();
    withAccess(
      PLAN_LOCK,
      <LockedAffordance label="Run">
        <button tabIndex={0} type="button">
          Run
        </button>
      </LockedAffordance>,
      open,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run — token balance could not be read' }));
    expect(reloadTokens).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });

  it('sends a visitor to sign-in rather than pitching a plan', () => {
    withAccess(
      SIGN_IN_LOCK,
      <LockedAffordance label="Run">
        <button tabIndex={0} type="button">
          Run
        </button>
      </LockedAffordance>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run starts with a free account' }));
    expect(openAuthDialog).toHaveBeenCalledWith(expect.objectContaining({ tab: 'signup' }));
    expect(openAuthDialog.mock.calls[0]?.[0]).not.toHaveProperty('anchorRef');
  });

  it('labels the overlay with the spend when the viewer can afford it', () => {
    // The affordance is anonymous by design — it learns the price and the
    // target from the surrounding access state, never from its caller.
    holdingTokens();
    withAccess(
      TOKEN_LOCK,
      <LockedAffordance label="Run">
        <button tabIndex={0} type="button">
          Run
        </button>
      </LockedAffordance>,
    );
    expect(screen.getByRole('button', { name: 'Open Run for 1 token — 12 left' })).toBeTruthy();
    expect(screen.getByTestId('locked-affordance').getAttribute('data-ask')).toBe('token');
  });

  it('asks an anonymous visitor to sign in even where the surface blames the plan', () => {
    // An account is the free step. Pitching a subscription to someone who has
    // not signed in sells them past the thing that would have opened it.
    withAccess(
      PLAN_LOCK,
      <LockedAffordance label="Run">
        <button tabIndex={0} type="button">
          Run
        </button>
      </LockedAffordance>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run starts with a free account' }));
    expect(openAuthDialog).toHaveBeenCalledWith(expect.objectContaining({ tab: 'signup' }));
    expect(openAuthDialog.mock.calls[0]?.[0]).not.toHaveProperty('anchorRef');
  });

  it('gets out of the way when nothing is withheld', () => {
    const run = vi.fn();
    withAccess(
      { state: 'open' },
      <LockedAffordance label="Run">
        <button tabIndex={0} type="button" onClick={run}>
          Run
        </button>
      </LockedAffordance>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('locked-affordance')).toBeNull();
  });
});

describe('LockedSection', () => {
  it('names the withheld block without drawing its content', () => {
    outOfTokens();
    withAccess(
      PLAN_LOCK,
      <LockedSection title="Solutions" description="Every approach, line by line." />,
    );
    expect(screen.getByTestId('locked-section').getAttribute('data-title')).toBe('Solutions');
    expect(screen.getByText('Solutions')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unlock with Pro' })).toBeTruthy();
  });

  it('waits for the wallet instead of pitching the plan', () => {
    outOfTokens();
    tokens.known = false;
    withAccess(PLAN_LOCK, <LockedSection title="Solutions" />);
    expect(screen.getByRole('status').textContent).toContain('Checking your tokens');
    expect(screen.queryByRole('button', { name: 'Unlock with Pro' })).toBeNull();
  });

  // The CALLER decides a block is withheld, because the caller holds the
  // server's answer. A withheld block appears on pages that are otherwise fully
  // open — a scene past the per-problem allowance — and consulting the
  // surrounding surface would have rendered nothing there.
  it('still renders on an open surface, pitched at the viewer it has', () => {
    withAccess({ state: 'open' }, <LockedSection title="Scene 02" />);
    expect(screen.getByTestId('locked-section').getAttribute('data-reason')).toBe('sign-in');
    expect(screen.getByRole('button', { name: 'Sign in free' })).toBeTruthy();
  });

  it('asks a signed-in viewer for the plan instead of a second sign-in', () => {
    outOfTokens();
    withAccess({ state: 'open' }, <LockedSection title="Scene 02" />);
    expect(screen.getByRole('button', { name: 'Unlock with Pro' })).toBeTruthy();
  });

  // The block belongs to a problem, and the problem's token opens all of it —
  // charging per block would be paying twice for one purchase.
  it('sells the whole problem, not the block, when a token would open it', () => {
    holdingTokens();
    withAccess(TOKEN_LOCK, <LockedSection title="Solutions" />);
    expect(screen.getByTestId('token-unlock-button').textContent).toContain(
      'Open this problem for 1 token',
    );
    expect(screen.queryByRole('button', { name: 'Unlock with Pro' })).toBeNull();
  });

  it('quotes the server price once the allowance is spent and a problem costs more than one token', () => {
    outOfTokens();
    tokens.cost = 4;
    withAccess(TOKEN_LOCK, <LockedSection title="Solutions" />);
    expect(
      screen.getByText('4 tokens open a whole problem, and your allowance is spent.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unlock with Pro' })).toBeTruthy();
  });

  it('names a leftover that cannot cover the problem price', () => {
    outOfTokens();
    tokens.balance = 1;
    tokens.cost = 4;
    withAccess(TOKEN_LOCK, <LockedSection title="Solutions" />);
    expect(
      screen.getByText('4 tokens open a whole problem, and 1 token left cannot cover it.'),
    ).toBeTruthy();
    expect(screen.queryByText(/allowance is spent/)).toBeNull();
  });
});

describe('LockedCodePreview', () => {
  it('draws generic code behind the lock and hides it from assistive tech', () => {
    withAccess(
      SIGN_IN_LOCK,
      <LockedCodePreview
        title="Solution code"
        description="The reference solution and type-along."
      />,
    );
    const preview = screen.getByTestId('locked-code-preview');
    const ghost = preview.querySelector('.locked-code-preview__ghost');
    expect(ghost?.getAttribute('aria-hidden')).toBe('true');
    expect(ghost?.textContent).toContain(LOCKED_CODE_GHOST_LINES[0]);
    expect(screen.getByTestId('locked-section').getAttribute('data-title')).toBe('Solution code');
    expect(screen.getByRole('button', { name: 'Sign in free' })).toBeTruthy();
    expect(screen.queryByRole('code')).toBeNull();
  });

  it('still sells the whole problem from the lock on the ghost', () => {
    holdingTokens();
    withAccess(TOKEN_LOCK, <LockedCodePreview title="Solution code" />);
    expect(screen.getByTestId('token-unlock-button').textContent).toContain(
      'Open this problem for 1 token',
    );
  });
});

describe('LockedPlate', () => {
  it('keeps the authored title so the reader knows what is missing', () => {
    outOfTokens();
    withAccess(PLAN_LOCK, <LockedPlate title="The collapsing rail" index={2} />);
    const plate = screen.getByTestId('locked-plate');
    expect(plate.textContent).toContain('The collapsing rail');
    expect(plate.getAttribute('aria-label')).toContain('Scene 2');
  });

  it('opens the prompt when the reader reaches for it', () => {
    outOfTokens();
    const open = vi.fn();
    withAccess(PLAN_LOCK, <LockedPlate title="The collapsing rail" />, open);
    fireEvent.click(screen.getByTestId('locked-plate'));
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ featureLabel: 'The collapsing rail' }),
    );
  });

  it('waits for the wallet instead of saying the plan opens the plate', () => {
    outOfTokens();
    tokens.known = false;
    const open = vi.fn();
    withAccess(PLAN_LOCK, <LockedPlate title="The collapsing rail" />, open);
    fireEvent.click(screen.getByTestId('locked-plate'));
    expect(screen.getByTestId('locked-plate').textContent).toContain('Checking your tokens');
    expect(open).not.toHaveBeenCalled();
  });

  it('re-reads the wallet when the plate is clicked and the balance could not be read', () => {
    outOfTokens();
    tokens.known = false;
    tokens.errored = true;
    reloadTokens.mockClear();
    const open = vi.fn();
    withAccess(PLAN_LOCK, <LockedPlate title="The collapsing rail" />, open);
    fireEvent.click(screen.getByTestId('locked-plate'));
    expect(reloadTokens).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });

  it('opens one wallet subscription per plate, not one for the prompt and one for the offer', () => {
    outOfTokens();
    withAccess(
      PLAN_LOCK,
      <>
        <LockedPlate title="The collapsing rail" index={1} />
        <LockedPlate title="The second pass" index={2} />
        <LockedPlate title="The final sweep" index={3} />
      </>,
    );
    expect(screen.getAllByTestId('locked-plate')).toHaveLength(3);
    // A read-tier page carries a dozen of these; each used to subscribe twice.
    expect(useTokens).toHaveBeenCalledTimes(3);
  });

  it('says the plate comes with the problem rather than pricing it alone', () => {
    holdingTokens();
    withAccess(TOKEN_LOCK, <LockedPlate title="The collapsing rail" />);
    expect(screen.getByTestId('locked-plate').textContent).toContain(
      '1 token opens this problem, “The collapsing rail” with it',
    );
  });

  it('does not show a token coin while the plan has not loaded', () => {
    holdingTokens();
    billing.includeMe = true;
    billing.me = null;
    const open = vi.fn();
    withAccess(TOKEN_LOCK, <LockedPlate title="The collapsing rail" />, open);
    const plate = screen.getByTestId('locked-plate');
    expect(plate.textContent).toContain('Checking your plan');
    expect(plate.querySelector('.lucide-coins')).toBeNull();
    expect(plate.textContent).not.toMatch(/token/i);
    fireEvent.click(plate);
    expect(open).not.toHaveBeenCalled();
  });

  it('quotes the server price once the allowance is spent and a problem costs more than one token', () => {
    outOfTokens();
    tokens.cost = 4;
    withAccess(TOKEN_LOCK, <LockedPlate title="The collapsing rail" />);
    expect(screen.getByTestId('locked-plate').textContent).toContain(
      '4 tokens open this problem, and Pro opens “The collapsing rail”',
    );
  });
});

describe('LockedRibbon', () => {
  it('tells a visitor that reading is free and what an account adds', () => {
    withAccess(SIGN_IN_LOCK, <LockedRibbon title="Two Sum" />);
    expect(screen.getByTestId('locked-ribbon').getAttribute('data-reason')).toBe('sign-in');
    expect(screen.getByText(/Reading “Two Sum” is free/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Sign in free/ }));
    expect(openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'signup', source: 'locked-ribbon' }),
    );
    expect(openAuthDialog.mock.calls[0]?.[0]).not.toHaveProperty('anchorRef');
  });

  it('waits on the plan before pitching Pro', () => {
    outOfTokens();
    billing.includeMe = true;
    billing.me = null;
    const open = vi.fn();
    withAccess(PLAN_LOCK, <LockedRibbon title="Two Sum" />, open);
    expect(screen.getByTestId('locked-ribbon').textContent).toContain('Checking your plan');
    expect(screen.queryByRole('button', { name: /Unlock with Pro/ })).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it('pitches the plan only once the allowance is spent', () => {
    outOfTokens();
    withAccess(PLAN_LOCK, <LockedRibbon title="Two Sum" />);
    expect(screen.getByRole('button', { name: /Unlock with Pro/ })).toBeTruthy();
  });

  it('quotes the server price once the allowance is spent and a problem costs more than one token', () => {
    outOfTokens();
    tokens.cost = 4;
    withAccess(TOKEN_LOCK, <LockedRibbon title="Two Sum" />);
    expect(
      screen.getByText(/4 tokens open a whole problem, and your allowance is spent/),
    ).toBeTruthy();
  });

  it('names a leftover that cannot cover the problem price', () => {
    outOfTokens();
    tokens.balance = 1;
    tokens.cost = 4;
    withAccess(TOKEN_LOCK, <LockedRibbon title="Two Sum" />);
    expect(screen.getByText(/1 token left cannot cover it/)).toBeTruthy();
    expect(screen.queryByText(/allowance is spent/)).toBeNull();
  });

  it('waits for the wallet instead of pitching the plan', () => {
    outOfTokens();
    tokens.known = false;
    withAccess(PLAN_LOCK, <LockedRibbon title="Two Sum" />);
    expect(screen.getByTestId('locked-ribbon').textContent).toContain('Checking your tokens');
    expect(screen.queryByRole('button', { name: /Unlock with Pro/ })).toBeNull();
  });

  it('retries the wallet instead of pitching Pro when the balance could not be read', () => {
    outOfTokens();
    tokens.known = false;
    tokens.errored = true;
    reloadTokens.mockClear();
    withAccess(PLAN_LOCK, <LockedRibbon title="Two Sum" />);
    expect(screen.getByTestId('locked-ribbon').textContent).toMatch(/could not be read/);
    expect(screen.queryByRole('button', { name: /Unlock with Pro/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloadTokens).toHaveBeenCalledOnce();
  });

  it('checks the plan again when billing could not be read and the wallet has answered', () => {
    holdingTokens();
    billing.meError = true;
    reloadTokens.mockClear();
    withAccess(PLAN_LOCK, <LockedRibbon title="Two Sum" />);
    expect(screen.getByTestId('locked-ribbon').textContent).toContain('Nothing was charged');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Unlock with Pro/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(billing.refresh).toHaveBeenCalledOnce();
    expect(reloadTokens).not.toHaveBeenCalled();
  });

  it('offers the spend to a member who still has tokens', () => {
    holdingTokens();
    withAccess(TOKEN_LOCK, <LockedRibbon title="Two Sum" />);
    expect(screen.getByTestId('token-unlock-button')).toBeTruthy();
    expect(screen.getByText(/1 token opens the rest of it/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Unlock with Pro/ })).toBeNull();
  });

  it('pitches Pro instead of free sign-in to a guest reading a Medium/Hard problem', () => {
    tokens.known = false;
    const proPreviewLock: CatalogItemAccessState = {
      state: 'locked',
      reason: 'sign-in',
      read: true,
      proOnly: true,
    };
    withAccess(
      proPreviewLock,
      <>
        <LockedRibbon title="Two Sum II" />
        <LockedSection title="Solutions" />
      </>,
    );
    expect(screen.queryByRole('button', { name: /Sign in free/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Unlock with Pro/ })).toHaveLength(2);
    expect(screen.getByTestId('locked-ribbon').getAttribute('data-ask')).toBe('plan');
    expect(screen.getByTestId('locked-section').getAttribute('data-reason')).toBe('plan');
  });
});
