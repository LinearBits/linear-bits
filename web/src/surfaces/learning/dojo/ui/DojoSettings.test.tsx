// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { access, auth, fetchResult, resetAllDojoProgress, suspendDojoProgressSync } = vi.hoisted(
  () => ({
    access: { canMark: false, canSave: true, savesToAccount: false, pending: false },
    auth: {
      current: null as { userId: string | null; isAnonymous: boolean; loading: boolean } | null,
    },
    fetchResult: vi.fn(),
    resetAllDojoProgress: vi.fn(),
    suspendDojoProgressSync: vi.fn(),
  }),
);

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.current }));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  platformFetchResult: fetchResult,
}));
vi.mock('@/store/dojo/dojoProgressExport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/dojo/dojoProgressExport')>()),
  resetAllDojoProgress,
}));
vi.mock('@/store/dojo/dojoProgressSync', () => ({ suspendDojoProgressSync }));
vi.mock('@/store/dojo/dojoShell', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/dojo/dojoShell')>();
  return {
    ...actual,
    useDojoShell: () => ({
      theme: 'light',
      setTheme: vi.fn(),
      accentId: actual.DOJO_ACCENTS[0]!.id,
      setAccent: vi.fn(),
    }),
  };
});

import { DojoSettings } from './DojoSettings';

function eraseAll() {
  fireEvent.click(screen.getByRole('button', { name: 'Reset all progress' }));
  fireEvent.click(screen.getByRole('button', { name: 'Erase all' }));
}

beforeEach(() => {
  auth.current = { userId: 'learner-1', isAnonymous: false, loading: false };
  access.canMark = false;
  access.canSave = true;
  access.savesToAccount = false;
  access.pending = false;
  fetchResult.mockReset();
  resetAllDojoProgress.mockReset();
  suspendDojoProgressSync.mockReset();
});

afterEach(() => cleanup());

describe('DojoSettings reset', () => {
  it('erases the account copy before the local one for a signed-in learner', async () => {
    fetchResult.mockResolvedValue({ ok: true, status: 200, data: { cleared: 2 } });
    render(<DojoSettings />);
    eraseAll();

    await waitFor(() => expect(resetAllDojoProgress).toHaveBeenCalledOnce());
    expect(fetchResult).toHaveBeenCalledWith('/api/dojo/progress', { method: 'DELETE' });
    expect(suspendDojoProgressSync.mock.invocationCallOrder[0]).toBeLessThan(
      resetAllDojoProgress.mock.invocationCallOrder[0]!,
    );
  });

  it('keeps local progress and says so when the account reset fails', async () => {
    fetchResult.mockResolvedValue({ ok: false, status: 503, error: 'down', retryable: true });
    render(<DojoSettings />);
    eraseAll();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(resetAllDojoProgress).not.toHaveBeenCalled();
    expect(suspendDojoProgressSync).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: 'Erase all' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('keeps the local-only reset for a guest', async () => {
    auth.current = { userId: null, isAnonymous: true, loading: false };
    render(<DojoSettings />);
    eraseAll();

    await waitFor(() => expect(resetAllDojoProgress).toHaveBeenCalledOnce());
    expect(fetchResult).not.toHaveBeenCalled();
  });
});

describe('DojoSettings sync copy', () => {
  // Dojo progress sync is Pro-only (useDojoProgressSync gates on personalization).
  it('tells a Free account its progress stays on this device', () => {
    render(<DojoSettings />);

    expect(screen.getByText(/On Free, Dojo progress stays on this device/)).toBeTruthy();
    expect(screen.getByText(/On Free, nothing leaves this device/)).toBeTruthy();
    expect(screen.queryByText(/Syncing to/)).toBeNull();
  });

  it('tells a Pro account its progress syncs to the account', () => {
    access.canMark = true;
    access.savesToAccount = true;
    render(<DojoSettings />);

    expect(screen.getByText(/Syncing to your LinearBits account/)).toBeTruthy();
    expect(screen.getByText(/Module mastery also syncs to your LinearBits account/)).toBeTruthy();
    expect(screen.queryByText(/stays on this device/)).toBeNull();
  });

  it('does not promise sync to a Pro account that keeps learning on this device', () => {
    access.canMark = true;
    render(<DojoSettings />);

    expect(screen.queryByText(/Syncing to/)).toBeNull();
    expect(screen.queryByText(/Module mastery also syncs/)).toBeNull();
  });

  it('does not promise sync while the plan is still loading', () => {
    access.canMark = true;
    access.savesToAccount = true;
    access.pending = true;
    render(<DojoSettings />);

    expect(screen.queryByText(/Syncing to/)).toBeNull();
  });

  it('tells a guest that only Pro syncs', () => {
    auth.current = { userId: null, isAnonymous: true, loading: false };
    access.canMark = true;
    access.savesToAccount = true;
    render(<DojoSettings />);

    expect(screen.getByText(/Dojo progress stays on this device. With Pro, it syncs/)).toBeTruthy();
    expect(screen.queryByText(/Syncing to/)).toBeNull();
  });
});
