/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PublicCredential } from '@linearbits/shared/api/credentialsApi';

const fetchPublicCredential = vi.hoisted(() => vi.fn());
const goHome = vi.fn();
const enterCertifications = vi.fn();
const navigateToAppUrl = vi.fn();
const usePageSeo = vi.hoisted(() => vi.fn());
const writeClipboardText = vi.hoisted(() => vi.fn());

vi.mock('@linearbits/shared/api/credentialsApi', () => ({
  fetchPublicCredential: (...args: unknown[]) => fetchPublicCredential(...args),
}));

vi.mock('@linearbits/shared/api/appLinks', () => ({
  absoluteVerifyUrl: (slug: string) => `https://example.test/verify/${slug}`,
}));

vi.mock('@/hooks/useDocumentTitle', () => ({
  usePageSeo: (...args: unknown[]) => usePageSeo(...args),
}));

vi.mock('@/platform/clipboard', () => ({
  writeClipboardText: (...args: unknown[]) => writeClipboardText(...args),
}));

vi.mock('@/store/workspace', () => {
  const workspace = () => ({ goHome, enterCertifications, navigateToAppUrl });
  return {
    useWorkspace: workspace,
    useWorkspaceNavigation: workspace,
    useWorkspaceChrome: workspace,
    useWorkspaceAppearance: workspace,
  };
});

vi.mock('@/lib/navigation/appRoute', async () => {
  const actual = await vi.importActual<typeof import('@/lib/navigation/appRoute')>(
    '@/lib/navigation/appRoute',
  );
  return {
    ...actual,
    subscribeAppUrl: () => () => undefined,
  };
});

import { VerifyCredentialPage } from './VerifyCredentialPage';

const issued: PublicCredential = {
  status: 'issued',
  subjectKind: 'certification',
  subjectId: 'dsa-foundations',
  contentVersion: '2026.08',
  issuedAt: '2026-08-01T12:00:00Z',
  signingKeyId: 'key-1',
  evidenceHashHex: 'abc',
  jws: 'jws',
  holder: { displayName: 'Alex', username: 'alex' },
  evidence: {
    rulesVersion: '2026.08',
    problemsSolved: 25,
    coursesCompleted: 1,
  },
};

describe('VerifyCredentialPage', () => {
  beforeEach(() => {
    fetchPublicCredential.mockReset();
    goHome.mockClear();
    enterCertifications.mockClear();
    navigateToAppUrl.mockClear();
    usePageSeo.mockClear();
    writeClipboardText.mockReset();
    window.history.replaceState({}, '', '/verify/demo-slug');
  });

  it('renders an issued certification credential', async () => {
    fetchPublicCredential.mockResolvedValue({ ok: true, status: 200, data: issued });
    render(<VerifyCredentialPage />);
    expect(screen.getByText(/Checking credential/i)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'DSA Foundations' })).toBeTruthy();
    });
    expect(screen.getByText(/Alex/)).toBeTruthy();
    expect(screen.getByText('25')).toBeTruthy();
    expect(screen.getByText('Issued')).toBeTruthy();
    expect(screen.getByLabelText('Signature details').textContent).toContain(issued.signingKeyId);
    expect(screen.getByLabelText('Signature details').textContent).toContain(
      issued.evidenceHashHex,
    );
    expect(fetchPublicCredential).toHaveBeenCalledWith('demo-slug');
  });

  it('renders a not-found state only for a definitive 404', async () => {
    fetchPublicCredential.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    render(<VerifyCredentialPage />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /not found/i })).toBeTruthy();
    });
  });

  it('renders a retryable error, not "not found", when the service is unreachable', async () => {
    // This page is a recruiter-facing trust surface: a Wi-Fi blip must never
    // tell a third party that a valid credential is fake.
    fetchPublicCredential.mockResolvedValueOnce({ ok: false, status: 0, error: 'network' });
    fetchPublicCredential.mockResolvedValueOnce({ ok: true, status: 200, data: issued });
    render(<VerifyCredentialPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Could not check/i })).toBeTruthy();
    });
    expect(screen.queryByRole('heading', { name: /not found/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'DSA Foundations' })).toBeTruthy();
    });
    expect(fetchPublicCredential).toHaveBeenCalledTimes(2);
  });

  it('renders an intentional verifier landing without requesting a missing slug', async () => {
    window.history.replaceState({}, '', '/verify');
    render(<VerifyCredentialPage />);

    expect(
      await screen.findByRole('heading', { name: 'Verify a LinearBits credential' }),
    ).toBeTruthy();
    expect(screen.queryByText(/No public credential matches/i)).toBeNull();
    expect(screen.queryByText(/invalid, expired/i)).toBeNull();
    expect(fetchPublicCredential).not.toHaveBeenCalled();
    expect(usePageSeo).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: 'Verify credential · LinearBits',
        robots: 'noindex,nofollow',
      }),
    );
  });

  it('rejects a malformed verifier path without fetching its embedded slug', async () => {
    window.history.replaceState({}, '', '/verify/demo-slug/extra');
    render(<VerifyCredentialPage />);

    expect(await screen.findByRole('heading', { name: /not found/i })).toBeTruthy();
    expect(fetchPublicCredential).not.toHaveBeenCalled();
  });

  it('renders a revoked state', async () => {
    fetchPublicCredential.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...issued, status: 'revoked' },
    });
    render(<VerifyCredentialPage />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /revoked/i })).toBeTruthy();
    });
    expect(screen.getByText('Revoked')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy verify link' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Share to LinkedIn' })).toBeNull();
  });

  it('loads the credential selected by browser back or forward navigation', async () => {
    fetchPublicCredential.mockResolvedValue({ ok: true, status: 200, data: issued });
    render(<VerifyCredentialPage />);
    await waitFor(() => expect(fetchPublicCredential).toHaveBeenCalledWith('demo-slug'));

    act(() => {
      window.history.pushState({}, '', '/verify/next-slug');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await waitFor(() => expect(fetchPublicCredential).toHaveBeenLastCalledWith('next-slug'));
  });

  it('does not report an old credential link copied after the route changes', async () => {
    let finishCopy: (() => void) | undefined;
    fetchPublicCredential.mockResolvedValue({ ok: true, status: 200, data: issued });
    writeClipboardText.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishCopy = resolve;
      }),
    );
    render(<VerifyCredentialPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Copy verify link' }));

    act(() => {
      window.history.pushState({}, '', '/verify/next-slug');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await waitFor(() => expect(fetchPublicCredential).toHaveBeenLastCalledWith('next-slug'));
    await act(async () => {
      finishCopy?.();
      await Promise.resolve();
    });

    expect(await screen.findByRole('button', { name: 'Copy verify link' })).toBeTruthy();
    expect(screen.queryByText('Link copied')).toBeNull();
  });
});
