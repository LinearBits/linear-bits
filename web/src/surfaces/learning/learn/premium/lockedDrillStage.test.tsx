/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PracticeAccessContext, type CatalogItemAccessState } from './practiceAccess';
import { LockedDrillStage, type LockedDrillShape } from './lockedDrillStage';

const authState = vi.hoisted(() => ({ signedIn: false }));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    authState.signedIn
      ? { configured: true, loading: false, profile: { id: 'user-1' }, isAnonymous: false }
      : null,
}));
/**
 * The notice reads sign-in status and prices through the tokens layer now, so
 * the double is what decides which of the three asks it renders.
 */
const tokens = vi.hoisted(() => ({
  signedIn: true,
  unlimited: false,
  balance: 0,
  cost: 1 as number | null,
  unlocked: false,
}));
vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    identityResolved: true,
    ready: true,
    loading: false,
    errored: false,
    signedIn: tokens.signedIn,
    available: tokens.signedIn,
    unlimited: tokens.unlimited,
    balance: tokens.balance,
    allowance: 1000,
    cap: 3000,
    periodEnd: new Date('2026-10-01T00:00:00Z'),
    costOf: () => tokens.cost,
    canAfford: () => tokens.unlimited || (tokens.cost !== null && tokens.balance >= tokens.cost),
    isUnlocked: () => tokens.unlocked,
    spend: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: vi.fn() }));
vi.mock('@/platform/config/siteConfigContext', () => ({ useSiteConfig: () => ({ config: {} }) }));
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
  authState.signedIn = false;
  tokens.signedIn = true;
  tokens.unlimited = false;
  tokens.balance = 0;
  tokens.cost = 1;
  tokens.unlocked = false;
});

const PLAN_LOCK: CatalogItemAccessState = { state: 'locked', reason: 'plan', read: true };

function paint(shape: LockedDrillShape, drill = 'Run') {
  return render(
    <PracticeAccessContext.Provider value={PLAN_LOCK}>
      <LockedDrillStage drill={drill} shape={shape} />
    </PracticeAccessContext.Provider>,
  );
}

describe('LockedDrillStage', () => {
  it('names the withheld drill and paints its shape', () => {
    // Signed in with an empty wallet: the plan is the only ask left.
    paint('editor');
    expect(screen.getByTestId('locked-drill-stage').getAttribute('data-shape')).toBe('editor');
    expect(screen.getByText('Run is part of Pro')).toBeTruthy();
  });

  it('offers the spend, not the plan, to a viewer who can afford it', () => {
    // The target rides on the access state, which is how an affordance that is
    // told nothing about its problem can still offer that problem's unlock.
    tokens.balance = 12;
    render(
      <PracticeAccessContext.Provider
        value={{ state: 'locked', reason: 'plan', read: true, tokenTargetId: 'two-sum' }}
      >
        <LockedDrillStage drill="Run" shape="editor" />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.getByTestId('token-unlock-button')).toBeTruthy();
    expect(screen.queryByText('Run is part of Pro')).toBeNull();
  });

  it('gives each drill a distinguishable silhouette', () => {
    // The silhouette IS the pitch: a code editor has to read as a different
    // offer from a row of draggable blocks, or the viewer learns nothing about
    // what they would be buying.
    const shapes: LockedDrillShape[] = ['editor', 'typing', 'assemble', 'quiz', 'card'];
    const painted = shapes.map((shape) => {
      const view = paint(shape);
      const html = view.container.querySelector('.locked-drill-stage__shape')!.innerHTML;
      view.unmount();
      return html;
    });
    expect(new Set(painted).size).toBe(shapes.length);
  });

  it('hides the silhouette from assistive tech and from the pointer', () => {
    // The plate carries no information a screen reader could use and no control
    // worth reaching: to everything but the eye, this surface is the notice.
    paint('editor');
    const plate = screen
      .getByTestId('locked-drill-stage')
      .querySelector('.locked-drill-stage__shape')!;
    expect(plate.getAttribute('aria-hidden')).toBe('true');
    expect(plate.className).toContain('pointer-events-none');
  });

  it('paints geometry only, never text', () => {
    // The security property this component rests on. A preview of a locked
    // drill is safe to serve a viewer the server would refuse precisely because
    // there is no content in it — nothing authored, nothing to scrape, and no
    // prop through which the reference solution or answer key could arrive.
    paint('editor');
    const plate = screen
      .getByTestId('locked-drill-stage')
      .querySelector('.locked-drill-stage__shape')!;
    expect(plate.textContent).toBe('');
  });

  it('still asks the visitor for the free account rather than the plan', () => {
    tokens.signedIn = false;
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'sign-in', read: true }}>
        <LockedDrillStage drill="Type-along" shape="typing" />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.getByText('Type-along starts with a free account')).toBeTruthy();
  });

  it('draws nothing on an open surface', () => {
    // A silhouette with no notice on it is a panel of grey bars and no
    // explanation. Callers only mount this on a settled denial; this is the
    // backstop for the ones that forget.
    render(
      <PracticeAccessContext.Provider value={{ state: 'open' }}>
        <LockedDrillStage drill="Run" shape="editor" />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.queryByTestId('practice-locked-notice')).toBeNull();
  });
});
