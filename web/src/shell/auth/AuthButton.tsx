import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { CircleUserRoundIcon, Loader2Icon, LogInIcon, TrophyIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useHeaderSmallScreen } from '@/shell/AppHeaderContext';
import { useAuth } from '@/platform/session/authContext';
import { authStrings as s } from './strings';
import { AUTH_ENTRY_PRIORITY } from './authEvents';
import { useAuthEntryHost } from './useAuthEntryHost';
import { openAuthDialog, useAuthDialogRequest } from '@/platform/session/authDialogStore';
import type { AuthTab } from './authValidation';
import { lazyOf } from '@/shell/preloadableLazy';
import { loadAuthPopover, warmAuthPopover } from './authPopoverChunk';
import { loadProfileCharacterAvatar } from '@/shell/ProfileCharacterAvatarLoader';

const AuthUserMenu = lazyOf(loadAuthPopover, (module) => module.AuthUserMenu);

function AccountAvatarIcon({ size = 24 }: { size?: number }) {
  return <CircleUserRoundIcon size={size} aria-hidden />;
}

const ProfileCharacterAvatar = lazy(() => loadProfileCharacterAvatar(AccountAvatarIcon));

function AccountAvatar({ seed, name, size }: { seed: string; name: string; size: number }) {
  return (
    <Suspense fallback={<AccountAvatarIcon size={size} />}>
      <ProfileCharacterAvatar seed={seed} name={name} size={size} decorative />
    </Suspense>
  );
}

export function AuthButton({
  onOpenProfile,
  compact,
  variant = 'default',
  signInLabel,
  signInTab,
  guestMenu = false,
  promptPriority = AUTH_ENTRY_PRIORITY.inline,
  className,
}: {
  /** Open the profile surface from the user menu. */
  onOpenProfile?: () => void;
  compact?: boolean;
  /** `header` matches the landing page sticky bar controls. */
  variant?: 'default' | 'header';
  /** Overrides the signed-out button label (e.g. "Sign in to save"). */
  signInLabel?: string;
  /** Tab the panel opens on. Defaults to login — conversion CTAs pass signup. */
  signInTab?: AuthTab;
  /**
   * Signed-out header control is one pill: account-menu dropdown | Sign in.
   * The app header opts in because it has no sidebar and no More dropdown any
   * more, so without this a guest has no chrome path to feedback, shortcuts,
   * About, or appearance.
   */
  guestMenu?: boolean;
  /**
   * How strongly this button claims the page's sign-in prompt when more than
   * one AuthButton is mounted. See `SIGN_IN_PROMPT_PRIORITY`.
   */
  promptPriority?: number;
  className?: string;
}) {
  const {
    configured,
    loading,
    authUnavailable,
    profile,
    isAnonymous,
    authCallbackError,
    clearAuthCallbackError,
  } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const signInRef = useRef<HTMLButtonElement>(null);
  const comboRef = useRef<HTMLDivElement>(null);

  const isHeader = variant === 'header';
  const compactHeader = useHeaderSmallScreen();
  const guestSignInIconOnly = isHeader && guestMenu && compactHeader;
  const signedIn = configured && profile && !isAnonymous;

  // Guest and member render the menu from different triggers. A session that
  // flips underneath an open panel (cross-tab sign-in) would leave it anchored
  // to a button that no longer exists — invisible, and unclosable by click.
  // Declared before the callback-error effect so that one still wins.
  const wasSignedIn = useRef(Boolean(signedIn));
  useEffect(() => {
    if (wasSignedIn.current === Boolean(signedIn)) return;
    wasSignedIn.current = Boolean(signedIn);
    setMenuOpen(false);
  }, [signedIn]);

  // The page's primary entry point owns page-wide signals; the sign-in panel
  // itself lives in the app-wide AuthDialogHost, so several mounted buttons
  // can never answer one signal with two panels.
  const isPrimaryEntry = useAuthEntryHost(promptPriority);

  // Signed-out callback errors reopen the panel from the dialog host; the menu
  // is anchored here, so only this half stays local.
  useEffect(() => {
    if (!authCallbackError || !signedIn || !isPrimaryEntry) return;
    setMenuOpen(true);
  }, [authCallbackError, isPrimaryEntry, signedIn]);

  // The panel is app-wide. "Open" on this button means the visitor clicked it
  // (anchored popover). An unanchored prompt still has to close the guest menu.
  const authRequest = useAuthDialogRequest();
  const authOpen = authRequest?.anchorRef === signInRef;

  useEffect(() => {
    if (authRequest) setMenuOpen(false);
  }, [authRequest]);

  const openSignInPanel = () => {
    setMenuOpen(false);
    openAuthDialog({
      anchorRef: signInRef,
      source: 'auth-button',
      ...(signInTab ? { tab: signInTab } : {}),
    });
  };

  if (loading) {
    if (isHeader && guestMenu) {
      return (
        <span className={cn('relative inline-flex text-ink3', className)} aria-hidden>
          <span className="auth-button-combo auth-button-combo--header invisible inline-flex h-8 items-stretch overflow-hidden rounded-full bg-accent text-[var(--accent-contrast)]">
            <span className="auth-button-combo__menu grid w-9 shrink-0 place-items-center">
              <CircleUserRoundIcon className="h-4 w-4" />
            </span>
            <span className="auth-button-combo__divider" />
            <span
              className={cn(
                'auth-button-combo__signin auth-button--header inline-flex items-center text-[length:max(12px,var(--fs-xs,0.75rem))] font-medium',
                guestSignInIconOnly
                  ? 'grid w-9 shrink-0 place-items-center px-0'
                  : 'px-2.5 sm:px-3 sm:text-sm',
              )}
            >
              {guestSignInIconOnly ? (
                <LogInIcon className="h-4 w-4" aria-hidden />
              ) : (
                (signInLabel ?? s.signIn)
              )}
            </span>
          </span>
          <span className="auth-button-loading absolute inset-0 grid place-items-center">
            <Loader2Icon className="h-4 w-4 animate-spin" />
          </span>
        </span>
      );
    }
    return (
      <span
        className={cn(
          'auth-button-loading inline-grid place-items-center text-ink3',
          isHeader ? 'h-8 w-8' : 'h-9 w-9',
          className,
        )}
        aria-hidden
      >
        <Loader2Icon className="h-4 w-4 animate-spin" />
      </span>
    );
  }

  if (signedIn) {
    return (
      <div
        className={cn('auth-button-wrap relative', className)}
        onPointerEnter={warmAuthPopover}
        onFocus={warmAuthPopover}
      >
        <button
          tabIndex={0}
          ref={anchorRef}
          type="button"
          aria-expanded={menuOpen}
          aria-haspopup="dialog"
          onClick={() => {
            if (menuOpen) clearAuthCallbackError();
            setMenuOpen(!menuOpen);
          }}
          className={cn(
            'auth-button auth-button--user inline-flex items-center gap-2 border border-edge/80 bg-[var(--surface-glass,var(--panel2))] px-2 text-ink3 shadow-theme-xs backdrop-blur-sm [-webkit-backdrop-filter:blur(8px)] transition-[color,background-color,border-color,box-shadow,transform] hover:border-accent/40 hover:bg-panel hover:text-ink hover:shadow-theme-sm active:scale-95 touch-manipulation',
            isHeader ? 'auth-button--header h-8 min-h-0 rounded-full py-0' : 'min-h-9 rounded-xl',
            menuOpen && 'auth-button--open border-accent/40 ring-2 ring-accent/15',
            compact ? 'max-w-[8rem]' : isHeader ? 'max-w-[8rem] sm:max-w-[13rem]' : 'max-w-[10rem]',
          )}
          aria-label={profile.display_name.trim() || 'Account menu'}
          title={profile.display_name.trim() || 'Account menu'}
        >
          <AccountAvatar
            seed={profile.avatar_seed}
            name={profile.display_name}
            size={isHeader ? 20 : 24}
          />
          {!compact && !isHeader ? (
            <span className="truncate text-sm font-semibold text-ink">{profile.display_name}</span>
          ) : null}
          {isHeader && !compact ? (
            <span className="hidden truncate text-[length:max(12px,var(--fs-xs,0.75rem))] font-medium text-ink sm:inline">
              {profile.display_name}
            </span>
          ) : null}
        </button>
        {menuOpen ? (
          <Suspense fallback={null}>
            <AuthUserMenu
              open
              onClose={() => {
                setMenuOpen(false);
                clearAuthCallbackError();
              }}
              anchorRef={anchorRef}
              {...(onOpenProfile ? { onOpenProfile } : {})}
            />
          </Suspense>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={cn('auth-button-wrap relative flex items-center gap-1.5', className)}
      onPointerEnter={warmAuthPopover}
      onFocus={warmAuthPopover}
    >
      {authUnavailable ? (
        <span
          className="hidden max-w-[9rem] truncate text-[length:var(--fs-2xs)] text-warn sm:inline"
          title="Sign-in status could not be verified. You may already be signed in — retry shortly."
        >
          Auth offline
        </span>
      ) : null}
      {onOpenProfile ? (
        <button
          tabIndex={0}
          type="button"
          title={s.stats}
          aria-label={s.stats}
          onClick={onOpenProfile}
          className="auth-button auth-button--stats grid h-9 w-9 place-items-center rounded-xl border border-edge/80 bg-[var(--surface-glass,var(--panel))] text-ink3 shadow-theme-xs backdrop-blur-sm [-webkit-backdrop-filter:blur(8px)] transition-[color,background-color,border-color,box-shadow,transform] hover:border-accent/40 hover:bg-panel2 hover:text-ink hover:shadow-theme-sm active:scale-95 touch-manipulation"
        >
          {profile ? (
            <AccountAvatar seed={profile.avatar_seed} name={profile.display_name} size={24} />
          ) : (
            <TrophyIcon className="h-4 w-4" />
          )}
        </button>
      ) : null}
      {guestMenu ? (
        <div
          ref={comboRef}
          className={cn(
            'auth-button-combo inline-flex items-stretch overflow-hidden rounded-full bg-accent text-[var(--accent-contrast)] shadow-theme-xs transition-shadow hover:shadow-theme-sm',
            isHeader && 'auth-button-combo--header h-8',
          )}
          role="group"
          aria-label="Account"
        >
          <button
            tabIndex={0}
            type="button"
            aria-label="Account menu"
            title="Account menu"
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            onClick={() => {
              if (authOpen) return;
              setMenuOpen((open) => !open);
            }}
            className={cn(
              'auth-button-combo__menu grid w-9 shrink-0 place-items-center transition-transform active:scale-95 touch-manipulation',
              menuOpen && 'auth-button-combo__menu--open',
            )}
          >
            <CircleUserRoundIcon className="h-4 w-4" />
          </button>
          <span className="auth-button-combo__divider" aria-hidden />
          <button
            tabIndex={0}
            ref={signInRef}
            type="button"
            aria-label={signInLabel ?? s.signIn}
            aria-expanded={authOpen}
            aria-haspopup="dialog"
            title={
              authUnavailable ? 'Sign-in status could not be verified. Retry shortly.' : undefined
            }
            onClick={openSignInPanel}
            className={cn(
              'auth-button-combo__signin auth-button--header inline-flex items-center text-[length:max(12px,var(--fs-xs,0.75rem))] font-medium transition-transform active:scale-95 touch-manipulation',
              guestSignInIconOnly
                ? 'grid w-9 shrink-0 place-items-center px-0'
                : 'px-2.5 sm:px-3 sm:text-sm',
              authOpen && 'auth-button--open',
            )}
          >
            {guestSignInIconOnly ? (
              <LogInIcon className="h-4 w-4" aria-hidden />
            ) : (
              (signInLabel ?? s.signIn)
            )}
          </button>
        </div>
      ) : (
        <button
          tabIndex={0}
          ref={signInRef}
          type="button"
          aria-label={signInLabel ?? s.signIn}
          aria-expanded={authOpen}
          aria-haspopup="dialog"
          title={
            authUnavailable ? 'Sign-in status could not be verified. Retry shortly.' : undefined
          }
          onClick={openSignInPanel}
          className={cn(
            'auth-button auth-button--signin inline-flex items-center gap-1.5 bg-accent text-[var(--accent-contrast)] transition-[color,background-color,box-shadow,opacity,transform] touch-manipulation',
            isHeader
              ? 'auth-button--header h-8 shrink-0 rounded-full px-2.5 text-[length:max(12px,var(--fs-xs,0.75rem))] font-medium hover:opacity-90 sm:gap-1.5 sm:px-3 sm:text-sm'
              : cn(
                  'min-h-9 rounded-xl text-sm font-semibold',
                  'shadow-[0_1px_2px_hsl(0_0%_0%/0.1),0_2px_8px_color-mix(in_srgb,var(--accent)_20%,transparent)]',
                  'hover:opacity-95 active:scale-[0.98]',
                  compact ? 'h-9 w-9 justify-center px-0 lg:h-auto lg:w-auto lg:px-2.5' : 'px-3.5',
                ),
            authOpen &&
              !isHeader &&
              'auth-button--open ring-2 ring-accent/30 ring-offset-2 ring-offset-bg',
            authOpen && isHeader && 'auth-button--open opacity-90',
          )}
        >
          <LogInIcon className="h-3.5 w-3.5 shrink-0 opacity-90" />
          <span
            className={isHeader ? 'hidden sm:inline' : compact ? 'hidden lg:inline' : undefined}
          >
            {signInLabel ?? s.signIn}
          </span>
        </button>
      )}
      {guestMenu && menuOpen ? (
        <Suspense fallback={null}>
          <AuthUserMenu
            open
            onClose={() => setMenuOpen(false)}
            anchorRef={comboRef}
            onRequestSignIn={openSignInPanel}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
