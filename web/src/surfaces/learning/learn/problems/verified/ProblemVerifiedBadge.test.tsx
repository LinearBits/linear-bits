/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import {
  resetProblemVerificationsForTests,
  setProblemVerification,
} from '@/lib/problem/problemVerificationStore';
import { resetProblemVerificationsLoaderForTests } from '@/shell/config/loadProblemVerifications';
import { ProblemVerifiedBadge } from './ProblemVerifiedBadge';

const fetchResult = vi.hoisted(() => vi.fn());
vi.mock('@/platform', () => ({ platformFetchResult: fetchResult }));

let runtime: AppRuntime;
const renderWithRuntime = (ui: ReactNode) =>
  render(<RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>);

beforeEach(() => {
  runtime = createTestRuntime();
});

afterEach(() => {
  cleanup();
  fetchResult.mockReset();
  resetProblemVerificationsForTests();
  resetProblemVerificationsLoaderForTests(runtime);
});

describe('ProblemVerifiedBadge', () => {
  it('shows the seal once the public mirror lists the problem, and fetches it once', async () => {
    fetchResult.mockResolvedValue({
      ok: true,
      data: { verifications: [{ itemId: 'two-sum', verifiedAt: '2026-10-29T12:00:00Z' }] },
    });
    renderWithRuntime(
      <>
        <ProblemVerifiedBadge itemId="two-sum" variant="pill" />
        <ProblemVerifiedBadge itemId="two-sum" />
        <ProblemVerifiedBadge itemId="three-sum" />
      </>,
    );
    await waitFor(() => expect(screen.getAllByRole('img', { name: /Verified/ })).toHaveLength(2));
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(fetchResult).toHaveBeenCalledTimes(1);
    expect(fetchResult).toHaveBeenCalledWith('/api/problem-verifications');
  });

  it('renders nothing for an unverified problem or a failed mirror, and follows staff writes', async () => {
    fetchResult.mockResolvedValue({ ok: false, error: 'down' });
    renderWithRuntime(<ProblemVerifiedBadge itemId="two-sum" />);
    await waitFor(() => expect(fetchResult).toHaveBeenCalled());
    expect(screen.queryByRole('img')).toBeNull();

    act(() => setProblemVerification('two-sum', '2026-10-29T12:00:00Z'));
    expect(screen.getByRole('img', { name: /reviewed by the LinearBits team/ })).toBeTruthy();

    act(() => setProblemVerification('two-sum', null));
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('keeps a staff write when the first mirror fetch lands after it', async () => {
    let land: (value: unknown) => void = () => undefined;
    fetchResult.mockReturnValue(
      new Promise((resolve) => {
        land = resolve;
      }),
    );
    renderWithRuntime(<ProblemVerifiedBadge itemId="two-sum" />);
    act(() => setProblemVerification('two-sum', '2026-10-29T12:00:00Z'));
    await act(async () => {
      land({ ok: true, data: { verifications: [] } });
      await Promise.resolve();
    });
    expect(screen.getByRole('img', { name: /Verified/ })).toBeTruthy();
  });

  it('tries a failed mirror again on a later mount, but not more than every 30 seconds', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    fetchResult.mockResolvedValueOnce({ ok: false, error: 'down' }).mockResolvedValue({
      ok: true,
      data: { verifications: [{ itemId: 'two-sum', verifiedAt: '2026-10-29T12:00:00Z' }] },
    });
    const first = renderWithRuntime(<ProblemVerifiedBadge itemId="two-sum" />);
    await waitFor(() => expect(fetchResult).toHaveBeenCalledTimes(1));
    await act(async () => undefined);
    first.unmount();

    renderWithRuntime(<ProblemVerifiedBadge itemId="two-sum" />);
    expect(fetchResult).toHaveBeenCalledTimes(1);
    cleanup();

    now.mockReturnValue(31_001);
    renderWithRuntime(<ProblemVerifiedBadge itemId="two-sum" />);
    expect(await screen.findByRole('img', { name: /Verified/ })).toBeTruthy();
    expect(fetchResult).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });
});
