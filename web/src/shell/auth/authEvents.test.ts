/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import {
  accountEntryDeepLinkTab,
  clearSignInDeepLink,
  promptSignIn,
  signInDeepLinkRequested,
} from './authEvents';

vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: vi.fn(),
}));

describe('sign-in deep links', () => {
  afterEach(() => vi.restoreAllMocks());

  it('recognises only the explicit login request', () => {
    expect(signInDeepLinkRequested('?auth=login')).toBe(true);
    expect(signInDeepLinkRequested('?auth=signup')).toBe(false);
    expect(signInDeepLinkRequested('')).toBe(false);
  });

  it('preserves which account-entry tab a deep link requested', () => {
    expect(accountEntryDeepLinkTab('?auth=login')).toBe('login');
    expect(accountEntryDeepLinkTab('?auth=signup')).toBe('signup');
    expect(accountEntryDeepLinkTab('?auth=success')).toBeNull();
  });

  it('removes auth=login without dropping other URL state', () => {
    window.history.replaceState({}, '', '/?auth=login&next=%2Flearn#resume');
    clearSignInDeepLink();
    expect(`${location.pathname}${location.search}${location.hash}`).toBe('/#resume');
  });

  it('removes auth=signup without dropping the public Run continuation', () => {
    window.history.replaceState(
      {},
      '',
      '/learn/studio?item=two-sum-sorted&focus=problem&auth=signup&recall=public',
    );
    clearSignInDeepLink();
    expect(`${location.pathname}${location.search}`).toBe(
      '/learn/studio?item=two-sum-sorted&focus=problem&recall=public',
    );
  });
});

describe('promptSignIn', () => {
  afterEach(() => vi.mocked(openAuthDialog).mockReset());

  it('opens the unanchored sign-in dialog', () => {
    promptSignIn();
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'login', source: 'prompt' });
  });
});
