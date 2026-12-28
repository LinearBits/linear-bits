/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

const platform = vi.hoisted(() => ({
  authRequest: vi.fn(),
  fetch: vi.fn(),
  setFetchAudience: vi.fn(),
}));

vi.mock('@/platform/api/platformClient', () => ({
  platformAuthRequest: platform.authRequest,
  platformFetch: platform.fetch,
  platformFetchResult: async (path: string, init?: RequestInit) => {
    const data = await platform.fetch(path, init);
    if (data == null && path === '/api/auth/me') return { ok: true, status: 204, data: null };
    if (data == null) return { ok: false, status: 0, error: 'empty' };
    return { ok: true, status: 200, data };
  },
  isPlatformConfigured: async () => true,
  setPlatformFetchAudience: platform.setFetchAudience,
  withUnsentSyncWriteStash: async <T,>(work: () => Promise<T>) => work(),
}));

vi.mock('@/lib/network/apiServer', () => ({
  apiServerHttpBase: () => 'https://api.linear.test',
}));
vi.mock('@/platform/api/profileApi', () => ({ updateProfile: vi.fn() }));
vi.mock('@/lib/network/useBackendStatus', () => ({
  useBackendStatus: () => ({
    health: 'ok',
    since: 0,
    failedProbes: 0,
    checking: false,
    lastError: null,
  }),
}));
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));
vi.mock('@/lib/analytics/engagement', () => ({ recordEngagement: vi.fn() }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  EntitlementsProvider: ({ children }: { children: ReactNode }) => children,
  useOptionalEntitlements: () => null,
}));

import { AuthProvider } from './AuthProvider';
import { useAuth } from '@/platform/session/authContext';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';
import { resetAccountCleanupGateForTests } from '@/hooks/accountCleanupGate';
import { useAccountSession } from '@/platform/session/useAccountSession';
import { queryClient } from '@/platform/api/query/queryClient';
import {
  currentAccountSession,
  resetAccountSessionForTests,
  subscribeAccountSession,
} from '@/lib/session/accountSession';

const accountA = {
  id: 'profile-1',
  is_anonymous: false,
  display_name: 'Sam',
  avatar_seed: 'sam',
  personal_room_code: 'ROOM1',
  is_admin: false,
};
const accountB = { ...accountA, id: 'profile-2', display_name: 'Ada' };
const guest = { ...accountA, id: 'guest-1', is_anonymous: true, display_name: 'Guest' };

type Me = typeof accountA & { plan_id?: string };

/** Every render's `departures:identity`, as one committed screen would see them. */
const renders: string[] = [];

function Screen() {
  const [draft, setDraft] = useState('');
  return (
    <input aria-label="draft" value={draft} onChange={(event) => setDraft(event.target.value)} />
  );
}

function Probe() {
  const auth = useAuth();
  const { departureCount } = useAccountSession();
  renders.push(`${departureCount}:${auth.isAnonymous ? 'guest' : 'user'}:${auth.userId ?? ''}`);
  return (
    <>
      <output data-testid="user">{auth.userId ?? ''}</output>
      <output data-testid="loading">{auth.loading ? 'yes' : 'no'}</output>
      <output data-testid="identity-epoch">{auth.identityEpoch}</output>
      <Screen key={departureCount} />
      <button tabIndex={0} type="button" onClick={() => void auth.refreshProfile()}>
        refresh profile
      </button>
      <button tabIndex={0} type="button" onClick={() => void auth.signInPassword('sam', 'secret')}>
        password login
      </button>
      <button tabIndex={0} type="button" onClick={() => void auth.ensureSignedIn()}>
        ensure guest
      </button>
      <button tabIndex={0} type="button" onClick={() => void auth.signOut()}>
        sign out
      </button>
    </>
  );
}

function draft(): HTMLInputElement {
  return screen.getByLabelText('draft') as HTMLInputElement;
}

describe('AuthProvider account session', () => {
  let currentMe: Me | null;
  let loginAs: Me;

  beforeEach(() => {
    vi.clearAllMocks();
    renders.length = 0;
    currentMe = null;
    loginAs = accountA;
    localStorage.clear();
    sessionStorage.clear();
    resetAccountCleanupGateForTests();
    resetAccountSessionForTests();
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') return Promise.resolve({});
      if (path === '/api/auth/me') return Promise.resolve(currentMe);
      if (path === '/api/auth/guest') {
        currentMe = guest;
        return Promise.resolve({ profile_id: guest.id, profile: guest });
      }
      if (path === '/api/auth/logout') {
        currentMe = null;
        return Promise.resolve({ ok: true });
      }
      return Promise.resolve(null);
    });
    platform.authRequest.mockImplementation(() => {
      currentMe = loginAs;
      return Promise.resolve({ ok: true, data: { profile_id: loginAs.id, profile: loginAs } });
    });
    window.history.replaceState({}, '', '/learn');
  });

  afterEach(() => {
    cleanup();
  });

  async function boot(me: Me | null) {
    currentMe = me;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('no'));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(me?.id ?? ''));
  }

  it('adopts the cold-boot account without counting a departure', async () => {
    await boot(accountA);

    expect(currentAccountSession()).toMatchObject({
      identity: 'user:profile-1',
      accountId: 'profile-1',
      departureCount: 0,
    });
  });

  it('leaves a signed-out cold boot as nobody', async () => {
    await boot(null);

    expect(currentAccountSession()).toMatchObject({
      identity: 'anon',
      accountId: null,
      identityEpoch: 0,
      departureCount: 0,
    });
  });

  it('keeps guest work on screen when the guest signs in', async () => {
    await boot(null);
    fireEvent.click(screen.getByRole('button', { name: 'ensure guest' }));
    await waitFor(() => expect(currentAccountSession().identity).toBe('guest:guest-1'));
    fireEvent.change(draft(), { target: { value: 'guest draft' } });

    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    expect(currentAccountSession()).toMatchObject({ accountId: 'profile-1', departureCount: 0 });
    expect(draft().value).toBe('guest draft');
  });

  it('keeps the screen and the signal through a same-account refresh', async () => {
    await boot(accountA);
    const before = currentAccountSession();
    fireEvent.change(draft(), { target: { value: 'my draft' } });

    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    currentMe = { ...accountA, plan_id: 'pro' };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    // A new standing re-reads the query layer and keeps the identity epoch.
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');

    expect(currentAccountSession()).toBe(before);
    expect(before.signal.aborted).toBe(false);
    expect(draft().value).toBe('my draft');
  });

  it('keeps the screen when the same account signs in again or is re-verified', async () => {
    await boot(accountA);
    const before = currentAccountSession();
    fireEvent.change(draft(), { target: { value: 'my draft' } });

    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1));
    publishSessionUnauthorized('/api/learning/progress');
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');

    expect(currentAccountSession()).toBe(before);
    expect(draft().value).toBe('my draft');
  });

  it('resets the screen and aborts the signal on sign-out', async () => {
    await boot(accountA);
    const forA = currentAccountSession().signal;
    fireEvent.change(draft(), { target: { value: 'account A draft' } });

    fireEvent.click(screen.getByRole('button', { name: 'sign out' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));

    expect(currentAccountSession()).toMatchObject({
      identity: 'anon',
      accountId: null,
      departureCount: 1,
    });
    expect(forA.aborted).toBe(true);
    expect(draft().value).toBe('');
  });

  it('resets the screen when another account replaces the signed-in one', async () => {
    await boot(accountA);
    fireEvent.change(draft(), { target: { value: 'account A draft' } });

    currentMe = accountB;
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));

    expect(currentAccountSession()).toMatchObject({ accountId: 'profile-2', departureCount: 1 });
    expect(draft().value).toBe('');
  });

  it('resets the screen when the session is revoked', async () => {
    await boot(accountA);
    fireEvent.change(draft(), { target: { value: 'account A draft' } });

    currentMe = null;
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));

    expect(currentAccountSession()).toMatchObject({ accountId: null, departureCount: 1 });
    expect(draft().value).toBe('');
  });

  it('counts B -> sign-out -> B as one departure per leave', async () => {
    loginAs = accountB;
    await boot(accountB);

    fireEvent.click(screen.getByRole('button', { name: 'sign out' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));

    expect(currentAccountSession()).toMatchObject({ accountId: 'profile-2', departureCount: 1 });
  });

  it('sets the transport audience before subscribers hear of the new identity', async () => {
    const audienceCallsAtPublish: number[] = [];
    await boot(null);
    const unsubscribe = subscribeAccountSession(() => {
      audienceCallsAtPublish.push(platform.setFetchAudience.mock.calls.length);
    });
    const before = platform.setFetchAudience.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    unsubscribe();

    expect(audienceCallsAtPublish).toEqual([before + 1]);
    expect(platform.setFetchAudience).toHaveBeenLastCalledWith('user:profile-1', {
      confirmsSpeculation: false,
      runtime: currentAppRuntime(),
    });
  });

  it('commits the departure and the new identity together', async () => {
    await boot(accountA);

    currentMe = accountB;
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));
    fireEvent.click(screen.getByRole('button', { name: 'sign out' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));

    const coherent = new Set(['0:guest:', '0:user:profile-1', '1:user:profile-2', '2:guest:']);
    expect(renders.filter((entry) => !coherent.has(entry))).toEqual([]);
    expect(renders.at(-1)).toBe('2:guest:');
  });
});
