import { useCallback } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { platformAuthRequest } from '@/platform/api/platformClient';
import type { AuthApi, AuthProviderCapabilities } from '@/platform/session/authContext';
import { markPendingGuestMigration } from '@/hooks/pendingGuestMigration';
import { rememberOAuthMethod, trackAccountEntry } from './accountEntry';
import { publishAuthChanged } from './authBroadcast';
import { requestForgotPassword, submitResetPassword } from './authPasswordReset';
import { oauthStartUrl } from './authProviderOptions';
import {
  authSessionSchema,
  otpChallengeSchema,
  type AuthSession,
  type OtpChallenge,
} from './authSessionHelpers';

interface UseAuthSignInActionsArgs {
  runtime: AppRuntime;
  configured: boolean;
  isAnonymous: boolean;
  providers: AuthProviderCapabilities;
  cancelPendingGuest: () => void;
  applyVerifiedSession: (session: AuthSession) => Promise<boolean>;
  refreshProfile: () => Promise<void>;
}

export function useAuthSignInActions({
  runtime,
  configured,
  isAnonymous,
  providers,
  cancelPendingGuest,
  applyVerifiedSession,
  refreshProfile,
}: UseAuthSignInActionsArgs) {
  const launchOAuth = useCallback(
    (provider: 'google' | 'github', entry: { enabled: boolean; start_url: string }) => {
      if (!configured) return { error: 'not-configured' };
      if (!entry.enabled) return { error: `${provider} sign-in unavailable` };
      const target = oauthStartUrl(entry.start_url);
      if (!target) return { error: `${provider} sign-in unavailable` };
      rememberOAuthMethod(provider);
      // Full-page nav remounts the SPA; keep guest->account migration intent.
      if (isAnonymous) markPendingGuestMigration(runtime);
      cancelPendingGuest();
      window.location.assign(target);
      return {};
    },
    [configured, isAnonymous, cancelPendingGuest, runtime],
  );

  const startGoogleSignIn = useCallback<AuthApi['startGoogleSignIn']>(
    () => launchOAuth('google', providers.google),
    [launchOAuth, providers.google],
  );

  const startGitHubSignIn = useCallback<AuthApi['startGitHubSignIn']>(
    () => launchOAuth('github', providers.github),
    [launchOAuth, providers.github],
  );

  const startPhoneOtp = useCallback<AuthApi['startPhoneOtp']>(
    async (phone, channel) => {
      if (!configured) return { error: 'not-configured' };
      if (!providers.phone.enabled || !providers.phone.channels.includes(channel)) {
        return { error: 'phone sign-in unavailable' };
      }
      const res = await platformAuthRequest<OtpChallenge>('/api/auth/otp/start', {
        schema: otpChallengeSchema,
        method: 'POST',
        body: JSON.stringify({ phone, channel }),
      });
      if (!res.ok) return { error: res.error };
      return { challengeId: res.data.challenge_id, expiresIn: res.data.expires_in };
    },
    [configured, providers.phone],
  );

  const verifyPhoneOtp = useCallback<AuthApi['verifyPhoneOtp']>(
    async (challengeId, code) => {
      if (!configured) return { error: 'not-configured' };
      cancelPendingGuest();
      const res = await platformAuthRequest<AuthSession>('/api/auth/otp/verify', {
        schema: authSessionSchema,
        method: 'POST',
        body: JSON.stringify({ challenge_id: challengeId, code }),
      });
      if (!res.ok) return { error: res.error };
      if (!(await applyVerifiedSession(res.data))) return { error: 'session-cookie-blocked' };
      trackAccountEntry(res.data.account_created === true, 'phone', runtime);
      return {};
    },
    [configured, applyVerifiedSession, cancelPendingGuest, runtime],
  );

  const signInWithWallet = useCallback<AuthApi['signInWithWallet']>(async () => {
    if (!configured || !providers.wallet.enabled) return { error: 'wallet sign-in unavailable' };
    cancelPendingGuest();
    const { signInWithEthereum } = await import('@linearbits/shared/api/walletAuthApi');
    const res = await signInWithEthereum();
    if (!res.ok) return { error: res.error };
    if (!(await applyVerifiedSession(res.data))) return { error: 'session-cookie-blocked' };
    trackAccountEntry(res.data.account_created === true, 'wallet', runtime);
    return {};
  }, [configured, providers.wallet.enabled, applyVerifiedSession, cancelPendingGuest, runtime]);

  const passwordAuthRequest = useCallback(
    async (
      path: '/api/auth/signup' | '/api/auth/login',
      body: Record<string, string | boolean>,
    ) => {
      if (!configured) return { error: 'not-configured' };
      cancelPendingGuest();
      const res = await platformAuthRequest<AuthSession>(path, {
        schema: authSessionSchema,
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (!res.ok) return { error: res.error };
      if (!(await applyVerifiedSession(res.data))) return { error: 'session-cookie-blocked' };
      trackAccountEntry(
        path === '/api/auth/signup' && res.data.account_created === true,
        'password',
        runtime,
      );
      return {};
    },
    [configured, applyVerifiedSession, cancelPendingGuest, runtime],
  );

  const signUpEmail = useCallback<AuthApi['signUpEmail']>(
    (email, password, displayName, username, options) =>
      passwordAuthRequest('/api/auth/signup', {
        email,
        password,
        display_name: displayName,
        ...(username?.trim() ? { username: username.trim() } : {}),
        // The API refuses a sign-up without it (migration 288 records it).
        accept_terms: options?.acceptTerms === true,
      }),
    [passwordAuthRequest],
  );

  const signInPassword = useCallback<AuthApi['signInPassword']>(
    (identifier, password) => passwordAuthRequest('/api/auth/login', { identifier, password }),
    [passwordAuthRequest],
  );

  const forgotPassword = useCallback<AuthApi['forgotPassword']>(
    (email) => requestForgotPassword(configured, email),
    [configured],
  );

  const resetPassword = useCallback<AuthApi['resetPassword']>(
    (token, password) =>
      submitResetPassword(configured, token, password, refreshProfile, () =>
        publishAuthChanged(runtime),
      ),
    [configured, refreshProfile, runtime],
  );

  return {
    startGoogleSignIn,
    startGitHubSignIn,
    startPhoneOtp,
    verifyPhoneOtp,
    signInWithWallet,
    signUpEmail,
    signInPassword,
    forgotPassword,
    resetPassword,
  };
}
