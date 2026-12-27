import type { Dispatch, SetStateAction } from 'react';
import { formatAuthError } from './formatAuthError';
import { PASSWORD_MAX_BYTES, passwordBytes } from './passwordRules';
import { authStrings as s } from './strings';
import type { PhoneAuthChannel } from '@/platform/session/authContext';
import type { AuthDialogCloseResult } from '@/platform/session/authDialogStore';
import {
  EMAIL_RE,
  OTP_RE,
  PHONE_RE,
  USERNAME_RE,
  type AuthTab,
  type LoginMethod,
} from './authValidation';

const SIGNED_IN: AuthDialogCloseResult = { signedIn: true };

export interface AuthPopoverHandlerDeps {
  tab: AuthTab;
  loginMethod: LoginMethod;
  credential: string;
  password: string;
  displayName: string;
  username: string;
  phoneChannel: PhoneAuthChannel;
  otpCode: string;
  otpChallenge: { id: string; expiresIn: number } | null;
  normalizedPhone: string;
  requiresEmail: boolean;
  /** `signedIn` on a successful submit: the host's auth state has not re-rendered yet. */
  onOpenChange: (open: boolean, result?: AuthDialogCloseResult) => void;
  setTab: Dispatch<SetStateAction<AuthTab>>;
  setLoginMethod: Dispatch<SetStateAction<LoginMethod>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setCredentialTouched: Dispatch<SetStateAction<boolean>>;
  setUsernameTouched: Dispatch<SetStateAction<boolean>>;
  setForgotSent: Dispatch<SetStateAction<boolean>>;
  setOtpChallenge: Dispatch<SetStateAction<{ id: string; expiresIn: number } | null>>;
  setOtpCode: Dispatch<SetStateAction<string>>;
  setBusy: Dispatch<SetStateAction<boolean>>;
  setPhone: Dispatch<SetStateAction<string>>;
  setCredential: Dispatch<SetStateAction<string>>;
  setPassword: Dispatch<SetStateAction<string>>;
  setDisplayName: Dispatch<SetStateAction<string>>;
  setUsername: Dispatch<SetStateAction<string>>;
  startGoogleSignIn: () => { error?: string | null };
  startGitHubSignIn: () => { error?: string | null };
  signInWithWallet: () => Promise<{ error?: string | null }>;
  startPhoneOtp: (
    phone: string,
    channel: PhoneAuthChannel,
  ) => Promise<{ error?: string | null; challengeId?: string; expiresIn?: number }>;
  verifyPhoneOtp: (challengeId: string, code: string) => Promise<{ error?: string | null }>;
  forgotPassword: (email: string) => Promise<{ error?: string | null }>;
  signInPassword: (credential: string, password: string) => Promise<{ error?: string | null }>;
  signUpEmail: (
    email: string,
    password: string,
    displayName: string,
    username?: string,
    options?: { acceptTerms?: boolean },
  ) => Promise<{ error?: string | null }>;
  /** Sign-up only. Undefined on hosts without the checkbox, which is treated as accepted. */
  acceptTerms?: boolean;
}

/** Tab / method switches + Google / wallet / password / phone submit for AuthPopover. */
export function createAuthPopoverHandlers(deps: AuthPopoverHandlerDeps) {
  const showUnexpectedError = (error: unknown) => {
    deps.setError(formatAuthError(error instanceof Error ? error.message : 'server_error'));
  };

  const switchTab = (next: AuthTab) => {
    deps.setTab(next);
    deps.setLoginMethod('password');
    deps.setError(null);
    deps.setCredentialTouched(false);
    deps.setUsernameTouched(false);
    deps.setForgotSent(false);
    deps.setOtpChallenge(null);
    deps.setOtpCode('');
  };

  const switchLoginMethod = (next: LoginMethod) => {
    deps.setLoginMethod(next);
    deps.setError(null);
    deps.setOtpChallenge(null);
    deps.setOtpCode('');
  };

  const continueWithProvider = (start: () => { error?: string | null }) => {
    deps.setError(null);
    try {
      const result = start();
      if (result.error) deps.setError(formatAuthError(result.error));
    } catch (error) {
      showUnexpectedError(error);
    }
  };

  const continueWithGoogle = () => continueWithProvider(deps.startGoogleSignIn);
  const continueWithGitHub = () => continueWithProvider(deps.startGitHubSignIn);

  const continueWithWallet = async () => {
    deps.setError(null);
    deps.setBusy(true);
    try {
      const result = await deps.signInWithWallet();
      if (result.error) {
        deps.setError(formatAuthError(result.error));
        return;
      }
      deps.onOpenChange(false, SIGNED_IN);
    } catch (error) {
      showUnexpectedError(error);
    } finally {
      deps.setBusy(false);
    }
  };

  const resendCode = async () => {
    deps.setError(null);
    deps.setBusy(true);
    try {
      const result = await deps.startPhoneOtp(deps.normalizedPhone, deps.phoneChannel);
      if (result.error || !result.challengeId) {
        deps.setError(formatAuthError(result.error ?? 'Unable to send a sign-in code.'));
        return;
      }
      deps.setOtpChallenge({ id: result.challengeId, expiresIn: result.expiresIn ?? 0 });
      deps.setOtpCode('');
    } catch (error) {
      showUnexpectedError(error);
    } finally {
      deps.setBusy(false);
    }
  };

  const submit = async () => {
    if (deps.tab === 'login' && deps.loginMethod === 'phone') {
      deps.setError(null);
      deps.setBusy(true);
      try {
        if (!deps.otpChallenge) {
          if (!PHONE_RE.test(deps.normalizedPhone)) {
            deps.setError(s.invalidPhone);
            return;
          }
          const result = await deps.startPhoneOtp(deps.normalizedPhone, deps.phoneChannel);
          if (result.error || !result.challengeId) {
            deps.setError(formatAuthError(result.error ?? 'Unable to send a sign-in code.'));
            return;
          }
          deps.setOtpChallenge({ id: result.challengeId, expiresIn: result.expiresIn ?? 0 });
          deps.setOtpCode('');
          return;
        }
        if (!OTP_RE.test(deps.otpCode.trim())) {
          deps.setError(s.invalidCode);
          return;
        }
        const result = await deps.verifyPhoneOtp(deps.otpChallenge.id, deps.otpCode.trim());
        if (result.error) {
          deps.setError(formatAuthError(result.error));
          return;
        }
        deps.onOpenChange(false, SIGNED_IN);
        deps.setPhone('');
        deps.setOtpCode('');
        deps.setOtpChallenge(null);
      } catch (error) {
        showUnexpectedError(error);
      } finally {
        deps.setBusy(false);
      }
      return;
    }

    deps.setCredentialTouched(true);
    if (deps.requiresEmail && !EMAIL_RE.test(deps.credential.trim())) {
      deps.setError(s.invalidEmail);
      return;
    }
    if (!deps.credential.trim()) return;
    if (deps.tab === 'signup') {
      deps.setUsernameTouched(true);
      if (deps.username.trim() && !USERNAME_RE.test(deps.username.trim())) {
        deps.setError(s.invalidUsername);
        return;
      }
      if (deps.acceptTerms === false) {
        deps.setError(s.acceptTermsRequired);
        return;
      }
    }
    if (deps.tab !== 'forgot' && passwordBytes(deps.password) > PASSWORD_MAX_BYTES) {
      deps.setError(s.passwordTooLong);
      return;
    }
    deps.setError(null);
    deps.setBusy(true);
    try {
      if (deps.tab === 'forgot') {
        const result = await deps.forgotPassword(deps.credential.trim());
        if (result.error) {
          deps.setError(formatAuthError(result.error));
          return;
        }
        deps.setForgotSent(true);
        return;
      }
      const result =
        deps.tab === 'login'
          ? await deps.signInPassword(deps.credential.trim(), deps.password)
          : await deps.signUpEmail(
              deps.credential.trim(),
              deps.password,
              deps.displayName.trim(),
              deps.username.trim() || undefined,
              { acceptTerms: deps.acceptTerms !== false },
            );
      if (result.error) {
        deps.setError(formatAuthError(result.error));
        return;
      }
      deps.onOpenChange(false, SIGNED_IN);
      deps.setCredential('');
      deps.setPassword('');
      deps.setDisplayName('');
      deps.setUsername('');
    } catch (error) {
      showUnexpectedError(error);
    } finally {
      deps.setBusy(false);
    }
  };

  return {
    switchTab,
    switchLoginMethod,
    continueWithGoogle,
    continueWithGitHub,
    continueWithWallet,
    submit,
    resendCode,
  };
}
