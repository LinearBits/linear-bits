// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { rememberAutoUnlockConsent } from './autoUnlock';
import { setLiveCatalog } from '@/content/catalogStore';
import type { Catalog } from '@/content/catalog';
import type { Item, Topic } from '@/content/types';
import type { Profile } from '@linearbits/shared';

const premiumState = { allowed: false, resolved: true, sessionExpired: false };
const previewFailureState = vi.hoisted(() => ({ render: false }));
vi.mock('@/components/shared/surfaceSlots', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/shared/surfaceSlots')>();
  return {
    ...actual,
    CatalogItemScenePreviewSlot: () => {
      throw new Error('simulated rejected preview chunk');
    },
  };
});
vi.mock('./premiumFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./premiumFeatures')>();
  return {
    ...actual,
    usePremiumFeature: () => ({
      allowed: premiumState.allowed,
      loading: false,
      resolved: premiumState.resolved,
      minPlan: 'pro' as const,
      sessionExpired: premiumState.sessionExpired,
    }),
  };
});

const authState: {
  configured: boolean;
  loading?: boolean;
  authUnavailable?: boolean;
  isAnonymous: boolean;
  profile: Partial<Profile> | null;
} = { configured: true, isAnonymous: true, profile: null };
vi.mock('@/platform/session/authContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/session/authContext')>();
  return {
    ...actual,
    useAuthOptional: () => authState,
  };
});

vi.mock('@/shell/auth/ProductPlanGate', () => ({
  ProductPlanGate: ({
    title,
    lede,
    headingLevel,
    previewLabel,
    offerPlan = true,
    children,
  }: {
    title?: string;
    lede?: string;
    headingLevel?: string;
    previewLabel?: string;
    offerPlan?: boolean;
    children?: ReactNode;
  }) => (
    <div
      data-testid="plan-gate"
      data-heading-level={headingLevel}
      data-offer-plan={String(offerPlan)}
    >
      {title ?? 'gate'}
      {lede ? <p>{lede}</p> : null}
      {previewLabel ? <span data-testid="plan-gate-preview-label">{previewLabel}</span> : null}
      {children}
    </div>
  ),
}));

const freeSetState: {
  enabled: boolean;
  itemIds: string[];
  guestTasteCount: number;
  rules?: { difficulties?: string[]; courseIds?: string[]; courseTitles?: Record<string, string> };
} = {
  enabled: false,
  itemIds: [],
  guestTasteCount: 1,
};
vi.mock('@/hooks/useFreeSetConfig', () => ({
  useFreeSetConfig: () => freeSetState,
}));

// Content grants — token unlocks, individual purchases, admin grants — arrive
// on this map, which is what the gate consults for a per-problem unlock.
const contentGrants = vi.hoisted(() => ({
  keys: new Set<string>(),
  mounted: true,
  effectivePlanId: undefined as string | undefined,
  isAdmin: false,
  meError: false,
  refreshPlan: vi.fn(async () => undefined),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    contentGrants.mounted
      ? {
          hasContent: (kind: string, id: string) => contentGrants.keys.has(`${kind}:${id}`),
          effectivePlanId: contentGrants.effectivePlanId,
          isAdmin: contentGrants.isAdmin,
          me: { is_admin: contentGrants.isAdmin },
          meError: contentGrants.meError,
          refresh: contentGrants.refreshPlan,
        }
      : undefined,
}));

/**
 * The wall reads price, balance and sign-in status through the tokens layer.
 * Without a double the gate would reach for GET /api/learning/tokens, which the
 * shared setup rejects as an unexpected network request.
 */
const spend = vi.hoisted(() => vi.fn());
const reloadTokens = vi.hoisted(() => vi.fn(async () => undefined));
const tokens = vi.hoisted(() => ({
  signedIn: false,
  unlimited: false,
  balance: 0,
  cost: 1 as number | null,
  known: true,
  errored: false,
}));
vi.mock('@/hooks/useTokens', () => ({
  useTokensUnlimited: () => tokens.unlimited,
  useTokens: () => ({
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
    isUnlocked: (_kind: string, id: string) =>
      tokens.unlimited || contentGrants.keys.has(`problem:${id}`),
    spend,
    refresh: () => reloadTokens(),
  }),
}));

/**
 * The wallet's `unlimited` flag alone must not open paid content once a dead
 * session is found (item 8) — `useSessionIntegrity().trusted` gates it the
 * same way `usePremiumFeature` already gates its own `allowed`.
 */
const sessionIntegrityState = vi.hoisted(() => ({ trusted: true, sessionExpired: false }));
vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/commerce/billing/checkout/sessionIntegrity')>();
  return {
    ...actual,
    useSessionIntegrity: () => ({
      freshness: sessionIntegrityState.sessionExpired
        ? 'expired'
        : sessionIntegrityState.trusted
          ? 'fresh'
          : 'expired',
      sessionExpired: sessionIntegrityState.sessionExpired,
      revalidating: false,
      trusted: sessionIntegrityState.trusted,
      revalidate: vi.fn(),
    }),
  };
});

const flags = vi.hoisted(() => ({ tokenUnlocks: true }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return {
    ...actual,
    useFeatureFlag: (key: Parameters<typeof actual.useFeatureFlag>[0]) =>
      key === 'token_unlocks' ? flags.tokenUnlocks : actual.useFeatureFlag(key),
  };
});

vi.mock('./TokenWall', () => ({
  TokenWall: ({
    title,
    lede,
    target,
    notice,
  }: {
    title: string;
    lede?: string;
    target: { targetId: string };
    notice?: string;
  }) => (
    <div
      data-testid="token-wall"
      data-target={target.targetId}
      data-notice={notice ?? ''}
      data-lede={lede}
    >
      {title}
    </div>
  ),
}));

/**
 * The lock verdict comes from the catalog module, and today it force-opens
 * every problem for a signed-in viewer — so nothing it produces can reach the
 * gate's paid wall. These two tests are about what the GATE does once a walling
 * verdict arrives, so they hand it one directly.
 */
const lockVerdict = vi.hoisted(() => ({
  override: null as { locked: boolean; read: boolean; practice: boolean; reason: 'plan' } | null,
}));
vi.mock('@/content/catalogLock', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogLock')>();
  return {
    ...actual,
    catalogAccessVerdict: (...args: Parameters<typeof actual.catalogAccessVerdict>) =>
      lockVerdict.override ?? actual.catalogAccessVerdict(...args),
  };
});

vi.mock('@/shell/auth/ProductAuthGate', () => ({
  ProductAuthGate: ({
    title,
    lede,
    features,
    headingLevel,
    previewLabel,
    preview,
  }: {
    title?: string;
    lede?: string;
    features?: { label: string }[];
    headingLevel?: string;
    previewLabel?: string;
    preview?: ReactNode;
  }) => (
    <div data-testid="auth-gate" data-heading-level={headingLevel}>
      {title ?? 'gate'}
      {previewLabel ? <span data-testid="auth-gate-preview-label">{previewLabel}</span> : null}
      <p data-testid="auth-gate-lede">{lede}</p>
      <ul data-testid="auth-gate-perks">
        {(features ?? []).map((feature) => (
          <li key={feature.label}>{feature.label}</li>
        ))}
      </ul>
      {previewFailureState.render ? (
        <>
          <button tabIndex={0} type="button">
            Sign in free
          </button>
          {preview}
        </>
      ) : null}
    </div>
  ),
}));

import { CatalogItemGate, useIsPracticeBlocked, usePracticeAccess } from './CatalogItemGate';

/** Reports the practice access the gate published to its subtree. */
function AccessProbe() {
  const access = usePracticeAccess();
  return (
    <div data-testid="practice-access">
      {access.state === 'locked'
        ? `locked:${access.reason}${access.read ? ':read' : ''}`
        : access.state}
    </div>
  );
}

function BlockedProbe({ itemId }: { itemId: string }) {
  const blocked = useIsPracticeBlocked();
  return <span data-testid="blocked-verdict">{String(blocked(itemId))}</span>;
}

/**
 * A painted denial with no `access` — the only shape that still produces a
 * full-page wall on a problem now that the positional gate answers at the read
 * tier. Used by the wall tests below, which are about the wall itself.
 */
function paintedWall(reason: 'sign-in' | 'plan'): Partial<Item> {
  return reason === 'sign-in'
    ? {
        locked: true,
        unlock: { min_plan: 'free', required_entitlement: 'premium_content', requires_auth: true },
      }
    : { locked: true, unlock: { min_plan: 'pro' } };
}

function item(id: string, kind: Item['kind'], overrides: Partial<Item> = {}): Item {
  return {
    id,
    kind,
    title: id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'c1',
    topicId: 't1',
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: 'v1',
    ...overrides,
  };
}

function installCatalog(items: Item[], source: 'static' | 'api'): void {
  const topic: Topic = { id: 't1', title: 't1', courseId: 'c1', items };
  const byId = new Map(items.map((i) => [i.id, i]));
  const cat: Catalog = {
    courses: [],
    topics: [topic],
    items,
    requiredItems: items,
    firstItemId: items[0]?.id ?? '',
    getItem: (id) => byId.get(id),
    getTopic: () => topic,
    getCourse: () => undefined,
    breadcrumb: () => ({}),
    adjacent: () => ({ total: 0 }),
    curriculumAdjacent: () => ({ total: 0 }),
  };
  setLiveCatalog(cat, source);
}

/** Six problems: p1 free-rank, p2..p6 past the allotment. */
function sixProblems(overrides: (id: string) => Partial<Item> = () => ({})): Item[] {
  return ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => item(id, 'problem', overrides(id)));
}

function signIn(profile: Partial<Profile> = {}): void {
  authState.isAnonymous = false;
  authState.profile = { id: 'u1', is_anonymous: false, plan_id: 'free', ...profile };
  tokens.signedIn = true;
}

describe('CatalogItemGate', () => {
  beforeEach(() => {
    premiumState.allowed = false;
    premiumState.resolved = true;
    premiumState.sessionExpired = false;
    authState.configured = true;
    authState.loading = false;
    authState.authUnavailable = false;
    authState.isAnonymous = true;
    authState.profile = null;
    freeSetState.enabled = false;
    freeSetState.itemIds = [];
    freeSetState.guestTasteCount = 1;
    previewFailureState.render = false;
    contentGrants.keys.clear();
    contentGrants.mounted = true;
    contentGrants.effectivePlanId = undefined;
    contentGrants.isAdmin = false;
    contentGrants.meError = false;
    tokens.signedIn = false;
    tokens.unlimited = false;
    tokens.balance = 0;
    tokens.cost = 1;
    tokens.known = true;
    tokens.errored = false;
    spend.mockReset();
    reloadTokens.mockClear();
    spend.mockResolvedValue({ ok: true, alreadyUnlocked: false, unlimited: false, balance: 499 });
    localStorage.clear();
    lockVerdict.override = null;
    delete freeSetState.rules;
    sessionIntegrityState.trusted = true;
    sessionIntegrityState.sessionExpired = false;
    flags.tokenUnlocks = true;
  });

  describe('with a problem unlocked by tokens', () => {
    beforeEach(() => {
      signIn();
      freeSetState.enabled = true;
      freeSetState.itemIds = ['p1'];
    });

    it('opens a previously token-unlocked problem', () => {
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'static');
      contentGrants.keys.add('problem:plug-p4');

      render(
        <CatalogItemGate item={items[3]!}>
          <div data-testid="content" />
          <AccessProbe />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('practice-access').textContent).toBe('open');
      expect(screen.getByTestId('content')).toBeTruthy();
    });

    it('opens other problems without spending tokens', () => {
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'static');
      contentGrants.keys.add('problem:plug-p4');

      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
          <AccessProbe />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('practice-access').textContent).toBe('open');
    });

    // The unlock names the problem, so every placement of it opens — a
    // reference bank copy is the same purchase, not a second one.
    it('opens every placement of the same problem', () => {
      const shared = 'plug-shared';
      const items = [
        item('p1', 'problem', { pluginId: 'plug-p1' }),
        item('p2', 'problem', { pluginId: shared }),
        item('p3', 'problem', { pluginId: shared }),
      ];
      installCatalog(items, 'static');
      contentGrants.keys.add(`problem:${shared}`);

      for (const placement of [items[1]!, items[2]!]) {
        const { unmount } = render(
          <CatalogItemGate item={placement}>
            <AccessProbe />
          </CatalogItemGate>,
        );
        expect(screen.getByTestId('practice-access').textContent).toBe('open');
        unmount();
      }
    });

    it('opens signed-in practice without an entitlements provider', () => {
      contentGrants.mounted = false;
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'static');
      contentGrants.keys.add('problem:plug-p4');

      render(
        <CatalogItemGate item={items[3]!}>
          <AccessProbe />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('practice-access').textContent).toBe('open');
    });
  });

  describe('when a paid wall does reach the gate', () => {
    beforeEach(() => {
      signIn();
      lockVerdict.override = { locked: true, read: false, practice: false, reason: 'plan' };
    });

    it('offers the spend first, never the subscription, to a viewer who can pay it', () => {
      tokens.balance = 12;
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      const wall = screen.getByTestId('token-wall');
      expect(wall.getAttribute('data-target')).toBe('plug-p6');
      expect(wall.textContent).toBe('Open “p6” for 1 token');
      expect(wall.getAttribute('data-lede')).toContain('One token opens the whole problem');
      expect(screen.queryByTestId('plan-gate')).toBeNull();
    });

    it('quotes the server price on the token wall when a problem costs more than one token', () => {
      tokens.balance = 12;
      tokens.cost = 4;
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      const wall = screen.getByTestId('token-wall');
      expect(wall.textContent).toBe('Open “p6” for 4 tokens');
      expect(wall.getAttribute('data-lede')).toContain('4 tokens open the whole problem');
    });

    it('names the leftover when it cannot cover the problem price', () => {
      tokens.balance = 1;
      tokens.cost = 4;
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      expect(screen.queryByTestId('token-wall')).toBeNull();
      const gate = screen.getByTestId('plan-gate').textContent ?? '';
      expect(gate).toContain('“p6” needs Pro');
      expect(gate).not.toMatch(/token|allowance/i);
    });

    it('pitches the plan without naming a token balance once the wallet is empty', () => {
      tokens.balance = 0;
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      expect(screen.queryByTestId('token-wall')).toBeNull();
      const gate = screen.getByTestId('plan-gate').textContent ?? '';
      expect(gate).toContain('“p6” needs Pro');
      expect(gate).toContain('saves your learning to your account');
      expect(gate).not.toMatch(/out of tokens|allowance is spent|official solutions|memory room/);
    });

    it('shows the content to an unlimited plan rather than any wall at all', () => {
      tokens.unlimited = true;
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('content')).toBeTruthy();
      expect(screen.queryByTestId('token-wall')).toBeNull();
      expect(screen.queryByTestId('plan-gate')).toBeNull();
    });

    it('walls an unlimited plan once the session is no longer trusted', () => {
      // `unlimited` is cleared only on an identity change, not on a dead
      // session — without ANDing `integrity.trusted`, a lapsed cookie that has
      // not yet cleared the auth profile kept every item open regardless.
      tokens.unlimited = true;
      sessionIntegrityState.trusted = false;
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      expect(screen.queryByTestId('content')).toBeNull();
    });

    it('walls an unlimited plan when the session is expired inside the grace window', () => {
      tokens.unlimited = true;
      sessionIntegrityState.trusted = true;
      sessionIntegrityState.sessionExpired = true;
      const items = sixProblems((id) => ({ pluginId: `plug-${id}` }));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      expect(screen.queryByTestId('content')).toBeNull();
    });
  });

  describe('with a curated free set published', () => {
    beforeEach(() => {
      freeSetState.enabled = true;
      freeSetState.itemIds = ['p1', 'p3'];
      freeSetState.guestTasteCount = 1;
    });

    it('opens a curated problem for a signed-in free account', () => {
      signIn();
      const items = sixProblems();
      installCatalog(items, 'static');
      render(
        <CatalogItemGate item={items[2]!}>
          <div data-testid="content" />
          <AccessProbe />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('practice-access').textContent).toBe('open');
    });

    it('opens non-curated practice for a signed-in free account', () => {
      signIn();
      const items = sixProblems();
      installCatalog(items, 'static');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
          <AccessProbe />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('content')).toBeTruthy();
      expect(screen.getByTestId('practice-access').textContent).toBe('open');
      expect(screen.queryByTestId('locked-ribbon')).toBeNull();
      expect(screen.queryByTestId('plan-gate')).toBeNull();
    });

    it('opens every published static problem for a guest', () => {
      const items = sixProblems();
      installCatalog(items, 'static');
      const { unmount } = render(
        <CatalogItemGate item={items[0]!}>
          <AccessProbe />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('practice-access').textContent).toBe('open');
      unmount();
      render(
        <CatalogItemGate item={items[2]!}>
          <AccessProbe />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('practice-access').textContent).toBe('open');
      expect(screen.queryByTestId('locked-ribbon')).toBeNull();
    });

    it('still opens everything for premium_content holders', () => {
      premiumState.allowed = true;
      const items = sixProblems();
      installCatalog(items, 'static');
      render(
        <CatalogItemGate item={items[5]!}>
          <AccessProbe />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('practice-access').textContent).toBe('open');
    });
  });

  // The full-page guest wall survives the read tier, but its reach narrows to
  // denials the server did NOT answer at the read tier: a painted row with no
  // `access`, which is either authored intent or a stale snapshot.
  describe('the guest wall', () => {
    beforeEach(() => {
      authState.isAnonymous = true;
      authState.profile = null;
      freeSetState.enabled = true;
      freeSetState.itemIds = [];
      freeSetState.guestTasteCount = 0;
      // The fixture catalog nests everything under course `c1`, so a
      // whole-course rule on it is what makes p6 rule-free for a free account.
      freeSetState.rules = {
        difficulties: ['Easy'],
        courseIds: ['c1'],
        courseTitles: { c1: 'System Design' },
      };
    });

    it('names what a free account opens, not just this one problem', () => {
      // The account costs nothing and opens the whole problem; no token is
      // named, since learning content is not priced.
      const items = sixProblems((id) => (id === 'p6' ? paintedWall('sign-in') : {}));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div>body</div>
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('auth-gate')).toBeTruthy();
      expect(screen.getByTestId('auth-gate').textContent).toContain('Sign in free to open');
      expect(screen.getByTestId('auth-gate-lede').textContent).toContain(
        'Sign in free to open this problem whole',
      );
      const perks = screen.getByTestId('auth-gate-perks').textContent ?? '';
      expect(perks).toContain('The whole problem — Python solutions, scenes and its memory room');
      expect(perks).toContain('Pro saves your progress, notes and plans to your account');
      expect(perks).not.toMatch(/token/i);
      expect(perks).not.toContain('Pro adds code runs');
      expect(screen.queryByText('body')).toBeNull();
    });

    it('never promises a visitor free access to every problem', () => {
      // The old wall said "every problem at every difficulty" was what an
      // account bought. It buys an allowance, and problems cost out of it.
      const items = sixProblems((id) => (id === 'p6' ? paintedWall('sign-in') : {}));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div>body</div>
        </CatalogItemGate>,
      );
      const wall = screen.getByTestId('auth-gate').textContent ?? '';
      expect(wall).not.toContain('Every problem at every difficulty');
      expect(wall).not.toMatch(/free with an account/i);
    });

    it('offers all problems free when no category rule is published', () => {
      freeSetState.itemIds = ['p1'];
      delete freeSetState.rules;
      const items = sixProblems((id) => (id === 'p6' ? paintedWall('plan') : {}));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div>body</div>
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('auth-gate-perks').textContent).toContain(
        'The whole problem — Python solutions, scenes and its memory room',
      );
      expect(screen.queryByTestId('plan-gate')).toBeNull();
    });

    it('never names a chapter the catalog cannot title', () => {
      freeSetState.rules = {
        courseIds: ['c1', 'retired-course'],
        difficulties: ['Easy'],
        courseTitles: { c1: 'System Design' },
      };
      const items = sixProblems((id) => (id === 'p6' ? paintedWall('sign-in') : {}));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div>body</div>
        </CatalogItemGate>,
      );
      const perks = screen.getByTestId('auth-gate-perks').textContent ?? '';
      expect(perks).toContain('The whole problem — Python solutions, scenes and its memory room');
      expect(perks).not.toContain('retired-course');
    });

    it('asks a guest to sign in even when the catalog labelled the wall as a plan', () => {
      lockVerdict.override = { locked: true, read: false, practice: false, reason: 'plan' };
      const items = sixProblems();
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('auth-gate')).toBeTruthy();
      expect(screen.queryByTestId('plan-gate')).toBeNull();
      expect(screen.queryByTestId('content')).toBeNull();
    });
  });

  it('renders children for a free item on an API catalog', () => {
    const items = sixProblems();
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[0]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
  });

  it('trusts the API catalog for deep ranks when it carries no lock', () => {
    const items = sixProblems();
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
  });

  it('walls a painted requires_auth row behind sign-in', () => {
    const items = sixProblems((id) =>
      id === 'p6'
        ? {
            locked: true,
            unlock: {
              min_plan: 'free',
              required_entitlement: 'premium_content',
              requires_auth: true,
            },
          }
        : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
        <AccessProbe />
      </CatalogItemGate>,
    );
    expect(screen.queryByTestId('content')).toBeNull();
    expect(screen.getByTestId('auth-gate')).toBeTruthy();
    expect(screen.queryByTestId('plan-gate')).toBeNull();
  });

  // A legacy plan-labeled row without a Pro entitlement remains token-priced.
  it('offers a token for a legacy metered problem row', () => {
    signIn();
    tokens.balance = 12;
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.queryByTestId('content')).toBeNull();
    expect(screen.getByTestId('token-wall').getAttribute('data-target')).toBe('plug-p6');
    expect(screen.getByTestId('token-wall').getAttribute('data-notice')).toBe('');
  });

  it('sells the plan and never auto-spends while token_unlocks is off', () => {
    flags.tokenUnlocks = false;
    signIn();
    tokens.balance = 500;
    rememberAutoUnlockConsent('u1');
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(spend).not.toHaveBeenCalled();
    expect(screen.queryByTestId('content')).toBeNull();
    expect(screen.queryByTestId('token-wall')).toBeNull();
    expect(screen.getByTestId('plan-gate').getAttribute('data-offer-plan')).toBe('true');
  });

  it('does not spend a token while the plan could not be loaded', () => {
    signIn();
    tokens.balance = 500;
    contentGrants.meError = true;
    rememberAutoUnlockConsent('u1');
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(spend).not.toHaveBeenCalled();
    expect(screen.queryByTestId('token-wall')).toBeNull();
    expect(screen.getByTestId('plan-gate').getAttribute('data-offer-plan')).toBe('false');
    expect(screen.getByTestId('plan-gate').textContent).toContain('We could not confirm your plan');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('says an automatic spend failed instead of looking like a first ask', async () => {
    signIn();
    tokens.balance = 500;
    rememberAutoUnlockConsent('u1');
    spend.mockResolvedValue({ ok: false, reason: 'error', error: 'down' });
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('token-wall').getAttribute('data-notice')).toMatch(
        /Could not open this problem/,
      ),
    );
    expect(screen.queryByTestId('content')).toBeNull();
    expect(screen.queryByTestId('auth-gate')).toBeNull();
  });

  it('waits for the wallet instead of saying the balance could not be read', () => {
    signIn();
    tokens.balance = 0;
    tokens.known = false;
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('catalog-item-gate-wallet-pending').textContent).toContain(
      'Checking your tokens',
    );
    expect(screen.queryByText(/could not be opened/)).toBeNull();
    expect(screen.queryByText(/out of tokens/)).toBeNull();
  });

  it('explains an unread balance and does not sell a plan', () => {
    signIn();
    tokens.balance = 0;
    tokens.known = false;
    tokens.errored = true;
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    const gate = screen.getByTestId('plan-gate');
    expect(gate.textContent).toContain('could not be opened');
    expect(gate.textContent).toContain('Nothing was spent');
    expect(gate.textContent).not.toMatch(/Reload in a moment/);
    expect(gate.getAttribute('data-offer-plan')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloadTokens).toHaveBeenCalledOnce();
  });

  it('checks the plan again when billing could not be read and the wallet has answered', () => {
    signIn();
    tokens.balance = 900;
    tokens.known = true;
    contentGrants.meError = true;
    contentGrants.refreshPlan.mockClear();
    reloadTokens.mockClear();
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    const gate = screen.getByTestId('plan-gate');
    expect(gate.textContent).toContain('We could not confirm your plan');
    expect(gate.textContent).toContain('Nothing was charged');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(reloadTokens).not.toHaveBeenCalled();
  });

  it('opens a Pro row for a subscriber while billing could not be read', () => {
    signIn({ plan_id: 'pro', subscription_status: 'active' });
    tokens.unlimited = false;
    tokens.balance = 0;
    contentGrants.effectivePlanId = 'free';
    contentGrants.meError = true;
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
    expect(screen.queryByTestId('plan-gate')).toBeNull();
  });

  it('keeps a comp open while billing could not be re-read', () => {
    signIn({ plan_id: 'free' });
    tokens.unlimited = false;
    tokens.balance = 0;
    contentGrants.effectivePlanId = 'pro';
    contentGrants.meError = true;
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
    expect(screen.queryByTestId('plan-gate')).toBeNull();
  });

  it('opens a Pro row for a comp whose profile is still free', () => {
    signIn({ plan_id: 'free' });
    tokens.unlimited = false;
    tokens.balance = 0;
    contentGrants.effectivePlanId = 'pro';
    const items = sixProblems((id) =>
      id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
    expect(screen.queryByTestId('token-wall')).toBeNull();
  });

  // The production shape since the token economy: the server serves a member
  // a priced problem at the read tier. No verdict override here on purpose —
  // this is the path that, with the client opening every member's problem
  // early, rendered a stripped body as "the content service is unreachable"
  // instead of ever offering a token.
  it('reads a signed-in free account at the server’s read tier, with the plan ask', () => {
    signIn();
    const items = sixProblems((id) =>
      id === 'p6'
        ? {
            pluginId: 'plug-p6',
            locked: true,
            unlock: { min_plan: 'free', access: 'read', required_entitlement: 'premium_content' },
          }
        : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
        <AccessProbe />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
    expect(screen.getByTestId('practice-access').textContent).toBe('locked:plan:read');
    expect(screen.queryByTestId('token-wall')).toBeNull();
    expect(screen.queryByTestId('plan-gate')).toBeNull();
  });

  it('does not mount a game while its problem is readable but practice is locked', () => {
    signIn();
    tokens.balance = 10;
    const items = sixProblems((id) =>
      id === 'p6'
        ? {
            pluginId: 'plug-p6',
            locked: true,
            unlock: { min_plan: 'free', access: 'read', required_entitlement: 'premium_content' },
          }
        : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!} requirePractice>
        <div data-testid="game" />
      </CatalogItemGate>,
    );
    expect(screen.queryByTestId('game')).toBeNull();
    expect(screen.getByTestId('token-wall')).toBeTruthy();
    expect(spend).not.toHaveBeenCalled();
  });

  it('keeps a Pro problem game locked for Starter with unlimited tokens', () => {
    signIn({ plan_id: 'starter', subscription_status: 'active' });
    contentGrants.effectivePlanId = 'starter';
    tokens.unlimited = true;
    const items = sixProblems((id) =>
      id === 'p6'
        ? {
            pluginId: 'prep-arrays-two-sum',
            locked: true,
            unlock: { min_plan: 'pro', required_entitlement: 'premium_content', access: 'read' },
          }
        : {},
    );
    installCatalog(items, 'api');
    render(
      <>
        <BlockedProbe itemId={items[5]!.id} />
        <CatalogItemGate item={items[5]!} requirePractice>
          <div data-testid="game" />
        </CatalogItemGate>
      </>,
    );
    expect(screen.getByTestId('blocked-verdict').textContent).toBe('true');
    expect(screen.queryByTestId('game')).toBeNull();
    expect(screen.queryByTestId('token-wall')).toBeNull();
    expect(screen.getByTestId('plan-gate').textContent).toContain('requires Pro');
    expect(spend).not.toHaveBeenCalled();
  });

  it('shows a Pro sign-in wall before mounting a guest game', () => {
    const items = sixProblems((id) =>
      id === 'p6'
        ? {
            pluginId: 'prep-arrays-two-sum',
            locked: true,
            unlock: {
              min_plan: 'pro',
              required_entitlement: 'premium_content',
              access: 'read',
              requires_auth: true,
              preview: true,
            },
          }
        : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!} requirePractice>
        <div data-testid="game" />
      </CatalogItemGate>,
    );
    expect(screen.queryByTestId('game')).toBeNull();
    expect(screen.getByTestId('auth-gate').textContent).toContain('with Pro');
    expect(screen.getByTestId('auth-gate-lede').textContent).toContain('requires Pro');
    expect(screen.getByTestId('auth-gate').textContent).not.toMatch(
      /solutions, scenes and memory room|full practice/,
    );
    expect(screen.queryByTestId('token-wall')).toBeNull();
    expect(spend).not.toHaveBeenCalled();
  });

  it('opens guest practice past the old free allotment', () => {
    const items = sixProblems();
    installCatalog(items, 'static');
    render(
      <CatalogItemGate item={items[1]!}>
        <div data-testid="content" />
        <AccessProbe />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
    expect(screen.getByTestId('practice-access').textContent).toBe('open');
    expect(screen.queryByTestId('plan-gate')).toBeNull();
    expect(screen.queryByTestId('auth-gate')).toBeNull();
  });

  it('opens signed-in practice when curated configuration is unavailable', () => {
    signIn();
    const items = sixProblems();
    installCatalog(items, 'static');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
        <AccessProbe />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
    expect(screen.getByTestId('practice-access').textContent).toBe('open');
  });

  it('waits for billing on a locked problem while it is still resolving', () => {
    signIn();
    premiumState.resolved = false;
    const items = sixProblems(() => ({ locked: true, unlock: { min_plan: 'pro' } }));
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <AccessProbe />
      </CatalogItemGate>,
    );
    // Neither the content nor a wall: a subscriber's cold load must not flash
    // a pitch, and a free account must not flash the body.
    expect(screen.queryByTestId('practice-access')).toBeNull();
    expect(screen.getByTestId('catalog-item-gate-resolving')).toBeTruthy();
  });

  it('keeps the same child mounted when a preserved resolve finishes', () => {
    signIn();
    premiumState.resolved = false;
    premiumState.allowed = true;
    const items = sixProblems(() => ({ locked: true, unlock: { min_plan: 'pro' } }));
    installCatalog(items, 'api');
    const view = render(
      <CatalogItemGate item={items[5]!} preserveWhileResolving>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    const content = screen.getByTestId('content');
    expect(screen.queryByTestId('catalog-item-gate-resolving')).toBeNull();

    premiumState.resolved = true;
    view.rerender(
      <CatalogItemGate item={items[5]!} preserveWhileResolving>
        <div data-testid="content" />
      </CatalogItemGate>,
    );

    expect(screen.getByTestId('content')).toBe(content);
  });

  it.each(['loading', 'authUnavailable'] as const)(
    'opens public static content while auth is %s',
    (state) => {
      signIn();
      authState[state] = true;
      premiumState.resolved = false;
      const items = sixProblems();
      installCatalog(items, 'static');
      render(
        <CatalogItemGate item={items[5]!}>
          <AccessProbe />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('practice-access').textContent).toBe('open');
      expect(screen.queryByTestId('catalog-item-gate-resolving')).toBeNull();
    },
  );

  it('keeps the free allotment open for guests on a static catalog', () => {
    const items = sixProblems();
    installCatalog(items, 'static');
    render(
      <CatalogItemGate item={items[0]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
  });

  it('opens public static content in a provider-less surface', () => {
    authState.configured = false;
    authState.isAnonymous = false;
    authState.profile = { id: 'u1', is_anonymous: false };
    const items = sixProblems();
    installCatalog(items, 'static');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
        <AccessProbe />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('practice-access').textContent).toBe('open');
  });

  it('always opens for premium_content holders, even against a locked snapshot', () => {
    premiumState.allowed = true;
    const items = sixProblems((id) => (id === 'p6' ? { locked: true } : {}));
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
  });

  it('keeps an anonymous guest on the read-tier sign-in preview even when Free includes premium_content', () => {
    premiumState.allowed = true;
    authState.isAnonymous = true;
    authState.profile = null;
    const items = sixProblems((id) =>
      id === 'p6'
        ? {
            locked: true,
            unlock: {
              min_plan: 'free',
              requires_auth: true,
              preview: true,
              access: 'read',
            },
          }
        : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
        <AccessProbe />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
    expect(screen.getByTestId('locked-ribbon').textContent).toContain(
      'Sign in free to open the whole problem.',
    );
    expect(screen.getByTestId('practice-access').textContent).toBe('locked:sign-in:read');
  });

  it('tells a lapsed subscriber to sign back in rather than pitching them a plan', () => {
    premiumState.sessionExpired = true;
    const items = sixProblems((id) =>
      id === 'p6' ? { locked: true, unlock: { min_plan: 'pro' } } : {},
    );
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('auth-gate')).toBeTruthy();
    expect(screen.queryByTestId('plan-gate')).toBeNull();
  });

  it('shows the quiet placeholder while entitlements resolve', () => {
    premiumState.resolved = false;
    const items = sixProblems((id) => (id === 'p6' ? { locked: true } : {}));
    installCatalog(items, 'api');
    render(
      <CatalogItemGate item={items[5]!}>
        <div data-testid="content" />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('catalog-item-gate-resolving')).toBeTruthy();
    expect(screen.queryByTestId('content')).toBeNull();
    expect(screen.queryByTestId('plan-gate')).toBeNull();
    expect(screen.queryByTestId('auth-gate')).toBeNull();
  });

  it('keeps public static content open while entitlement resolves', () => {
    premiumState.resolved = false;
    const items = sixProblems();
    installCatalog(items, 'static');
    render(
      <CatalogItemGate item={items[1]!}>
        <div data-testid="content" />
        <AccessProbe />
      </CatalogItemGate>,
    );
    expect(screen.getByTestId('content')).toBeTruthy();
    expect(screen.queryByTestId('catalog-item-gate-resolving')).toBeNull();
  });

  describe('the scene beside the pitch', () => {
    it('shows the guest what the locked problem looks like', () => {
      const items = sixProblems((id) => (id === 'p6' ? paintedWall('sign-in') : {}));
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('auth-gate')).toBeTruthy();
      expect(screen.getByTestId('auth-gate-preview-label').textContent).toBe('A look inside “p6”');
    });

    it('keeps the gate CTA when the optional preview chunk is rejected', async () => {
      previewFailureState.render = true;
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const items = sixProblems((id) => (id === 'p6' ? paintedWall('sign-in') : {}));
      installCatalog(items, 'api');
      try {
        render(
          <CatalogItemGate item={items[5]!}>
            <div data-testid="content" />
          </CatalogItemGate>,
        );
        expect(await screen.findByText('Preview unavailable.')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Sign in free' })).toBeTruthy();
      } finally {
        consoleError.mockRestore();
      }
    });

    it('shows the problem’s own scene on a signed-in member’s empty-wallet wall', () => {
      signIn();
      tokens.balance = 0;
      const items = sixProblems((id) =>
        id === 'p6' ? { pluginId: 'plug-p6', locked: true, unlock: { min_plan: 'pro' } } : {},
      );
      installCatalog(items, 'api');
      render(
        <CatalogItemGate item={items[5]!}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      expect(screen.queryByTestId('content')).toBeNull();
      expect(screen.getByTestId('plan-gate-preview-label').textContent).toBe('A look inside “p6”');
    });

    it('leaves a walled reading alone — there is no problem scene to show', () => {
      signIn();
      const reading = item('r-locked', 'reading', {
        locked: true,
        unlock: { min_plan: 'pro' },
      });
      installCatalog([...sixProblems(), reading], 'api');
      render(
        <CatalogItemGate item={reading}>
          <div data-testid="content" />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId('plan-gate')).toBeTruthy();
      expect(screen.queryByTestId('plan-gate-preview-label')).toBeNull();
    });
  });

  it('never gates readings or quizzes positionally', () => {
    const items = [...sixProblems(), item('r-deep', 'reading'), item('z-deep', 'quiz')];
    installCatalog(items, 'static');
    for (const id of ['r-deep', 'z-deep']) {
      const { unmount } = render(
        <CatalogItemGate item={items.find((i) => i.id === id)!}>
          <div data-testid={`content-${id}`} />
        </CatalogItemGate>,
      );
      expect(screen.getByTestId(`content-${id}`)).toBeTruthy();
      unmount();
    }
  });
});
