/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { profileCanAccessModule } from '@linearbits/shared';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';

const platform = vi.hoisted(() => ({
  authRequest: vi.fn(),
  fetch: vi.fn(),
  configured: vi.fn(),
  setFetchAudience: vi.fn(),
  updateProfile: vi.fn(),
  withUnsentSyncWriteStash: vi.fn(async <T,>(work: () => Promise<T>) => work()),
  /** When set, `/api/auth/me` returns this transport failure instead of 204. */
  meTransportError: null as null | { status: number; error: string },
  guestTransportError: null as null | { status: number; error: string },
}));

const backendHealth = vi.hoisted(() => ({ current: 'ok' as 'ok' | 'down' | 'offline' }));

vi.mock('@/platform/api/platformClient', () => ({
  platformAuthRequest: platform.authRequest,
  platformFetch: platform.fetch,
  platformFetchResult: async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/me' && platform.meTransportError) {
      return {
        ok: false,
        status: platform.meTransportError.status,
        error: platform.meTransportError.error,
        data: null,
      };
    }
    if (path === '/api/auth/guest' && platform.guestTransportError) {
      return {
        ok: false,
        status: platform.guestTransportError.status,
        error: platform.guestTransportError.error,
        data: null,
      };
    }
    const data = await platform.fetch(path, init);
    if (data == null && path === '/api/auth/me') {
      // `/api/auth/me` answers 204 No Content for a missing or revoked session.
      return { ok: true, status: 204, data: null };
    }
    if (data == null) return { ok: false, status: 0, error: 'empty' };
    return { ok: true, status: 200, data };
  },
  isPlatformConfigured: platform.configured,
  setPlatformFetchAudience: platform.setFetchAudience,
  withUnsentSyncWriteStash: platform.withUnsentSyncWriteStash,
}));

vi.mock('@/lib/network/apiServer', () => ({
  apiServerHttpBase: () => 'https://api.linear.test',
}));

vi.mock('@/platform/api/profileApi', () => ({
  updateProfile: platform.updateProfile,
}));

const progressionAudience = vi.hoisted(() => ({ set: vi.fn() }));

vi.mock('@/platform/api/progression', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/api/progression')>();
  progressionAudience.set.mockImplementation(actual.setProgressionRequestAudience);
  return { ...actual, setProgressionRequestAudience: progressionAudience.set };
});

vi.mock('@/lib/network/useBackendStatus', () => ({
  useBackendStatus: () => ({
    health: backendHealth.current,
    since: 0,
    failedProbes: 0,
    checking: false,
    lastError: null,
  }),
}));

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));
vi.mock('@/lib/analytics/engagement', () => ({ recordEngagement: vi.fn() }));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  EntitlementsProvider: ({
    children,
    authVerified,
    onAccountMismatch,
  }: {
    children: ReactNode;
    authVerified?: boolean;
    onAccountMismatch?: () => void;
  }) => (
    <>
      <output data-testid="billing-auth-verified">{authVerified === false ? 'no' : 'yes'}</output>
      <button tabIndex={0} type="button" onClick={onAccountMismatch}>
        billing account mismatch
      </button>
      {children}
    </>
  ),
  useOptionalEntitlements: () => null,
}));

import { AuthProvider } from './AuthProvider';
import { useAuth } from '@/platform/session/authContext';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';
import { resetAccountSessionForTests } from '@/lib/session/accountSession';
import { queryClient } from '@/platform/api/query/queryClient';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  clearAccountOnlyBrowserState,
  registerAccountCleanup,
  resetAccountCleanupGateForTests,
} from '@/hooks/accountCleanupGate';

const signedInProfile = {
  id: 'profile-1',
  is_anonymous: false,
  display_name: 'Sam',
  avatar_seed: 'sam',
  personal_room_code: 'ROOM1',
  is_admin: false as boolean,
};

type TestProfile = typeof signedInProfile & {
  admin_role?: string;
  admin_modules?: Record<string, string>;
  plan_id?: string;
  impersonating?: boolean;
  impersonator_email?: string;
};

function Probe() {
  const auth = useAuth();
  const [profileError, setProfileError] = useState('');
  const [accountId, setAccountId] = useState('');
  const [signOutError, setSignOutError] = useState('');
  const [resetResult, setResetResult] = useState('');
  const [forgotResult, setForgotResult] = useState('');
  const [profileSwaps, setProfileSwaps] = useState(0);
  useEffect(() => {
    setProfileSwaps((count) => count + 1);
  }, [auth.profile]);
  return (
    <>
      <output data-testid="providers">{JSON.stringify(auth.providers)}</output>
      <output data-testid="profile-swaps">{profileSwaps}</output>
      <output data-testid="plan">{auth.profile?.plan_id ?? ''}</output>
      <output data-testid="configured">{auth.configured ? 'yes' : 'no'}</output>
      <output data-testid="auth-loading">{auth.loading ? 'yes' : 'no'}</output>
      <output data-testid="providers-loading">{auth.providersLoading ? 'yes' : 'no'}</output>
      <output data-testid="providers-error">{auth.providersError ? 'yes' : 'no'}</output>
      <output data-testid="user">{auth.userId ?? ''}</output>
      <output data-testid="is-anonymous">{auth.isAnonymous ? 'yes' : 'no'}</output>
      <output data-testid="identity-epoch">{auth.identityEpoch}</output>
      <output data-testid="auth-unavailable">{auth.authUnavailable ? 'yes' : 'no'}</output>
      <output data-testid="is-admin">{auth.profile?.is_admin ? 'yes' : 'no'}</output>
      <output data-testid="can-manage-users">
        {profileCanAccessModule(auth.profile, 'users', 'manage') ? 'yes' : 'no'}
      </output>
      <output data-testid="display-name">{auth.profile?.display_name ?? ''}</output>
      <output data-testid="callback-error">{auth.authCallbackError ?? ''}</output>
      <output data-testid="profile-error">{profileError}</output>
      <output data-testid="account-id">{accountId}</output>
      <output data-testid="sign-out-error">{signOutError}</output>
      <output data-testid="reset-result">{resetResult}</output>
      <output data-testid="forgot-result">{forgotResult}</output>
      <button tabIndex={0} type="button" onClick={() => void auth.refreshProfile()}>
        refresh profile
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() => {
          void auth.updateMyProfile({ display_name: 'Nope' }).then((res) => {
            setProfileError(res.error ?? '');
          });
        }}
      >
        rename
      </button>
      <button tabIndex={0} type="button" onClick={() => void auth.signInPassword('sam', 'secret')}>
        password login
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() =>
          void auth
            .forgotPassword('sam@example.com')
            .then((result) => setForgotResult(result.error ?? 'ok'))
        }
      >
        forgot password
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() => void auth.signUpEmail('sam@example.com', 'long-enough-password', 'Sam')}
      >
        password signup
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() =>
          void auth
            .resetPassword('reset-token', 'newpassword1')
            .then((result) => setResetResult(result.error ?? 'ok'))
        }
      >
        reset password
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() => void auth.startPhoneOtp('+15551234567', 'whatsapp')}
      >
        start phone
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() => void auth.verifyPhoneOtp('challenge-1', '123456')}
      >
        verify phone
      </button>
      <button tabIndex={0} type="button" onClick={() => void auth.ensureSignedIn()}>
        ensure guest
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() => void auth.signOut().then((result) => setSignOutError(result.error ?? ''))}
      >
        sign out
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() =>
          void auth.signOut({ force: true }).then((result) => setSignOutError(result.error ?? 'ok'))
        }
      >
        force sign out
      </button>
      <button tabIndex={0} type="button" onClick={() => auth.completeAccountClosure('profile-1')}>
        complete account closure
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() => {
          void auth.ensureSignedInAccount().then((id) => setAccountId(id ?? ''));
        }}
      >
        ensure account
      </button>
    </>
  );
}

describe('AuthProvider multi-provider auth', () => {
  let currentMe: TestProfile | null;

  let runtime: AppRuntime;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
  );
  const render = (ui: ReactElement) => rtlRender(ui, { wrapper });

  beforeEach(() => {
    runtime = createTestRuntime();
    vi.clearAllMocks();
    resetAccountSessionForTests();
    backendHealth.current = 'ok';
    currentMe = null;
    platform.meTransportError = null;
    platform.guestTransportError = null;
    localStorage.clear();
    resetAccountCleanupGateForTests(runtime);
    platform.configured.mockResolvedValue(true);
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') {
        return Promise.resolve({
          google: { enabled: true, start_url: '/api/auth/google/start' },
          github: { enabled: true, start_url: '/api/auth/github/start' },
          phone: { enabled: true, channels: ['sms', 'whatsapp'] },
        });
      }
      if (path === '/api/auth/me') return Promise.resolve(currentMe);
      return Promise.resolve(null);
    });
    platform.authRequest.mockImplementation((path: string) => {
      if (path === '/api/auth/otp/start') {
        return Promise.resolve({
          ok: true,
          data: { challenge_id: 'challenge-1', expires_in: 300 },
        });
      }
      currentMe = signedInProfile;
      return Promise.resolve({
        ok: true,
        data: { profile_id: signedInProfile.id, profile: signedInProfile },
      });
    });
    window.history.replaceState({}, '', '/learn?course=graphs#lesson');
    sessionStorage.clear();
  });

  it('loads capabilities and sends identifier and OTP contracts', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('providers').textContent).toContain('whatsapp'));

    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() =>
      expect(platform.authRequest).toHaveBeenCalledWith('/api/auth/login', {
        schema: expect.anything(),
        method: 'POST',
        body: JSON.stringify({ identifier: 'sam', password: 'secret' }),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'start phone' }));
    await waitFor(() =>
      expect(platform.authRequest).toHaveBeenCalledWith('/api/auth/otp/start', {
        schema: expect.anything(),
        method: 'POST',
        body: JSON.stringify({ phone: '+15551234567', channel: 'whatsapp' }),
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'verify phone' }));
    await waitFor(() =>
      expect(platform.authRequest).toHaveBeenCalledWith('/api/auth/otp/verify', {
        schema: expect.anything(),
        method: 'POST',
        body: JSON.stringify({ challenge_id: 'challenge-1', code: '123456' }),
      }),
    );
  });

  it('finishes password reset signed out after the API acknowledges the change', async () => {
    currentMe = signedInProfile;
    platform.authRequest.mockImplementation((path: string) => {
      if (path === '/api/auth/reset-password') {
        currentMe = null;
        return Promise.resolve({ ok: true, data: { ok: true } });
      }
      return Promise.resolve({ ok: false, error: 'unexpected-request' });
    });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'reset password' }));

    await waitFor(() => expect(screen.getByTestId('reset-result').textContent).toBe('ok'));
    expect(screen.getByTestId('user').textContent).toBe('');
    expect(screen.getByTestId('display-name').textContent).toBe('');
    expect(platform.authRequest).toHaveBeenCalledWith('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: 'reset-token', password: 'newpassword1' }),
    });
  });

  it('keeps a different signed-in account after resetting a password', async () => {
    currentMe = signedInProfile;
    platform.authRequest.mockResolvedValue({ ok: true, data: { ok: true } });
    const resetAccountData = vi.fn();
    registerAccountCleanup(resetAccountData, undefined, runtime);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    const identityEpoch = screen.getByTestId('identity-epoch').textContent;
    platform.fetch.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'reset password' }));

    await waitFor(() => expect(screen.getByTestId('reset-result').textContent).toBe('ok'));
    expect(screen.getByTestId('user').textContent).toBe('profile-1');
    expect(screen.getByTestId('display-name').textContent).toBe('Sam');
    expect(screen.getByTestId('identity-epoch').textContent).toBe(identityEpoch);
    expect(resetAccountData).not.toHaveBeenCalled();
    expect(platform.fetch).toHaveBeenCalledWith('/api/auth/me', { schema: expect.anything() });
  });

  it('keeps account identity unverified when reset succeeds during a session check outage', async () => {
    currentMe = signedInProfile;
    platform.authRequest.mockImplementation((path: string) => {
      if (path === '/api/auth/reset-password') {
        platform.meTransportError = { status: 503, error: 'unavailable' };
        return Promise.resolve({ ok: true, data: { ok: true } });
      }
      return Promise.resolve({ ok: false, error: 'unexpected-request' });
    });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'reset password' }));

    await waitFor(() => expect(screen.getByTestId('reset-result').textContent).toBe('ok'));
    expect(screen.getByTestId('user').textContent).toBe('profile-1');
    expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes');
  });

  it('checks the current session when sign-in completes during a pending password reset', async () => {
    let finishReset!: () => void;
    const resetRequest = new Promise<{ ok: true; data: { ok: true } }>((resolve) => {
      finishReset = () => {
        currentMe = null;
        resolve({ ok: true, data: { ok: true } });
      };
    });
    platform.authRequest.mockImplementation((path: string) => {
      if (path === '/api/auth/reset-password') return resetRequest;
      if (path === '/api/auth/login') {
        currentMe = signedInProfile;
        return Promise.resolve({
          ok: true,
          data: { profile_id: signedInProfile.id, profile: signedInProfile },
        });
      }
      return Promise.resolve({ ok: false, error: 'unexpected-request' });
    });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('auth-loading').textContent).toBe('no'));

    fireEvent.click(screen.getByRole('button', { name: 'reset password' }));
    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    finishReset();
    await waitFor(() => expect(screen.getByTestId('reset-result').textContent).toBe('ok'));
    expect(screen.getByTestId('user').textContent).toBe('');
  });

  it('requires an acknowledged password reset email request', async () => {
    let acknowledged = false;
    platform.authRequest.mockImplementation((path: string) =>
      path === '/api/auth/forgot-password'
        ? Promise.resolve({ ok: true, data: acknowledged ? { ok: true } : {} })
        : Promise.resolve({ ok: false, error: 'unexpected-request' }),
    );
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));

    fireEvent.click(screen.getByRole('button', { name: 'forgot password' }));
    await waitFor(() =>
      expect(screen.getByTestId('forgot-result').textContent).toBe('invalid-response'),
    );
    acknowledged = true;
    fireEvent.click(screen.getByRole('button', { name: 'forgot password' }));
    await waitFor(() => expect(screen.getByTestId('forgot-result').textContent).toBe('ok'));
  });

  it('creates a guest session with credentialed fetch (no auth:false)', async () => {
    const guestProfile = {
      id: 'guest-1',
      is_anonymous: true,
      display_name: 'Guest',
      avatar_seed: 'guest',
      personal_room_code: 'GUEST1',
    };
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') {
        return Promise.resolve({
          google: { enabled: false, start_url: '' },
          github: { enabled: false, start_url: '' },
          phone: { enabled: false, channels: [] },
        });
      }
      if (path === '/api/auth/me') return Promise.resolve(null);
      if (path === '/api/auth/guest') {
        return Promise.resolve({ profile_id: guestProfile.id, profile: guestProfile });
      }
      return Promise.resolve(null);
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));
    fireEvent.click(screen.getByRole('button', { name: 'ensure guest' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('guest-1'));
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');

    const guestCall = platform.fetch.mock.calls.find(([path]) => path === '/api/auth/guest');
    expect(guestCall?.[1]).toEqual({ method: 'POST', signal: expect.any(AbortSignal) });
    expect(guestCall?.[1]).not.toHaveProperty('auth');
  });

  it('adopts an account session returned by the guest endpoint', async () => {
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') return Promise.resolve({});
      if (path === '/api/auth/me') return Promise.resolve(null);
      if (path === '/api/auth/guest') {
        return Promise.resolve({ profile_id: signedInProfile.id, profile: signedInProfile });
      }
      return Promise.resolve(null);
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));
    fireEvent.click(screen.getByRole('button', { name: 'ensure guest' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    expect(screen.getByTestId('is-anonymous').textContent).toBe('no');
    expect(screen.getByTestId('display-name').textContent).toBe('Sam');
  });

  it('does not replace a newer sign-in with an older guest response', async () => {
    const guestProfile = {
      id: 'guest-1',
      is_anonymous: true,
      display_name: 'Guest',
      avatar_seed: 'guest',
      personal_room_code: 'GUEST1',
    };
    let finishGuest!: (value: object) => void;
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') return Promise.resolve({});
      if (path === '/api/auth/me') return Promise.resolve(currentMe);
      if (path === '/api/auth/guest') {
        return new Promise((resolve) => {
          finishGuest = resolve;
        });
      }
      return Promise.resolve(null);
    });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));

    fireEvent.click(screen.getByRole('button', { name: 'ensure guest' }));
    await waitFor(() =>
      expect(platform.fetch).toHaveBeenCalledWith(
        '/api/auth/guest',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    const guestCall = platform.fetch.mock.calls.find(([path]) => path === '/api/auth/guest');
    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    expect((guestCall?.[1] as RequestInit).signal?.aborted).toBe(true);
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    await act(async () => {
      finishGuest({ profile_id: guestProfile.id, profile: guestProfile });
    });

    expect(screen.getByTestId('user').textContent).toBe('profile-1');
    expect(screen.getByTestId('is-anonymous').textContent).toBe('no');
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
  });

  it('does not replace a newer sign-in with an older boot account read', async () => {
    const oldProfile = { ...signedInProfile, id: 'profile-2', display_name: 'Other' };
    currentMe = oldProfile;
    let finishBoot!: (value: object) => void;
    let meReads = 0;
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') return Promise.resolve({});
      if (path === '/api/auth/me') {
        meReads += 1;
        return meReads === 2
          ? new Promise((resolve) => {
              finishBoot = resolve;
            })
          : Promise.resolve(currentMe);
      }
      return Promise.resolve(null);
    });
    const view = render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));

    backendHealth.current = 'down';
    view.rerender(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    backendHealth.current = 'ok';
    view.rerender(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(meReads).toBe(2));

    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    await act(async () => finishBoot(oldProfile));

    expect(screen.getByTestId('user').textContent).toBe('profile-1');
    expect(screen.getByTestId('display-name').textContent).toBe('Sam');
  });

  it('drops a revoked session when /api/auth/me answers 204', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    // A revoked session answers 204 No Content — ok with an empty body. Treating
    // that as "nothing changed" kept the user rendering as signed in (and Pro).
    localStorage.setItem(STORAGE_KEYS.MEMORY_ROOM_NOTES, '{"two-sum":{"body":"private"}}');
    sessionStorage.setItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION, '{"planId":"pro"}');
    currentMe = null;
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    expect(screen.getByTestId('identity-epoch').textContent).toBe('2');
    expect(screen.getByTestId('auth-unavailable').textContent).toBe('no');
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ROOM_NOTES)).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION)).toBeNull();
  });

  it('stashes unsent writes when a revoked session clears local learner data', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    const stash = JSON.stringify([
      { path: '/api/notes', method: 'PUT', body: '{"notes":[]}', at: 1, owner: 'user:profile-1' },
    ]);
    localStorage.setItem(STORAGE_KEYS.PENDING_UNLOAD_FLUSHES, stash);
    localStorage.setItem(STORAGE_KEYS.MEMORY_ROOM_NOTES, '{"two-sum":{"body":"private"}}');
    platform.withUnsentSyncWriteStash.mockClear();

    currentMe = null;
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    expect(platform.withUnsentSyncWriteStash).toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ROOM_NOTES)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBe(stash);
  });

  it('removes a suspended account and its local learner data', async () => {
    currentMe = { ...signedInProfile, is_admin: true };
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('is-admin').textContent).toBe('yes'));
    localStorage.setItem(STORAGE_KEYS.MEMORY_ROOM_NOTES, '{"private":true}');

    platform.meTransportError = { status: 403, error: 'account suspended' };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    expect(screen.getByTestId('is-admin').textContent).toBe('no');
    expect(screen.getByTestId('auth-unavailable').textContent).toBe('no');
    expect(screen.getByTestId('callback-error').textContent).toBe('account suspended');
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ROOM_NOTES)).toBeNull();
  });

  it.each([
    ['another account', { ...signedInProfile, id: 'profile-2', display_name: 'Other' }],
    ['a guest', { ...signedInProfile, id: 'guest-2', is_anonymous: true }],
  ])('clears the previous account before adopting %s', async (_label, nextMe) => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    localStorage.setItem(STORAGE_KEYS.MEMORY_ROOM_NOTES, '{"private":"profile-1"}');
    localStorage.setItem(STORAGE_KEYS.LEARNING_EVENTS('profile-1'), '[{"private":"owner"}]');
    localStorage.setItem(STORAGE_KEYS.LEARNING_EVENTS('guest-1'), '[{"guest":"draft"}]');
    sessionStorage.setItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION, '{"planId":"pro"}');
    currentMe = nextMe;
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(nextMe.id));
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ROOM_NOTES)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('profile-1'))).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('guest-1'))).toBe(
      '[{"guest":"draft"}]',
    );
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PREMIUM_ACTION)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBe('1');
  });

  it('keeps guest work for an account sign-in', async () => {
    currentMe = { ...signedInProfile, id: 'guest-1', is_anonymous: true };
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('guest-1'));

    localStorage.setItem(STORAGE_KEYS.MEMORY_ROOM_NOTES, '{"guest":"draft"}');
    currentMe = signedInProfile;
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ROOM_NOTES)).toBe('{"guest":"draft"}');
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBeNull();
  });

  it('ignores an older account read after a newer identity has been adopted', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    let releaseOld!: (profile: typeof signedInProfile) => void;
    const oldRead = new Promise<typeof signedInProfile>((resolve) => {
      releaseOld = resolve;
    });
    let reads = 0;
    platform.fetch.mockImplementation((path: string) => {
      if (path !== '/api/auth/me') return Promise.resolve(null);
      reads += 1;
      return reads === 1
        ? oldRead
        : Promise.resolve({ ...signedInProfile, id: 'profile-2', display_name: 'Other' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));
    localStorage.setItem(STORAGE_KEYS.MEMORY_ROOM_NOTES, '{"private":"profile-2"}');
    await act(async () => releaseOld(signedInProfile));

    expect(reads).toBe(2);
    expect(screen.getByTestId('user').textContent).toBe('profile-2');
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ROOM_NOTES)).toBe('{"private":"profile-2"}');
  });

  it('flushes account writes before logout invalidates the session', async () => {
    currentMe = signedInProfile;
    let finishLogout!: (value: object) => void;
    const logout = new Promise<object>((resolve) => {
      finishLogout = resolve;
    });
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') {
        return Promise.resolve({
          google: { enabled: false, start_url: '' },
          github: { enabled: false, start_url: '' },
          phone: { enabled: false, channels: [] },
        });
      }
      if (path === '/api/auth/me') return Promise.resolve(currentMe);
      if (path === '/api/auth/logout') return logout;
      return Promise.resolve(null);
    });
    const reset = vi.fn();
    let finishFlush!: () => void;
    const flush = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finishFlush = () => resolve(true);
        }),
    );
    registerAccountCleanup(reset, flush, runtime);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'sign out' }));
    await waitFor(() => expect(flush).toHaveBeenCalledTimes(1));
    expect(reset).not.toHaveBeenCalled();
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
    expect(platform.fetch).not.toHaveBeenCalledWith('/api/auth/logout', expect.anything());

    finishFlush();
    await waitFor(() =>
      expect(platform.fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' }),
    );
    finishLogout({});
    await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('user').textContent).toBe('');
    expect(screen.getByTestId('identity-epoch').textContent).toBe('2');
  });

  it('does not log out a new account after the previous account flush completes', async () => {
    currentMe = signedInProfile;
    const read = platform.fetch.getMockImplementation()!;
    platform.fetch.mockImplementation((path: string, init?: RequestInit) =>
      path === '/api/auth/logout' ? Promise.resolve({}) : read(path, init),
    );
    let finishFlush!: () => void;
    const flush = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finishFlush = () => resolve(true);
        }),
    );
    registerAccountCleanup(vi.fn(), flush, runtime);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'sign out' }));
    await waitFor(() => expect(flush).toHaveBeenCalledTimes(1));
    const nextProfile = { ...signedInProfile, id: 'profile-2' };
    currentMe = nextProfile;
    platform.authRequest.mockResolvedValue({
      ok: true,
      data: { profile_id: nextProfile.id, profile: nextProfile },
    });
    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));

    await act(async () => finishFlush());
    expect(platform.fetch).not.toHaveBeenCalledWith('/api/auth/logout', expect.anything());
    expect(screen.getByTestId('user').textContent).toBe('profile-2');
  });

  it('does not clear a replacement sign-in after the previous logout responds', async () => {
    currentMe = signedInProfile;
    let finishLogout!: () => void;
    const logout = new Promise<object>((resolve) => {
      finishLogout = () => resolve({});
    });
    const read = platform.fetch.getMockImplementation()!;
    platform.fetch.mockImplementation((path: string, init?: RequestInit) =>
      path === '/api/auth/logout' ? logout : read(path, init),
    );
    const reset = vi.fn();
    registerAccountCleanup(reset, async () => true, runtime);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'sign out' }));
    await waitFor(() =>
      expect(platform.fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' }),
    );
    const nextProfile = { ...signedInProfile, id: 'profile-2' };
    currentMe = nextProfile;
    platform.authRequest.mockResolvedValue({
      ok: true,
      data: { profile_id: nextProfile.id, profile: nextProfile },
    });
    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));
    expect(reset).toHaveBeenCalledTimes(1);

    await act(async () => finishLogout());
    expect(screen.getByTestId('user').textContent).toBe('profile-2');
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('re-reads the account when the same account is definitively reverified', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('identity-epoch').textContent).toBe('1'));
    const audienceRotations = platform.setFetchAudience.mock.calls.length;
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    // A 401 mid-session means the cookie may have been replaced, so the
    // re-verify that follows re-reads the account's server state even when it
    // names the same account. The identity, and so its epoch, is unchanged.
    currentMe = { ...signedInProfile };
    publishSessionUnauthorized('/api/learning/progress');

    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
    expect(screen.getByTestId('user').textContent).toBe('profile-1');
    expect(platform.setFetchAudience).toHaveBeenCalledTimes(audienceRotations + 1);
  });

  it('re-asks /me when the identity moved while a re-verify was in flight', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    let answerStale!: () => void;
    const read = platform.fetch.getMockImplementation()!;
    let held = false;
    platform.fetch.mockImplementation((path: string, init?: RequestInit) => {
      if (path !== '/api/auth/me' || held) return read(path, init);
      held = true;
      return new Promise((resolve) => {
        answerStale = () => resolve(signedInProfile);
      });
    });
    publishSessionUnauthorized('/api/learning/progress');
    await waitFor(() => expect(held).toBe(true));

    const nextProfile = { ...signedInProfile, id: 'profile-2' };
    currentMe = nextProfile;
    platform.authRequest.mockResolvedValue({
      ok: true,
      data: { profile_id: nextProfile.id, profile: nextProfile },
    });
    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));

    // The server ended that session too; the stale answer must not end the re-verify.
    currentMe = null;
    await act(async () => answerStale());
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
  });

  it.each([
    ['a guest', { ...signedInProfile, id: 'guest-1', is_anonymous: true }],
    ['a signed-out visitor', null],
  ] as const)('does not re-read /me when %s hits a credentialed 401', async (_label, me) => {
    currentMe = me;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('identity-epoch').textContent).not.toBe(''));
    await waitFor(() =>
      expect(platform.fetch).toHaveBeenCalledWith('/api/auth/me', { schema: expect.anything() }),
    );
    const meReads = () =>
      platform.fetch.mock.calls.filter(([path]) => path === '/api/auth/me').length;
    const before = meReads();

    publishSessionUnauthorized('/api/learning/progress');
    publishSessionUnauthorized('/api/learning/progress');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(meReads()).toBe(before);
  });

  it('lets only the boot /me of an account adopt the signed-in-hint progression reads', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('identity-epoch').textContent).toBe('1'));
    expect(progressionAudience.set).toHaveBeenLastCalledWith(
      'user:profile-1',
      { confirmsSpeculation: true },
      runtime,
    );

    // A re-verify after a 401 may sit on a replaced cookie: never an adoption.
    publishSessionUnauthorized('/api/learning/progress');
    await waitFor(() =>
      expect(progressionAudience.set).toHaveBeenLastCalledWith(
        'user:profile-1',
        { confirmsSpeculation: false },
        runtime,
      ),
    );
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
  });

  it('does not let a guest boot adopt the signed-in-hint progression reads', async () => {
    currentMe = { ...signedInProfile, id: 'guest-1', is_anonymous: true };
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('guest-1'));
    expect(progressionAudience.set).toHaveBeenLastCalledWith(
      'guest:guest-1',
      { confirmsSpeculation: false },
      runtime,
    );
  });

  it('rechecks the latest session when identity changes during an in-flight recheck', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    let finishFirstRecheck!: (value: typeof signedInProfile) => void;
    const firstRecheck = new Promise<typeof signedInProfile>((resolve) => {
      finishFirstRecheck = resolve;
    });
    let rechecks = 0;
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/me') {
        rechecks += 1;
        return rechecks === 1 ? firstRecheck : Promise.resolve(currentMe);
      }
      return Promise.resolve(null);
    });

    publishSessionUnauthorized('/api/learning/progress');
    await waitFor(() => expect(rechecks).toBe(1));
    currentMe = { ...signedInProfile, id: 'profile-2' };
    publishSessionUnauthorized('/api/learning/progress');
    finishFirstRecheck(signedInProfile);

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));
    expect(rechecks).toBe(2);

    publishSessionUnauthorized('/api/auth/me');
    await act(async () => {});
    expect(rechecks).toBe(2);
  });

  it('does not clear a replacement sign-in after an old session cleanup finishes', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    let finishCleanup!: () => void;
    const prepare = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finishCleanup = () => resolve(true);
        }),
    );
    registerAccountCleanup(vi.fn(), prepare, runtime);
    currentMe = null;
    publishSessionUnauthorized('/api/learning/progress');
    await waitFor(() => expect(prepare).toHaveBeenCalledTimes(1));

    const nextProfile = { ...signedInProfile, id: 'profile-2' };
    currentMe = nextProfile;
    platform.authRequest.mockResolvedValue({
      ok: true,
      data: { profile_id: nextProfile.id, profile: nextProfile },
    });
    fireEvent.click(screen.getByRole('button', { name: 'password login' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));

    await act(async () => finishCleanup());
    expect(screen.getByTestId('user').textContent).toBe('profile-2');
  });

  it('refreshProfile with unchanged id and standing keeps identityEpoch and profile identity', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    // Let the sign-in's trailing commits land before taking the baseline.
    await act(async () => {});
    const swaps = Number(screen.getByTestId('profile-swaps').textContent);
    const audienceRotations = platform.setFetchAudience.mock.calls.length;
    const progressionRotations = progressionAudience.set.mock.calls.length;
    const meReads = () =>
      platform.fetch.mock.calls.filter(([path]) => path === '/api/auth/me').length;
    const readsBefore = meReads();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    // A billing poll re-reading the same account: nothing downstream should move.
    currentMe = { ...signedInProfile };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() => expect(meReads()).toBe(readsBefore + 1));
    await act(async () => {});
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
    expect(screen.getByTestId('profile-swaps').textContent).toBe(String(swaps));
    expect(platform.setFetchAudience).toHaveBeenCalledTimes(audienceRotations);
    expect(progressionAudience.set).toHaveBeenCalledTimes(progressionRotations);

    // A profile edit lands through the profile alone.
    currentMe = { ...signedInProfile, display_name: 'Samantha' };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() =>
      expect(screen.getByTestId('profile-swaps').textContent).toBe(String(swaps + 1)),
    );
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
    expect(platform.setFetchAudience).toHaveBeenCalledTimes(audienceRotations);
    expect(progressionAudience.set).toHaveBeenCalledTimes(progressionRotations);

    expect(invalidate).not.toHaveBeenCalled();

    // A plan change keeps the identity epoch and re-reads the query layer: a
    // gift claim or admin retry refreshes the profile without entitlements.
    currentMe = { ...signedInProfile, plan_id: 'pro' };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    // The swap counter is written by an effect, which can commit after the plan.
    await waitFor(() => {
      expect(screen.getByTestId('plan').textContent).toBe('pro');
      expect(screen.getByTestId('profile-swaps').textContent).toBe(String(swaps + 2));
    });
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(platform.setFetchAudience).toHaveBeenCalledTimes(audienceRotations + 1);
    expect(progressionAudience.set).toHaveBeenCalledTimes(progressionRotations + 1);

    // The same standing read again is still quiet.
    currentMe = { ...signedInProfile, plan_id: 'pro' };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() => expect(meReads()).toBe(readsBefore + 4));
    await act(async () => {});
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('profile-swaps').textContent).toBe(String(swaps + 2));
    expect(platform.setFetchAudience).toHaveBeenCalledTimes(audienceRotations + 1);
    expect(progressionAudience.set).toHaveBeenCalledTimes(progressionRotations + 1);
  });

  it('adopts the cookie account when billing reports an identity mismatch', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    currentMe = { ...signedInProfile, id: 'profile-2' };
    fireEvent.click(screen.getByRole('button', { name: 'billing account mismatch' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));
  });

  it('re-reads the account when role grants change on the same account', async () => {
    currentMe = { ...signedInProfile, admin_role: 'admin', admin_modules: { users: 'view' } };
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('identity-epoch').textContent).toBe('1'));
    expect(screen.getByTestId('can-manage-users').textContent).toBe('no');
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    currentMe = { ...signedInProfile, admin_role: 'admin', admin_modules: { users: 'manage' } };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() => expect(screen.getByTestId('can-manage-users').textContent).toBe('yes'));
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('re-reads the account when impersonation state changes on the same account', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('identity-epoch').textContent).toBe('1'));
    const audienceRotations = platform.setFetchAudience.mock.calls.length;
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    currentMe = {
      ...signedInProfile,
      impersonating: true,
      impersonator_email: 'operator@test.invalid',
    };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('identity-epoch').textContent).toBe('1');
    expect(platform.setFetchAudience).toHaveBeenCalledTimes(audienceRotations + 1);
  });

  it('keeps the session and local state when the pre-logout sync fails', async () => {
    currentMe = signedInProfile;
    const reset = vi.fn();
    registerAccountCleanup(reset, async () => false, runtime);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'sign out' }));

    await waitFor(() =>
      expect(screen.getByTestId('sign-out-error').textContent).toBe('sign-out-sync-failed'),
    );
    expect(platform.fetch).not.toHaveBeenCalledWith('/api/auth/logout', expect.anything());
    expect(reset).not.toHaveBeenCalled();
    expect(screen.getByTestId('user').textContent).toBe('profile-1');
  });

  it('signs out anyway when asked after the pre-logout sync failed', async () => {
    currentMe = signedInProfile;
    const reset = vi.fn();
    const prepare = vi.fn(async () => false);
    registerAccountCleanup(reset, prepare, runtime);
    const readMe = platform.fetch.getMockImplementation()!;
    platform.fetch.mockImplementation((path: string, init?: RequestInit) =>
      path === '/api/auth/logout' ? Promise.resolve({ ok: true }) : readMe(path, init),
    );
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'force sign out' }));

    await waitFor(() => expect(screen.getByTestId('sign-out-error').textContent).toBe('ok'));
    // The last flush runs once more with its writes stashed, so what it still
    // cannot deliver replays on this account's next sign-in.
    expect(platform.withUnsentSyncWriteStash).toHaveBeenCalledTimes(1);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(platform.fetch).toHaveBeenCalledWith('/api/auth/logout', expect.anything());
    expect(reset).toHaveBeenCalled();
  });

  it('keeps the stashed writes of a forced sign-out through the account cleanup', async () => {
    currentMe = signedInProfile;
    const stash = JSON.stringify([
      { path: '/api/notes', method: 'PUT', body: '{"notes":[]}', at: 1, owner: 'user:profile-1' },
    ]);
    registerAccountCleanup(
      (accountId, _deferred, keepUnsent) => clearAccountOnlyBrowserState(accountId, keepUnsent),
      async () => false,
      runtime,
    );
    const readMe = platform.fetch.getMockImplementation()!;
    platform.fetch.mockImplementation((path: string, init?: RequestInit) =>
      path === '/api/auth/logout' ? Promise.resolve({ ok: true }) : readMe(path, init),
    );
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    localStorage.setItem(STORAGE_KEYS.MEMORY_ROOM_NOTES, '{"two-sum":{"body":"private"}}');
    localStorage.setItem(STORAGE_KEYS.PENDING_UNLOAD_FLUSHES, stash);

    fireEvent.click(screen.getByRole('button', { name: 'force sign out' }));

    await waitFor(() => expect(screen.getByTestId('sign-out-error').textContent).toBe('ok'));
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ROOM_NOTES)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBe(stash);
  });

  it('retries a failed cold-load session read on its own while the tab is visible', async () => {
    vi.useFakeTimers();
    try {
      localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
      currentMe = signedInProfile;
      platform.meTransportError = { status: 503, error: 'Request failed (503)' };
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.getByTestId('user').textContent).toBe('');
      expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes');
      const meReads = () =>
        platform.fetch.mock.calls.filter(([path]) => path === '/api/auth/me').length;
      // The failing read never reaches `platform.fetch`, so the first retry that
      // does is the one that lands after the outage clears.
      expect(meReads()).toBe(0);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(meReads()).toBe(0);

      platform.meTransportError = null;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
      expect(meReads()).toBe(1);
      expect(screen.getByTestId('user').textContent).toBe('profile-1');
      expect(screen.getByTestId('auth-unavailable').textContent).toBe('no');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      expect(meReads()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops retrying the session read after the backoff runs out', async () => {
    vi.useFakeTimers();
    try {
      platform.meTransportError = { status: 503, error: 'Request failed (503)' };
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      const providerReads = () =>
        platform.fetch.mock.calls.filter(([path]) => path === '/api/auth/providers').length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(providerReads()).toBe(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000 + 5_000 + 15_000 + 30_000 + 100);
      });
      expect(providerReads()).toBe(5);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(120_000);
      });
      expect(providerReads()).toBe(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears local account data after confirmed closure without retrying sign-out', async () => {
    currentMe = signedInProfile;
    const reset = vi.fn();
    const prepare = vi.fn(async () => false);
    registerAccountCleanup(reset, prepare, runtime);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    currentMe = null;
    fireEvent.click(screen.getByRole('button', { name: 'complete account closure' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(prepare).not.toHaveBeenCalled();
    expect(platform.fetch).not.toHaveBeenCalledWith('/api/auth/logout', expect.anything());
  });

  it('deletes the closed account’s set-aside learning data instead of keeping it', async () => {
    currentMe = signedInProfile;
    const vaultKey = `linear-pad:account-vault:profile-1:${STORAGE_KEYS.LEARNER_NOTES}`;
    const otherVault = `linear-pad:account-vault:profile-9:${STORAGE_KEYS.LEARNER_NOTES}`;
    // The sign-out that closure runs sets this account's notes aside.
    registerAccountCleanup(
      () => localStorage.setItem(vaultKey, '{"two-sum":"mine"}'),
      undefined,
      runtime,
    );
    localStorage.setItem(otherVault, '{"two-sum":"theirs"}');
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    currentMe = null;
    fireEvent.click(screen.getByRole('button', { name: 'complete account closure' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    expect(
      Object.keys(localStorage).filter((key) => key.includes('account-vault:profile-1:')),
    ).toEqual([]);
    expect(localStorage.getItem(otherVault)).toBe('{"two-sum":"theirs"}');
  });

  it('does not clear a different account that signed in while closure finished', async () => {
    currentMe = { ...signedInProfile, id: 'profile-2' };
    const reset = vi.fn();
    registerAccountCleanup(reset, undefined, runtime);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));

    fireEvent.click(screen.getByRole('button', { name: 'complete account closure' }));

    expect(screen.getByTestId('user').textContent).toBe('profile-2');
    expect(reset).not.toHaveBeenCalled();
  });

  it.each([
    ['another account', 'profile-1'],
    ['a legacy session without an owner', null],
  ])('clears cached learner state on cold boot into %s', async (_case, owner) => {
    currentMe = { ...signedInProfile, id: 'profile-2' };
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    if (owner) localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_OWNER, owner);
    localStorage.setItem(STORAGE_KEYS.LEARNER_NOTES, '{"notes":{"private":"old account"}}');
    const cleanup = vi.fn(clearAccountOnlyBrowserState);
    registerAccountCleanup(cleanup, undefined, runtime);

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-2'));
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_NOTES)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_SIGNED_IN_OWNER)).toBe('profile-2');
  });

  it('keeps unpushed local state when the verified cold session is the same account', async () => {
    currentMe = signedInProfile;
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_OWNER, 'profile-1');
    localStorage.setItem(STORAGE_KEYS.LEARNER_NOTES, '{"notes":{"private":"same account"}}');
    const cleanup = vi.fn(clearAccountOnlyBrowserState);
    registerAccountCleanup(cleanup, undefined, runtime);

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    expect(cleanup).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_NOTES)).toContain('same account');
  });

  it('maintains the signed-in layout hint across the session lifecycle', async () => {
    // Boot as a verified account → the hint is written.
    currentMe = signedInProfile;
    const view = render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT)).toBe('1');
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_SIGNED_IN_OWNER)).toBe('profile-1');

    // The server revokes the session (204 on refresh) → the hint goes with it.
    currentMe = null;
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_SIGNED_IN_OWNER)).toBeNull();
    view.unmount();

    // A cold boot that answers "nobody" clears a stale hint from a previous
    // session, so an expired account cannot flash signed-in chrome every load.
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT)).toBeNull());
  });

  it('settles a suspended cookie on cold boot without retrying as an outage', async () => {
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    platform.meTransportError = { status: 403, error: 'account suspended' };
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('callback-error').textContent).toBe('account suspended'),
    );
    expect(screen.getByTestId('auth-loading').textContent).toBe('no');
    expect(screen.getByTestId('auth-unavailable').textContent).toBe('no');
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT)).toBeNull();
  });

  it('marks authUnavailable on a transport failure during refresh without clearing the session', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    platform.meTransportError = { status: 503, error: 'unavailable' };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));

    await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes'));
    expect(screen.getByTestId('user').textContent).toBe('profile-1');
  });

  it('strips admin on a transport failure during refresh without clearing the session', async () => {
    currentMe = { ...signedInProfile, is_admin: true };
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('is-admin').textContent).toBe('yes'));
    expect(screen.getByTestId('billing-auth-verified').textContent).toBe('yes');

    platform.meTransportError = { status: 503, error: 'unavailable' };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));

    await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes'));
    expect(screen.getByTestId('user').textContent).toBe('profile-1');
    expect(screen.getByTestId('is-admin').textContent).toBe('no');
    expect(screen.getByTestId('billing-auth-verified').textContent).toBe('no');

    platform.meTransportError = null;
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() =>
      expect(screen.getByTestId('billing-auth-verified').textContent).toBe('yes'),
    );
    expect(screen.getByTestId('is-admin').textContent).toBe('yes');
  });

  it.each([
    ['owner', { email: 'admin@linearbits.com', admin_role: 'owner', admin_modules: {} }],
    ['granted admin', { admin_role: 'admin', admin_modules: { users: 'manage' } }],
  ])(
    'removes %s permissions during an outage and restores them after verification',
    async (_label, access) => {
      currentMe = { ...signedInProfile, ...access };
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      await waitFor(() => expect(screen.getByTestId('can-manage-users').textContent).toBe('yes'));

      platform.meTransportError = { status: 503, error: 'unavailable' };
      fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
      await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes'));
      expect(screen.getByTestId('user').textContent).toBe('profile-1');
      expect(screen.getByTestId('can-manage-users').textContent).toBe('no');

      // Let the outage refresh's trailing commits land before taking the baseline.
      await act(async () => {});
      const swaps = screen.getByTestId('profile-swaps').textContent;
      fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
      await act(async () => {});
      expect(screen.getByTestId('profile-swaps').textContent).toBe(swaps);

      platform.meTransportError = null;
      fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
      await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('no'));
      expect(screen.getByTestId('can-manage-users').textContent).toBe('yes');
    },
  );

  it('keeps the signed-in identity when the connection drops mid-session', async () => {
    // The health effect used to answer any non-ok status with
    // `setConfigured(false)`, which exposes `userId: null` — and the sync hook
    // reads that as a sign-out and resets every learner store, unpushed edits
    // included, exactly when those edits could not be pushed.
    currentMe = { ...signedInProfile, admin_role: 'admin', admin_modules: { users: 'manage' } };
    const view = render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    expect(screen.getByTestId('can-manage-users').textContent).toBe('yes');

    backendHealth.current = 'offline';
    view.rerender(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes'));
    expect(screen.getByTestId('configured').textContent).toBe('yes');
    expect(screen.getByTestId('user').textContent).toBe('profile-1');
    expect(screen.getByTestId('can-manage-users').textContent).toBe('no');

    backendHealth.current = 'ok';
    view.rerender(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('no'));
    expect(screen.getByTestId('user').textContent).toBe('profile-1');
    expect(screen.getByTestId('can-manage-users').textContent).toBe('yes');
  });

  it('marks authUnavailable when ensureSignedIn hits a 5xx', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    platform.meTransportError = { status: 503, error: 'unavailable' };
    fireEvent.click(screen.getByRole('button', { name: 'ensure guest' }));

    await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes'));
    expect(screen.getByTestId('user').textContent).toBe('profile-1');
  });

  it('does not replace a suspended account with a guest', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    platform.meTransportError = { status: 403, error: 'account suspended' };
    fireEvent.click(screen.getByRole('button', { name: 'ensure guest' }));

    await waitFor(() =>
      expect(screen.getByTestId('callback-error').textContent).toBe('account suspended'),
    );
    expect(screen.getByTestId('user').textContent).toBe('');
    expect(platform.fetch.mock.calls.some(([path]) => path === '/api/auth/guest')).toBe(false);
  });

  it('shows a suspended cookie refusal when guest creation is attempted', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));

    platform.guestTransportError = { status: 403, error: 'account suspended' };
    fireEvent.click(screen.getByRole('button', { name: 'ensure guest' }));

    await waitFor(() =>
      expect(screen.getByTestId('callback-error').textContent).toBe('account suspended'),
    );
    expect(screen.getByTestId('auth-unavailable').textContent).toBe('no');
  });

  it('ensureSignedInAccount rejects anonymous profiles', async () => {
    const guestProfile = {
      id: 'guest-1',
      is_anonymous: true,
      display_name: 'Guest',
      avatar_seed: 'guest',
      personal_room_code: 'GUEST1',
    };
    currentMe = guestProfile as typeof signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('guest-1'));

    fireEvent.click(screen.getByRole('button', { name: 'ensure account' }));
    await waitFor(() => expect(screen.getByTestId('account-id').textContent).toBe(''));
  });

  it('ensureSignedInAccount returns the signed-in account id', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'ensure account' }));
    await waitFor(() => expect(screen.getByTestId('account-id').textContent).toBe('profile-1'));
  });

  it('marks a pending guest migration when a guest signs in with a password', async () => {
    // Sign-in can happen on a route that never mounts the sync hooks (/pricing),
    // so the intent has to survive until the user navigates back to /learn.
    const guestProfile = {
      id: 'guest-1',
      is_anonymous: true,
      display_name: 'Guest',
      avatar_seed: 'guest',
      personal_room_code: 'GUEST1',
    };
    currentMe = guestProfile as typeof signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('guest-1'));

    fireEvent.click(screen.getByRole('button', { name: 'password login' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    expect(sessionStorage.getItem('linear-pad:pending-guest-migrate')).toBe('1');
  });

  it('does not mark a migration when an already signed-in account re-authenticates', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'password login' }));

    await waitFor(() =>
      expect(platform.authRequest).toHaveBeenCalledWith('/api/auth/login', expect.anything()),
    );
    expect(sessionStorage.getItem('linear-pad:pending-guest-migrate')).toBeNull();
  });

  it('derives backend reachability from auth reads without a third health probe', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));
    expect(platform.configured).not.toHaveBeenCalled();
  });

  it('keeps a loaded session when backend health flaps', async () => {
    currentMe = signedInProfile;
    const view = render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    expect(screen.getByTestId('configured').textContent).toBe('yes');

    backendHealth.current = 'down';
    view.rerender(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    expect(screen.getByTestId('configured').textContent).toBe('yes');
    expect(screen.getByTestId('providers-error').textContent).toBe('no');
  });

  it('settles signed-out identity without waiting for auth provider capabilities', async () => {
    let resolveProviders!: (value: unknown) => void;
    const providersPending = new Promise<unknown>((resolve) => {
      resolveProviders = resolve;
    });
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') return providersPending;
      if (path === '/api/auth/me') return Promise.resolve(null);
      return Promise.resolve(null);
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('auth-loading').textContent).toBe('no'));
    expect(screen.getByTestId('configured').textContent).toBe('yes');
    expect(screen.getByTestId('providers-loading').textContent).toBe('yes');

    resolveProviders({
      google: { enabled: true, start_url: '/api/auth/google/start' },
      github: { enabled: true, start_url: '/api/auth/github/start' },
      phone: { enabled: true, channels: ['sms', 'whatsapp'] },
    });
    await waitFor(() => expect(screen.getByTestId('providers-loading').textContent).toBe('no'));
    expect(screen.getByTestId('providers').textContent).toContain('whatsapp');
    expect(screen.getByTestId('providers-error').textContent).toBe('no');
  });

  it('keeps auth loading while identity is pending after provider capabilities resolve', async () => {
    let resolveMe!: (value: unknown) => void;
    const mePending = new Promise<unknown>((resolve) => {
      resolveMe = resolve;
    });
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/me') return mePending;
      if (path === '/api/auth/providers') {
        return Promise.resolve({
          google: { enabled: true, start_url: '/api/auth/google/start' },
          github: { enabled: true, start_url: '/api/auth/github/start' },
          phone: { enabled: true, channels: ['sms', 'whatsapp'] },
        });
      }
      return Promise.resolve(null);
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(platform.fetch).toHaveBeenCalledWith('/api/auth/providers', {
        auth: false,
      }),
    );
    expect(screen.getByTestId('auth-loading').textContent).toBe('yes');

    resolveMe(null);
    await waitFor(() => expect(screen.getByTestId('auth-loading').textContent).toBe('no'));
    expect(screen.getByTestId('providers-loading').textContent).toBe('no');
  });

  it('retries identity bootstrap after a transient profile failure', async () => {
    currentMe = signedInProfile;
    platform.meTransportError = { status: 503, error: 'unavailable' };
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes'));
    expect(screen.getByTestId('user').textContent).toBe('');

    platform.meTransportError = null;
    fireEvent(window, new Event('online'));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));
    expect(screen.getByTestId('auth-unavailable').textContent).toBe('no');
  });

  it('clears a boot outage after creating a verified guest session', async () => {
    const guestProfile = {
      id: 'guest-1',
      is_anonymous: true,
      display_name: 'Guest',
      avatar_seed: 'guest',
      personal_room_code: 'GUEST1',
    };
    platform.meTransportError = { status: 503, error: 'unavailable' };
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') {
        return Promise.resolve({
          google: { enabled: false, start_url: '' },
          github: { enabled: false, start_url: '' },
          phone: { enabled: false, channels: [] },
        });
      }
      if (path === '/api/auth/guest') {
        return Promise.resolve({ profile_id: guestProfile.id, profile: guestProfile });
      }
      return Promise.resolve(null);
    });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes'));
    fireEvent.click(screen.getByRole('button', { name: 'ensure guest' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('guest-1'));
    expect(screen.getByTestId('auth-unavailable').textContent).toBe('no');
  });

  it('clears a prior outage after a definitive signed-out recheck', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    platform.meTransportError = { status: 503, error: 'unavailable' };
    fireEvent.click(screen.getByRole('button', { name: 'refresh profile' }));
    await waitFor(() => expect(screen.getByTestId('auth-unavailable').textContent).toBe('yes'));

    platform.meTransportError = null;
    currentMe = null;
    publishSessionUnauthorized('/api/learning/progress');

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    expect(screen.getByTestId('auth-unavailable').textContent).toBe('no');
  });

  it('rechecks and clears a suspended account after a protected request refuses it', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    platform.meTransportError = { status: 403, error: 'account suspended' };
    publishSessionUnauthorized('/api/learning/progress');

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    expect(screen.getByTestId('callback-error').textContent).toBe('account suspended');
  });

  it('reports a failed capabilities fetch instead of showing no providers', async () => {
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/me') return Promise.resolve(null);
      return Promise.resolve(null);
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('providers-error').textContent).toBe('yes'));
  });

  it('reports a boot outage as a capabilities failure, not as silent policy', async () => {
    platform.meTransportError = { status: 0, error: 'offline' };
    platform.fetch.mockResolvedValue(null);

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('providers-error').textContent).toBe('yes'));
    expect(screen.getByTestId('configured').textContent).toBe('no');
  });

  it('clears the boot outage once the retry reaches the capabilities endpoint', async () => {
    platform.meTransportError = { status: 0, error: 'offline' };
    platform.fetch.mockResolvedValue(null);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('providers-error').textContent).toBe('yes'));

    platform.meTransportError = null;
    platform.fetch.mockImplementation((path: string) => {
      if (path === '/api/auth/providers') {
        return Promise.resolve({
          google: { enabled: true, start_url: '/api/auth/google/start' },
          github: { enabled: true, start_url: '/api/auth/github/start' },
          phone: { enabled: true, channels: ['sms', 'whatsapp'] },
        });
      }
      return Promise.resolve(null);
    });
    fireEvent(window, new Event('online'));

    await waitFor(() => expect(screen.getByTestId('providers-error').textContent).toBe('no'));
  });

  it('reports a failed profile update instead of looking like success', async () => {
    currentMe = signedInProfile;
    platform.updateProfile.mockResolvedValue(null);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'rename' }));

    await waitFor(() =>
      expect(screen.getByTestId('profile-error').textContent).toBe('profile-update-failed'),
    );
  });

  it('does not create a guest account to edit a signed-out profile', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('auth-loading').textContent).toBe('no'));

    fireEvent.click(screen.getByRole('button', { name: 'rename' }));

    await waitFor(() =>
      expect(screen.getByTestId('profile-error').textContent).toBe('profile-update-failed'),
    );
    expect(platform.updateProfile).not.toHaveBeenCalled();
    expect(platform.fetch).not.toHaveBeenCalledWith('/api/auth/guest', expect.anything());
  });

  it('updates a signed-in profile through the current-account contract', async () => {
    currentMe = signedInProfile;
    platform.updateProfile.mockResolvedValue({ ...signedInProfile, display_name: 'Nope' });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    fireEvent.click(screen.getByRole('button', { name: 'rename' }));

    await waitFor(() => expect(screen.getByTestId('display-name').textContent).toBe('Nope'));
    expect(platform.updateProfile).toHaveBeenCalledWith({ display_name: 'Nope' }, 'profile-1');
  });

  it('does not replace current plan details with an update from an earlier session', async () => {
    currentMe = { ...signedInProfile, plan_id: 'pro' };
    let finishUpdate!: () => void;
    platform.updateProfile.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpdate = () =>
            resolve({ ...signedInProfile, plan_id: 'pro', display_name: 'Nope' });
        }),
    );
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('plan').textContent).toBe('pro'));

    fireEvent.click(screen.getByRole('button', { name: 'rename' }));
    await waitFor(() => expect(platform.updateProfile).toHaveBeenCalledTimes(1));
    currentMe = { ...signedInProfile, plan_id: 'free', display_name: 'Current' };
    publishSessionUnauthorized('/api/learning/progress');
    await waitFor(() => expect(screen.getByTestId('plan').textContent).toBe('free'));

    await act(async () => finishUpdate());
    expect(screen.getByTestId('plan').textContent).toBe('free');
    expect(screen.getByTestId('display-name').textContent).toBe('Current');
  });

  it('does not apply an open account form after another tab signs into a different account', async () => {
    currentMe = signedInProfile;
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('profile-1'));

    currentMe = { ...signedInProfile, id: 'profile-2' };
    fireEvent.click(screen.getByRole('button', { name: 'rename' }));

    await waitFor(() =>
      expect(screen.getByTestId('profile-error').textContent).toBe('profile-update-failed'),
    );
    expect(platform.updateProfile).not.toHaveBeenCalled();
  });

  it('ignores an auth_error code the backend never emits', async () => {
    // The param lands in a role=alert inside the app's own sign-in dialog, which
    // auto-opens — an unvalidated echo turns any link into branded phishing.
    window.history.replaceState(
      {},
      '',
      '/learn?auth_error=Your%20account%20was%20locked.%20Call%20555-0100',
    );

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));
    expect(screen.getByTestId('callback-error').textContent).not.toContain('555-0100');
  });

  it('reports a missing OAuth session when the callback returns to a definitive 401', async () => {
    window.history.replaceState({}, '', '/start?auth=success#upgrade');
    platform.meTransportError = { status: 401, error: 'unauthorized' };

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('callback-error').textContent).toBe('session-cookie-blocked'),
    );
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      '/start#upgrade',
    );
  });

  it('handles the OAuth callback once, not again on a later bootstrap re-run', async () => {
    window.history.replaceState({}, '', '/start?auth=success');
    let me: typeof signedInProfile | null = signedInProfile;
    platform.fetch.mockImplementation((path: string) =>
      Promise.resolve(path === '/api/auth/me' ? me : null),
    );
    const view = render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(signedInProfile.id));

    me = null;
    backendHealth.current = 'down';
    view.rerender(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    backendHealth.current = 'ok';
    view.rerender(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(''));
    expect(screen.getByTestId('callback-error').textContent).toBe('');
  });

  it.each(['login', 'signup'])(
    'preserves the stable %s intent while auth bootstraps',
    async (intent) => {
      window.history.replaceState({}, '', `/?auth=${intent}&next=%2Flearn`);

      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );

      await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));
      expect(`${window.location.pathname}${window.location.search}`).toBe(
        `/?auth=${intent}&next=%2Flearn`,
      );
    },
  );

  it('consumes an unknown auth marker while preserving unrelated URL state', async () => {
    window.history.replaceState({}, '', '/?auth=unexpected&next=%2Flearn');

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));
    expect(`${window.location.pathname}${window.location.search}`).toBe('/');
  });

  it('surfaces callback errors while preserving unrelated URL state', async () => {
    window.history.replaceState(
      { retained: true },
      '',
      '/learn?course=graphs&auth_error=account_link_required#lesson',
    );

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('callback-error').textContent).toBe('account_link_required'),
    );
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      '/learn?course=graphs#lesson',
    );
    expect(window.history.state).toEqual({ retained: true });
  });

  it('keeps the signups-paused callback code so the dialog can say why', async () => {
    window.history.replaceState(null, '', '/learn?auth_error=signups_paused');

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('callback-error').textContent).toBe('signups_paused'),
    );
  });

  describe('conversion reporting', () => {
    beforeEach(() => {
      window.sessionStorage.clear();
      window.localStorage.clear();
      (window as Window & { dataLayer?: unknown[] }).dataLayer = [];
      resetConsentForTests(runtime);
      setConsent(true, runtime);
    });

    const events = (): unknown[] => (window as Window & { dataLayer?: unknown[] }).dataLayer ?? [];

    it.each([
      { created: true, event: 'sign_up' },
      { created: false, event: 'sign_in' },
    ])(
      'reports password signup with account_created=$created as $event',
      async ({ created, event }) => {
        platform.authRequest.mockImplementation(() => {
          currentMe = signedInProfile;
          return Promise.resolve({
            ok: true,
            data: {
              profile_id: signedInProfile.id,
              profile: signedInProfile,
              ...(created ? { account_created: true } : {}),
            },
          });
        });
        render(
          <AuthProvider>
            <Probe />
          </AuthProvider>,
        );
        await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));

        fireEvent.click(screen.getByRole('button', { name: 'password signup' }));

        await waitFor(() => expect(events()).toContainEqual({ event, method: 'password' }));
        expect(
          events().filter((entry) => (entry as { event: string }).event === 'sign_up'),
        ).toHaveLength(created ? 1 : 0);
      },
    );

    it('counts a provider callback that created the account as a sign-up', async () => {
      window.sessionStorage.setItem(STORAGE_KEYS.PENDING_OAUTH_METHOD, 'google');
      window.history.replaceState({}, '', '/learn?auth=success&auth_new=1');
      currentMe = signedInProfile;

      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );

      await waitFor(() => expect(events()).toContainEqual({ event: 'sign_up', method: 'google' }));
      // The marker is consumed, not left behind for a reload to count again.
      expect(`${window.location.pathname}${window.location.search}`).toBe('/learn');
      expect(events().filter((e) => (e as { event: string }).event === 'sign_up')).toHaveLength(1);
    });

    it('counts a callback without the marker as a sign-in', async () => {
      window.sessionStorage.setItem(STORAGE_KEYS.PENDING_OAUTH_METHOD, 'github');
      window.history.replaceState({}, '', '/learn?auth=success');
      currentMe = signedInProfile;

      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );

      await waitFor(() => expect(events()).toContainEqual({ event: 'sign_in', method: 'github' }));
      expect(events().some((e) => (e as { event: string }).event === 'sign_up')).toBe(false);
    });

    it('reports nothing on an ordinary signed-in load', async () => {
      window.history.replaceState({}, '', '/learn');
      currentMe = signedInProfile;

      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );

      await waitFor(() => expect(screen.getByTestId('configured').textContent).toBe('yes'));
      expect(events()).toEqual([]);
    });
  });
});
