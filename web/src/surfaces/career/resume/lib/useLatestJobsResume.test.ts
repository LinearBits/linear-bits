/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { useLatestJobsResume } from './useLatestJobsResume';

const readLatestJobsResume = vi.hoisted(() => vi.fn());
vi.mock('./jobsResumes', () => ({ readLatestJobsResume }));

afterEach(() => {
  resetAccountSessionForTests();
});

const resume = { id: 'r-1', title: 'Backend', resume: {}, score: { overallScore: 81 } };

describe('useLatestJobsResume', () => {
  it('loads the Jobs résumé client only for an account and returns its newest résumé', async () => {
    readLatestJobsResume.mockResolvedValue(resume);
    const { result, rerender } = renderHook(({ account }) => useLatestJobsResume(account), {
      initialProps: { account: null as string | null },
    });
    expect(result.current).toBeNull();
    expect(readLatestJobsResume).not.toHaveBeenCalled();

    rerender({ account: 'acct-1' });
    await waitFor(() => expect(result.current).toEqual(resume));

    rerender({ account: null });
    expect(result.current).toBeNull();
  });

  it('reads once per account and again for the next account', async () => {
    publishAccountSession({ id: 'acct-1', anonymous: false });
    readLatestJobsResume.mockResolvedValue(resume);
    const first = renderHook(() => useLatestJobsResume('acct-1'));
    await waitFor(() => expect(first.result.current).toEqual(resume));
    first.unmount();
    const remount = renderHook(() => useLatestJobsResume('acct-1'));
    expect(remount.result.current).toEqual(resume);
    expect(readLatestJobsResume).toHaveBeenCalledTimes(1);

    readLatestJobsResume.mockResolvedValue(null);
    act(() => publishAccountSession({ id: 'acct-2', anonymous: false }));
    expect(remount.result.current).toBeNull();
    await waitFor(() => expect(readLatestJobsResume).toHaveBeenCalledTimes(2));
    expect(remount.result.current).toBeNull();
  });

  it('reads a failed load as no résumé and asks again on the next mount', async () => {
    readLatestJobsResume.mockRejectedValueOnce(new Error('offline'));
    const failed = renderHook(() => useLatestJobsResume('acct-2'));
    await waitFor(() => expect(readLatestJobsResume).toHaveBeenCalledTimes(1));
    expect(failed.result.current).toBeNull();
    failed.unmount();

    readLatestJobsResume.mockResolvedValueOnce(resume);
    const retried = renderHook(() => useLatestJobsResume('acct-2'));
    await waitFor(() => expect(retried.result.current).toEqual(resume));
  });
});
