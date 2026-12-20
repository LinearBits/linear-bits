/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import {
  accountEntryDeepLinkTab,
  clearSignInDeepLink,
  finishSignInDeepLink,
  promptSignIn,
  signInDeepLinkRequested,
  signInReturnPath,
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

describe('the page a sign-in was opened for', () => {
  it('opens it once signed in', () => {
    window.history.replaceState({}, '', '/?auth=login&next=%2Ferp%2Fpos%2Fsell%3Ftill%3D1');
    finishSignInDeepLink();
    expect(`${location.pathname}${location.search}`).toBe('/erp/pos/sell?till=1');
  });

  it('leaves the next of any other page alone', () => {
    window.history.replaceState({}, '', '/erp/sales?next=%2Ferp%2Fpos');
    finishSignInDeepLink();
    expect(location.pathname).toBe('/erp/sales');
  });

  it('stays in this app', () => {
    for (const next of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      'erp',
      'javascript:alert(1)',
      '/login',
      '',
    ])
      expect(signInReturnPath(`?next=${encodeURIComponent(next)}`)).toBeNull();
  });
});

describe('promptSignIn', () => {
  afterEach(() => vi.mocked(openAuthDialog).mockReset());

  it('opens the unanchored sign-in dialog', () => {
    promptSignIn();
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'login', source: 'prompt' });
  });
});
