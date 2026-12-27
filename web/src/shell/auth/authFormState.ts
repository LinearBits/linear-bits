import type { RefObject } from 'react';
import type { CSSProperties } from 'react';
import type { PhoneAuthChannel } from '@/platform/session/authContext';
import type { AuthDialogCloseResult } from '@/platform/session/authDialogStore';
import type { AuthTab, LoginMethod } from './authValidation';

type AuthFieldIds = {
  titleId: string;
  emailId: string;
  nameId: string;
  usernameId: string;
  passwordId: string;
  phoneId: string;
  otpId: string;
  errorId: string;
};

type AuthCredentialFields = {
  credential: string;
  setCredential: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  displayName: string;
  setDisplayName: (v: string) => void;
  username: string;
  setUsername: (v: string) => void;
  /** Sign-up only: the required terms checkbox. Absent on hosts that predate it. */
  acceptTerms?: boolean;
  setAcceptTerms?: (v: boolean) => void;
};

type AuthPhoneOtpFields = {
  phone: string;
  setPhone: (v: string) => void;
  phoneChannel: PhoneAuthChannel;
  setPhoneChannel: (v: PhoneAuthChannel) => void;
  otpCode: string;
  setOtpCode: (v: string) => void;
  otpChallenge: { id: string; expiresIn: number } | null;
  setOtpChallenge: (v: { id: string; expiresIn: number } | null) => void;
};

type AuthFormUiState = {
  showPassword: boolean;
  setShowPassword: (updater: boolean | ((v: boolean) => boolean)) => void;
  setCredentialTouched: (v: boolean) => void;
  setUsernameTouched: (v: boolean) => void;
  error: string | null;
  setError: (v: string | null) => void;
  shakeError: boolean;
  busy: boolean;
  forgotSent: boolean;
  /** "More sign-in options" disclosure under the Google button. */
  moreOpen: boolean;
  setMoreOpen: (v: boolean) => void;
};

type AuthFormValidation = {
  credentialInvalid: boolean;
  usernameInvalid: boolean;
  requiresEmail: boolean;
  strength: 'weak' | 'fair' | 'strong' | null;
  canSubmit: boolean;
};

type AuthProvidersState = {
  providersLoading: boolean;
  /**
   * The capabilities fetch failed, so `providers` is the fail-closed default —
   * "no social sign-in and no sign-up" is what we could not find out, not what
   * the deployment decided. The panel must not present it as policy.
   */
  providersError?: boolean;
  providers: {
    google: { enabled: boolean };
    github: { enabled: boolean };
    wallet: { enabled: boolean };
    phone: { enabled: boolean; channels: PhoneAuthChannel[] };
    /**
     * Self-serve account creation. Optional so an older payload or a test
     * double without it degrades to "sign-up available" instead of throwing
     * in the panel.
     */
    signup?: { enabled: boolean };
  };
};

type AuthPopoverLayout = {
  panelRef: RefObject<HTMLDivElement | null>;
  useAnchoredPopover: boolean;
  useSheetLayout: boolean;
  anchoredStyle: Pick<CSSProperties, 'top' | 'right'> | null;
};

type AuthPopoverActions = {
  onOpenChange: (open: boolean, result?: AuthDialogCloseResult) => void;
  switchTab: (tab: AuthTab) => void;
  switchLoginMethod: (method: LoginMethod) => void;
  continueWithGoogle: () => void;
  continueWithGitHub: () => void;
  continueWithWallet: () => void;
  submit: () => void;
  /** Ask for another phone code without going back to the number. */
  resendCode?: () => void;
};

export type AuthPopoverFormState = {
  ids: AuthFieldIds;
  layout: AuthPopoverLayout;
  tab: AuthTab;
  loginMethod: LoginMethod;
  credentials: AuthCredentialFields;
  phoneOtp: AuthPhoneOtpFields;
  ui: AuthFormUiState;
  validation: AuthFormValidation;
  providers: AuthProvidersState;
  actions: AuthPopoverActions;
};
