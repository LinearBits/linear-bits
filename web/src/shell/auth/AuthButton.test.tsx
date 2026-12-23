/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';

const auth = vi.hoisted(() => ({
  clearAuthCallbackError: vi.fn(),
  profile: { id: 'profile-1', display_name: 'Sam', avatar_seed: 'sam' } as {
    id: string;
    display_name: string;
    avatar_seed: string;
  } | null,
  loading: false,
  isAnonymous: false,
  authCallbackError: 'identity_conflict' as string | null,
}));
const capturePublicProblemActivation = vi.hoisted(() => vi.fn());
const layout = vi.hoisted(() => ({ compactHeader: false }));

vi.mock('@/store/acquisition/publicProblemActivation', () => ({
  capturePublicProblemActivation,
}));

vi.mock('@/shell/AppHeaderContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shell/AppHeaderContext')>()),
  useHeaderSmallScreen: () => layout.compactHeader,
}));

const authState = () => ({
  configured: true,
  loading: auth.loading,
  authUnavailable: false,
  profile: auth.profile,
  isAnonymous: auth.isAnonymous,
  authCallbackError: auth.authCallbackError,
  clearAuthCallbackError: auth.clearAuthCallbackError,
});

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => authState(),
  useAuthOptional: () => authState(),
}));

vi.mock('./AuthPopover', () => ({
  AuthPopover: ({
    open,
    onOpenChange,
    initialTab,
    anchorRef,
  }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    initialTab?: string;
    anchorRef?: { current: HTMLElement | null };
  }) =>
    open ? (
      <button
        tabIndex={0}
        type="button"
        data-testid="auth-popover-open"
        data-tab={initialTab}
        data-anchor={
          !anchorRef?.current
            ? 'dialog'
            : anchorRef.current.className.includes('auth-button--header')
              ? 'header'
              : 'other'
        }
        onClick={() => onOpenChange(false)}
      >
        Close sign in
      </button>
    ) : null,
  AuthUserMenu: ({ open, onRequestSignIn }: { open: boolean; onRequestSignIn?: () => void }) =>
    open ? (
      <div data-testid="account-menu-open">
        {onRequestSignIn ? (
          <button tabIndex={0} type="button" onClick={onRequestSignIn}>
            Menu sign in
          </button>
        ) : null}
      </div>
    ) : null,
}));

import { AuthButton } from './AuthButton';
import { AuthDialogHost } from './AuthDialogHost';
import { AUTH_ENTRY_PRIORITY, promptSignIn } from './authEvents';
import { openAuthDialog, resetAuthDialogForTests } from '@/platform/session/authDialogStore';

function signedOut(): void {
  auth.profile = null;
  auth.loading = false;
  auth.isAnonymous = true;
  auth.authCallbackError = null;
}

beforeEach(() => {
  layout.compactHeader = false;
});

describe('AuthDialogHost', () => {
  beforeEach(() => {
    resetAuthDialogForTests();
    auth.clearAuthCallbackError.mockClear();
    capturePublicProblemActivation.mockClear();
    signedOut();
    window.history.replaceState({}, '', '/');
  });

  it('opens the signup tab and captures a public recall continuation', async () => {
    window.history.replaceState(
      {},
      '',
      '/learn/studio?item=two-sum-sorted&focus=problem&auth=signup&recall=public',
    );

    render(<AuthDialogHost />);

    expect((await screen.findByTestId('auth-popover-open')).getAttribute('data-tab')).toBe(
      'signup',
    );
    expect(capturePublicProblemActivation).toHaveBeenCalledOnce();
  });

  it('opens the panel from the stable login deep-link and consumes it on close', async () => {
    window.history.replaceState({}, '', '/?auth=login&next=%2Flearn');

    render(<AuthDialogHost />);
    fireEvent.click(await screen.findByTestId('auth-popover-open'));

    expect(screen.queryByTestId('auth-popover-open')).toBeNull();
    expect(new URLSearchParams(window.location.search).get('auth')).toBeNull();
    expect(new URLSearchParams(window.location.search).get('next')).toBeNull();
  });

  it('opens the panel once for a signed-out provider callback error', async () => {
    auth.authCallbackError = 'identity_conflict';

    render(<AuthDialogHost />);

    await waitFor(() => expect(screen.getAllByTestId('auth-popover-open')).toHaveLength(1));
  });

  it('dismisses the panel as soon as the session is signed in', async () => {
    const { rerender } = render(<AuthDialogHost />);
    act(() => {
      openAuthDialog({ tab: 'login' });
    });
    expect(await screen.findByTestId('auth-popover-open')).toBeTruthy();

    auth.profile = { id: 'profile-1', display_name: 'Sam', avatar_seed: 'sam' };
    auth.isAnonymous = false;
    rerender(<AuthDialogHost />);

    expect(screen.queryByTestId('auth-popover-open')).toBeNull();
  });

  it('stays open for somebody signed in who is asked to sign in again', async () => {
    auth.profile = { id: 'profile-1', display_name: 'Sam', avatar_seed: 'sam' };
    auth.isAnonymous = false;
    const onClose = vi.fn();
    render(<AuthDialogHost />);
    act(() => {
      openAuthDialog({ tab: 'login', signInAgain: true, onClose });
    });

    fireEvent.click(await screen.findByTestId('auth-popover-open'));

    expect(onClose).toHaveBeenCalledExactlyOnceWith({ signedIn: false });
  });

  it('reports the session state at close to the caller that opened it', async () => {
    const onClose = vi.fn();
    render(<AuthDialogHost />);
    act(() => {
      openAuthDialog({ tab: 'signup', onClose });
    });

    fireEvent.click(await screen.findByTestId('auth-popover-open'));

    expect(onClose).toHaveBeenCalledWith({ signedIn: false });
  });
});

describe('AuthButton callback handling', () => {
  beforeEach(() => {
    resetAuthDialogForTests();
    auth.clearAuthCallbackError.mockClear();
    auth.profile = { id: 'profile-1', display_name: 'Sam', avatar_seed: 'sam' };
    auth.isAnonymous = false;
    auth.authCallbackError = 'identity_conflict';
    capturePublicProblemActivation.mockClear();
    window.history.replaceState({}, '', '/');
  });

  it('opens the account menu when a signed-in provider-link callback fails', async () => {
    render(<AuthButton />);
    await waitFor(() => expect(screen.getByTestId('account-menu-open')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Sam' }));
    expect(auth.clearAuthCallbackError).toHaveBeenCalledTimes(1);
  });

  it('opens exactly one account menu with several buttons mounted', async () => {
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <AuthButton variant="header" promptPriority={AUTH_ENTRY_PRIORITY.header} />
        <AuthButton />
      </RuntimeProvider>,
    );

    await waitFor(() => expect(screen.getAllByTestId('account-menu-open')).toHaveLength(1));
  });

  it('labels the account button when the display name is empty', () => {
    auth.profile = { id: 'profile-1', display_name: '   ', avatar_seed: 'sam' };
    auth.authCallbackError = null;
    render(<AuthButton />);
    expect(screen.getByRole('button', { name: 'Account menu' })).toBeTruthy();
  });
});

describe('sign-in entry routing', () => {
  beforeEach(() => {
    resetAuthDialogForTests();
    signedOut();
    capturePublicProblemActivation.mockClear();
    window.history.replaceState({}, '', '/');
  });

  it('opens one panel however many sign-in buttons are mounted', async () => {
    render(
      <>
        <AuthDialogHost />
        <AuthButton variant="header" promptPriority={AUTH_ENTRY_PRIORITY.header} />
        <AuthButton />
      </>,
    );

    act(() => promptSignIn());

    await waitFor(() => expect(screen.getAllByTestId('auth-popover-open')).toHaveLength(1));
  });

  it('opens a prompt as the centered sign-in dialog', async () => {
    render(
      <>
        <AuthDialogHost />
        <AuthButton />
        <AuthButton variant="header" promptPriority={AUTH_ENTRY_PRIORITY.header} />
      </>,
    );

    act(() => promptSignIn());

    const popover = await screen.findByTestId('auth-popover-open');
    expect(popover.getAttribute('data-anchor')).toBe('dialog');
  });

  it('leaves an open panel alone when a higher-priority entry mounts later', async () => {
    const { rerender } = render(
      <>
        <AuthDialogHost />
        <AuthButton />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect((await screen.findByTestId('auth-popover-open')).getAttribute('data-anchor')).toBe(
      'other',
    );

    rerender(
      <>
        <AuthDialogHost />
        <AuthButton />
        <AuthButton variant="header" promptPriority={AUTH_ENTRY_PRIORITY.header} />
      </>,
    );

    const popovers = screen.getAllByTestId('auth-popover-open');
    expect(popovers).toHaveLength(1);
    expect(popovers[0]?.getAttribute('data-anchor')).toBe('other');
  });

  it('shows an icon-only Sign in half of the guest combo on compact header widths', () => {
    layout.compactHeader = true;
    render(<AuthButton guestMenu variant="header" promptPriority={AUTH_ENTRY_PRIORITY.header} />);

    const signIn = screen.getByRole('button', { name: 'Sign in' });
    expect(signIn.textContent).toBe('');
    expect(signIn.querySelector('svg')).toBeTruthy();
    layout.compactHeader = false;
  });

  it('splits guest chrome into an account-menu dropdown and a Sign in action', async () => {
    render(
      <>
        <AuthDialogHost />
        <AuthButton guestMenu variant="header" promptPriority={AUTH_ENTRY_PRIORITY.header} />
      </>,
    );

    const combo = screen.getByRole('group', { name: 'Account' });
    const menuButton = screen.getByRole('button', { name: 'Account menu' });
    const signIn = screen.getByRole('button', { name: 'Sign in' });

    expect(combo.contains(menuButton)).toBe(true);
    expect(combo.contains(signIn)).toBe(true);
    expect(combo.querySelector('.auth-button-combo__divider')).toBeTruthy();

    fireEvent.click(menuButton);
    expect(await screen.findByTestId('account-menu-open')).toBeTruthy();
    expect(screen.queryByTestId('auth-popover-open')).toBeNull();
  });

  it('reserves the responsive guest pill geometry while the header identity loads', () => {
    auth.loading = true;
    const { container } = render(<AuthButton guestMenu variant="header" />);

    const placeholder = container.querySelector('.auth-button-loading');
    const reservedCombo = container.querySelector('.auth-button-combo.invisible');
    expect(placeholder?.classList.contains('absolute')).toBe(true);
    expect(reservedCombo?.parentElement?.contains(placeholder)).toBe(true);
    expect(reservedCombo?.querySelector('.auth-button-combo__menu')).toBeTruthy();
    expect(reservedCombo?.querySelector('.auth-button-combo__divider')).toBeTruthy();
    expect(reservedCombo?.querySelector('.auth-button-combo__signin')?.textContent).toBe('Sign in');
  });

  it('opens sign-in from the combo without leaving the account menu up', async () => {
    render(
      <>
        <AuthDialogHost />
        <AuthButton guestMenu variant="header" promptPriority={AUTH_ENTRY_PRIORITY.header} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByTestId('account-menu-open')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Sign in$/ }));

    expect(await screen.findByTestId('auth-popover-open')).toBeTruthy();
    expect(screen.queryByTestId('account-menu-open')).toBeNull();
  });

  it('opens a prompt as the centered dialog and closes the guest menu', async () => {
    render(
      <>
        <AuthDialogHost />
        <AuthButton guestMenu variant="header" promptPriority={AUTH_ENTRY_PRIORITY.header} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByTestId('account-menu-open')).toBeTruthy();

    act(() => promptSignIn());

    await waitFor(() => expect(screen.getByTestId('auth-popover-open')).toBeTruthy());
    expect(screen.queryByTestId('account-menu-open')).toBeNull();
    expect(screen.getByTestId('auth-popover-open').getAttribute('data-anchor')).toBe('dialog');
  });

  it('does not stack a second panel over one that is already open', async () => {
    render(
      <>
        <AuthDialogHost />
        <AuthButton variant="header" promptPriority={AUTH_ENTRY_PRIORITY.header} />
      </>,
    );
    // A locked-item prompt already has the panel up, on the signup tab.
    act(() => {
      openAuthDialog({ tab: 'signup', source: 'locked-item' });
    });
    await screen.findByTestId('auth-popover-open');

    act(() => promptSignIn());

    const popovers = screen.getAllByTestId('auth-popover-open');
    expect(popovers).toHaveLength(1);
    expect(popovers[0]?.getAttribute('data-tab')).toBe('signup');
  });

  it('opens the signup tab when a conversion CTA asks for it', async () => {
    render(
      <>
        <AuthDialogHost />
        <AuthButton signInLabel="Sign in free" signInTab="signup" />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect((await screen.findByTestId('auth-popover-open')).getAttribute('data-tab')).toBe(
      'signup',
    );
  });
});
