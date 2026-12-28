import { createContext, useContext } from 'react';
import type { Profile } from '@linearbits/shared/api/types';

export type PhoneAuthChannel = 'sms' | 'whatsapp';

export type AuthProviderCapabilities = {
  google: {
    enabled: boolean;
    start_url: string;
  };
  github: {
    enabled: boolean;
    start_url: string;
  };
  phone: {
    enabled: boolean;
    channels: PhoneAuthChannel[];
  };
  wallet: {
    enabled: boolean;
  };
  /** Whether self-serve account creation is open. */
  signup: {
    enabled: boolean;
  };
};

export interface AuthApi {
  configured: boolean;
  loading: boolean;
  /**
   * True when `/api/auth/me` failed for a non-auth reason (network/5xx).
   * Distinguishes “signed out” from “auth API unavailable”.
   */
  authUnavailable: boolean;
  /**
   * The account session's `identityEpoch` (`lib/session/accountSession`): it
   * advances whenever the identity (`anon`, `guest:<id>`, `user:<id>`) changes,
   * and is the only epoch. A new cookie or a new standing (plan, subscription,
   * admin role, grants) for the same account keeps it and refetches the query
   * layer instead; a hand-rolled cache that must follow the standing keys on
   * `accountStandingKey(profile)` (`accountStanding.ts`) too.
   */
  identityEpoch: number;
  userId: string | null;
  profile: Profile | null;
  isAnonymous: boolean;
  /** True when an admin is viewing the app as this user (read-only). */
  impersonating: boolean;
  /** Email of the admin behind an impersonated session, when known. */
  impersonatorEmail: string | null;
  /** Ends impersonation and reloads back into the admin's own session. */
  stopImpersonation: () => Promise<{ error?: string }>;
  /**
   * Ensure any session exists (creates an anonymous guest when needed).
   * Prefer {@link ensureSignedInAccount} when the caller needs a real account.
   */
  ensureSignedIn: () => Promise<string | null>;
  /**
   * Ensure a non-anonymous account session. Returns null for guests / signed-out
   * — never creates an anonymous profile.
   */
  ensureSignedInAccount: () => Promise<string | null>;
  updateMyProfile: (
    patch: Partial<Pick<Profile, 'display_name' | 'avatar_seed'>>,
  ) => Promise<{ error?: string }>;
  completeAccountClosure: (accountId: string) => void;
  providers: AuthProviderCapabilities;
  providersLoading: boolean;
  /**
   * True when the capabilities fetch failed. Distinguishes “this deployment has
   * no social/phone sign-in” from “we could not find out”, which otherwise both
   * render as an empty sign-in sheet.
   */
  providersError: boolean;
  authCallbackError: string | null;
  clearAuthCallbackError: () => void;
  startGoogleSignIn: () => { error?: string };
  startGitHubSignIn: () => { error?: string };
  startPhoneOtp: (
    phone: string,
    channel: PhoneAuthChannel,
  ) => Promise<{ challengeId?: string; expiresIn?: number; error?: string }>;
  verifyPhoneOtp: (challengeId: string, code: string) => Promise<{ error?: string }>;
  signInWithWallet: () => Promise<{ error?: string }>;
  signUpEmail: (
    email: string,
    password: string,
    displayName: string,
    username?: string,
    options?: { acceptTerms?: boolean },
  ) => Promise<{ error?: string }>;
  signInPassword: (identifier: string, password: string) => Promise<{ error?: string }>;
  forgotPassword: (email: string) => Promise<{ error?: string }>;
  resetPassword: (token: string, password: string) => Promise<{ error?: string }>;
  /** `force` skips the pre-logout sync flush after it has already failed. */
  signOut: (options?: { force?: boolean }) => Promise<{ error?: string }>;
  refreshProfile: () => Promise<void>;
}

/**
 * Lives in its own module so Vite Fast Refresh of AuthProvider.tsx cannot
 * recreate this object while consumers still hold the previous `useAuth`.
 * Do not re-export hooks/types from AuthProvider.tsx — a mixed component+hook
 * module disables Fast Refresh and recreates the dual-context crash.
 */
export const AuthContext = createContext<AuthApi | null>(null);

export function useAuth(): AuthApi {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}

/**
 * Non-throwing variant: returns null when rendered outside an AuthProvider.
 * For optional, auth-gated UI embedded in shared surfaces that are also rendered
 * in isolation (tests, provider-less contexts) where a hard useAuth() would crash.
 */
export function useAuthOptional(): AuthApi | null {
  return useContext(AuthContext);
}
