import { createContext, useContext } from 'react';
import type { Profile } from '@linearbits/shared/api/types';

export type PhoneAuthChannel = 'sms' | 'whatsapp';

export type AuthProviderCapabilities = {
  google: { enabled: boolean; start_url: string };
  github: { enabled: boolean; start_url: string };
  phone: { enabled: boolean; channels: PhoneAuthChannel[] };
  wallet: { enabled: boolean };
  signup: { enabled: boolean };
};

export interface AuthApi {
  configured: boolean;
  loading: boolean;
  authUnavailable: boolean;
  identityEpoch: number;
  userId: string | null;
  profile: Profile | null;
  isAnonymous: boolean;
  impersonating: boolean;
  impersonatorEmail: string | null;
  stopImpersonation: () => Promise<{ error?: string }>;
  ensureSignedIn: () => Promise<string | null>;
  ensureSignedInAccount: () => Promise<string | null>;
  updateMyProfile: (
    patch: Partial<Pick<Profile, 'display_name' | 'avatar_seed'>>,
  ) => Promise<{ error?: string }>;
  completeAccountClosure: (accountId: string) => void;
  providers: AuthProviderCapabilities;
  providersLoading: boolean;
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
  signOut: (options?: { force?: boolean }) => Promise<{ error?: string }>;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthApi | null>(null);

export function useAuth(): AuthApi {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}

export function useAuthOptional(): AuthApi | null {
  return useContext(AuthContext);
}
