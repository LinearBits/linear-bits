import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { createPortal } from 'react-dom';
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';
import { cn } from '@/lib/utils/cn';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { formatAuthError } from './formatAuthError';
import { passwordStrength } from './passwordRules';
import { useAuth, type PhoneAuthChannel } from '@/platform/session/authContext';
import type { AuthDialogCloseResult } from '@/platform/session/authDialogStore';
import {
  EMAIL_RE,
  OTP_RE,
  PHONE_RE,
  USERNAME_RE,
  type AuthTab,
  type LoginMethod,
} from './authValidation';
import { useBackdropDismiss } from '@/lib/utils/useBackdropDismiss';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { computeAnchoredStyle, useIsMobile } from './usePopoverAnchor';
import { createAuthPopoverHandlers } from './authPopoverHandlers';
import { AuthPopoverPanel } from './AuthPopoverPanel';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

function resolveAvailableTab(requested: AuthTab, signupDisabled: boolean): AuthTab {
  return requested === 'signup' && signupDisabled ? 'login' : requested;
}

export function AuthPopover({
  open,
  onOpenChange,
  initialTab = 'login',
  anchorRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean, result?: AuthDialogCloseResult) => void;
  initialTab?: AuthTab;
  anchorRef?: RefObject<HTMLElement | null>;
}) {
  const {
    providers,
    providersLoading,
    providersError,
    authCallbackError,
    startGoogleSignIn,
    startGitHubSignIn,
    startPhoneOtp,
    verifyPhoneOtp,
    signInWithWallet,
    signInPassword,
    signUpEmail,
    forgotPassword,
  } = useAuth();
  const isMobile = useIsMobile();
  // The flag answers before /api/auth/providers re-reads it, so a tab that saw
  // the switch flip closes the sign-up form without waiting for the server.
  const signupsOn = useFeatureFlag('signups');
  const signupDisabled =
    !signupsOn ||
    (!providersLoading && providersError !== true && providers.signup?.enabled === false);
  const [tab, setTab] = useState<AuthTab>(() => resolveAvailableTab(initialTab, signupDisabled));
  const setAvailableTab = useCallback<Dispatch<SetStateAction<AuthTab>>>(
    (next) => {
      setTab((current) => {
        const requested = typeof next === 'function' ? next(current) : next;
        return resolveAvailableTab(requested, signupDisabled);
      });
    },
    [signupDisabled],
  );
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password');
  const [credential, setCredential] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneChannel, setPhoneChannel] = useState<PhoneAuthChannel>('sms');
  const [otpCode, setOtpCode] = useState('');
  const [otpChallenge, setOtpChallenge] = useState<{
    id: string;
    expiresIn: number;
  } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [credentialTouched, setCredentialTouched] = useState(false);
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeError, setShakeError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  // Google leads; every other method sits behind this disclosure.
  const [moreOpen, setMoreOpen] = useState(false);
  const [anchoredStyle, setAnchoredStyle] = useState<Pick<CSSProperties, 'top' | 'right'> | null>(
    null,
  );
  const panelRef = useRef<HTMLDivElement>(null);
  /**
   * Dismissing the sheet mid-submit cancels nothing server-side — the OTP is
   * still consumed and the account is still created, the learner just never
   * sees the result. A ref keeps the listeners below from re-subscribing on
   * every keystroke that flips `busy`.
   */
  const busyRef = useRef(busy);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  const requestClose = useCallback(() => {
    if (busyRef.current) return;
    onOpenChange(false);
  }, [onOpenChange]);
  const backdrop = useBackdropDismiss<HTMLDivElement>(requestClose);
  const titleId = useId();
  const emailId = useId();
  const nameId = useId();
  const usernameId = useId();
  const passwordId = useId();
  const phoneId = useId();
  const otpId = useId();
  const errorId = useId();

  const useAnchoredPopover = Boolean(anchorRef?.current) && !isMobile;
  const useSheetLayout = isMobile || !anchorRef?.current;

  const requiresEmail = tab === 'signup' || tab === 'forgot';
  const credentialInvalid =
    credentialTouched &&
    (credential.trim().length === 0 || (requiresEmail && !EMAIL_RE.test(credential.trim())));
  const normalizedPhone = phone.trim().replace(/[\s().-]/g, '');
  const usernameInvalid =
    usernameTouched && Boolean(username.trim()) && !USERNAME_RE.test(username.trim());
  const strength = tab === 'signup' ? passwordStrength(password) : null;
  const canSubmitForgot = !busy && credential.trim().length > 0 && EMAIL_RE.test(credential.trim());
  const canSubmit =
    tab === 'forgot'
      ? canSubmitForgot
      : tab === 'login' && loginMethod === 'phone'
        ? !busy && (otpChallenge ? OTP_RE.test(otpCode.trim()) : PHONE_RE.test(normalizedPhone))
        : !busy &&
          credential.trim().length > 0 &&
          (tab === 'login' || EMAIL_RE.test(credential.trim())) &&
          password.length >= (tab === 'signup' ? 8 : 1) &&
          (tab === 'login' || displayName.trim().length > 0) &&
          (tab === 'login' || acceptTerms);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setLoginMethod('password');
      setError(authCallbackError ? formatAuthError(authCallbackError) : null);
      setCredentialTouched(false);
      setUsernameTouched(false);
      setShowPassword(false);
      setForgotSent(false);
      setOtpChallenge(null);
      setOtpCode('');
    } else {
      // Fold the other methods on close, not on reopen: the reopen's focus
      // pass runs in the same commit as this effect and would otherwise aim at
      // a field that is about to fold away, leaving focus on <body>.
      setMoreOpen(false);
      // A dismissed dialog must not hand a half-typed password to the next
      // person who opens it on this screen. The email stays for a second try.
      setPassword('');
    }
  }, [open, initialTab, authCallbackError]);

  useLayoutEffect(() => {
    if (!open || tab !== 'signup' || !signupDisabled) return;
    setTab('login');
  }, [open, signupDisabled, tab]);

  useEffect(() => {
    if (providers.phone.channels.includes(phoneChannel)) return;
    const firstChannel = providers.phone.channels[0];
    if (firstChannel) setPhoneChannel(firstChannel);
  }, [providers.phone.channels, phoneChannel]);

  useLayoutEffect(() => {
    if (!open || !useAnchoredPopover || !anchorRef?.current || !panelRef.current) {
      setAnchoredStyle(null);
      return;
    }

    const updatePosition = () => {
      const anchor = anchorRef.current;
      const panel = panelRef.current;
      if (!anchor || !panel) return;
      const next = computeAnchoredStyle(anchor, panel);
      setAnchoredStyle((current) =>
        current?.top === next.top && current?.right === next.right ? current : next,
      );
    };

    const frame = createAnimationFrameScheduler(updatePosition);
    frame.schedule();
    // Passive: the handler only schedules a frame, and a non-passive capture-phase
    // scroll listener blocks the compositor on every scroller in the document.
    window.addEventListener('resize', frame.schedule, { passive: true });
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', frame.schedule);
      window.removeEventListener('scroll', frame.schedule, true);
      frame.cancel();
    };
  }, [open, useAnchoredPopover, anchorRef, tab, loginMethod, otpChallenge, moreOpen]);

  useEffect(() => {
    if (!open || !useAnchoredPopover) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || anchorRef?.current?.contains(t)) return;
      requestClose();
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open, useAnchoredPopover, anchorRef, requestClose]);

  useBodyScrollLock(open && useSheetLayout);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    return () => previouslyFocused?.focus();
  }, [open]);

  // An anchored panel stays `invisible` until its position is measured, and a
  // hidden element cannot take focus — so the initial focus waits for it.
  const panelVisible = !useAnchoredPopover || anchoredStyle !== null;
  const focusLead = useCallback(() => {
    // The Google button while it leads (it carries the marker only while the
    // other methods are folded away); otherwise the form's first field.
    const focusTarget =
      panelRef.current?.querySelector<HTMLElement>('[data-auth-autofocus]') ??
      panelRef.current?.querySelector<HTMLElement>('input:not([type="hidden"])');
    focusTarget?.focus();
  }, []);
  // A tab switch keeps its roving focus, while links such as password reset
  // move focus to the new form's first field.
  useEffect(() => {
    if (!open || !panelVisible) return;
    const active = document.activeElement;
    if (active?.matches('[role="tab"][aria-selected="true"]') && panelRef.current?.contains(active))
      return;
    focusLead();
  }, [open, panelVisible, tab, loginMethod, otpChallenge, focusLead]);
  // When providers finish loading the lead control can change (Google turns
  // out to be off and the form unfolds). Recover focus only if it fell out.
  useEffect(() => {
    if (!open || !panelVisible || providersLoading) return;
    if (panelRef.current?.contains(document.activeElement)) return;
    focusLead();
  }, [open, panelVisible, providersLoading, focusLead]);

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;

    // Queried per keystroke, not once per effect run. The panel's contents
    // change with state this effect does not depend on (an error message, the
    // password-strength meter, the forgot-password confirmation replacing the
    // whole form), and a snapshot taken at open time then pointed at detached
    // nodes that `document.activeElement` could never equal — leaving the trap
    // permanently inert on a dialog that declares aria-modal.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const stops = listFocusables(panel);
      const first = stops[0];
      if (!first) return;
      // Focus escaping the panel entirely (its holder was unmounted mid-flow)
      // must be recoverable, or every later Tab walks the page behind the dialog.
      if (!panel.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
        return;
      }
      // Wraps from the panel itself or a `tabindex="-1"` node too, not only
      // from the first/last stop.
      const target = tabWrapTarget(stops, document.activeElement, e.shiftKey);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, requestClose, useAnchoredPopover]);

  useEffect(() => {
    if (!error) return;
    setShakeError(true);
    const t = window.setTimeout(() => setShakeError(false), 450);
    return () => window.clearTimeout(t);
  }, [error]);

  const handlers = useMemo(
    () =>
      createAuthPopoverHandlers({
        tab,
        loginMethod,
        credential,
        password,
        displayName,
        username,
        acceptTerms,
        phoneChannel,
        otpCode,
        otpChallenge,
        normalizedPhone,
        requiresEmail,
        onOpenChange,
        setTab: setAvailableTab,
        setLoginMethod,
        setError,
        setCredentialTouched,
        setUsernameTouched,
        setForgotSent,
        setOtpChallenge,
        setOtpCode,
        setBusy,
        setPhone,
        setCredential,
        setPassword,
        setDisplayName,
        setUsername,
        startGoogleSignIn,
        startGitHubSignIn,
        signInWithWallet,
        startPhoneOtp,
        verifyPhoneOtp,
        forgotPassword,
        signInPassword,
        signUpEmail,
      }),
    [
      tab,
      loginMethod,
      credential,
      password,
      displayName,
      username,
      acceptTerms,
      phoneChannel,
      otpCode,
      otpChallenge,
      normalizedPhone,
      requiresEmail,
      onOpenChange,
      setAvailableTab,
      setLoginMethod,
      setError,
      setCredentialTouched,
      setUsernameTouched,
      setForgotSent,
      setOtpChallenge,
      setOtpCode,
      setBusy,
      setPhone,
      setCredential,
      setPassword,
      setDisplayName,
      setUsername,
      startGoogleSignIn,
      startGitHubSignIn,
      signInWithWallet,
      startPhoneOtp,
      verifyPhoneOtp,
      forgotPassword,
      signInPassword,
      signUpEmail,
    ],
  );

  // The OTP field auto-submits from a timer armed inside its own onChange, so
  // the `submit` it captured was built before that keystroke's state landed and
  // verified the previous (shorter) code. Read the latest handlers instead.
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  // That timer also fires when Enter (or an OTP autofill that submits the form)
  // already sent the same code, and a second verify of a consumed challenge
  // reports "invalid code" over a sign-in that succeeded.
  const openRef = useRef(open);
  openRef.current = open;
  const submitInFlightRef = useRef(false);
  const runOnce = useCallback((action: 'submit' | 'resendCode') => {
    if (!openRef.current || submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    void handlersRef.current[action]().finally(() => {
      submitInFlightRef.current = false;
    });
  }, []);

  if (!open) return null;

  const {
    switchTab,
    switchLoginMethod,
    continueWithGoogle,
    continueWithGitHub,
    continueWithWallet,
  } = handlers;

  const panel = (
    <AuthPopoverPanel
      ids={{
        titleId,
        emailId,
        nameId,
        usernameId,
        passwordId,
        phoneId,
        otpId,
        errorId,
      }}
      layout={{
        panelRef,
        useAnchoredPopover,
        useSheetLayout,
        anchoredStyle,
      }}
      tab={tab}
      loginMethod={loginMethod}
      credentials={{
        credential,
        setCredential,
        password,
        setPassword,
        displayName,
        setDisplayName,
        username,
        setUsername,
        acceptTerms,
        setAcceptTerms,
      }}
      phoneOtp={{
        phone,
        setPhone,
        phoneChannel,
        setPhoneChannel,
        otpCode,
        setOtpCode,
        otpChallenge,
        setOtpChallenge,
      }}
      ui={{
        showPassword,
        setShowPassword,
        setCredentialTouched,
        setUsernameTouched,
        error,
        setError,
        shakeError,
        busy,
        forgotSent,
        moreOpen,
        setMoreOpen,
      }}
      validation={{
        credentialInvalid,
        usernameInvalid,
        requiresEmail,
        strength,
        canSubmit,
      }}
      providers={{
        providersLoading,
        providersError,
        providers,
      }}
      actions={{
        onOpenChange,
        switchTab,
        switchLoginMethod,
        continueWithGoogle,
        continueWithGitHub,
        continueWithWallet: () => void continueWithWallet(),
        submit: () => runOnce('submit'),
        resendCode: () => runOnce('resendCode'),
      }}
    />
  );

  if (useAnchoredPopover) {
    if (typeof document === 'undefined') return null;
    return createPortal(panel, document.body);
  }

  const sheet = (
    <div
      className={cn(
        'fixed inset-0 z-[var(--z-auth)] flex justify-center p-0 animate-auth-backdrop-in',
        useSheetLayout
          ? 'items-end bg-black/40 backdrop-blur-[4px] sm:items-center sm:bg-black/50 sm:p-4 sm:backdrop-blur-[6px]'
          : 'items-center bg-black/50 p-4 backdrop-blur-[6px]',
      )}
      {...backdrop}
    >
      {panel}
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(sheet, document.body);
}

export { AuthUserMenu } from './AuthUserMenu';
