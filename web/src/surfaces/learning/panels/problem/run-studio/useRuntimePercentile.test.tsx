/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import type { RuntimePercentile } from '@/platform/api/runtimePercentile';
import { useRuntimePercentile } from './useRuntimePercentile';

// A hand-rolled stub rather than vi.fn: vitest records a mock's returned promise
// with a handler that has no rejection branch, so a vi.fn resolving to a rejected
// promise is reported as an unhandled rejection even after the hook catches it.
let calls = 0;
let respond: () => Promise<RuntimePercentile | null> = async () => null;

vi.mock('@/platform/api/runtimePercentile', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createRuntimePercentileApi: () => ({
    read: () => {
      calls += 1;
      return respond();
    },
  }),
}));

const ACCEPTED = { accepted: true, itemId: 'two-sum', language: 'go', runtimeMs: 120 };

describe('useRuntimePercentile', () => {
  beforeEach(() => {
    calls = 0;
    respond = async () => null;
  });

  afterEach(() => {
    resetAccountSessionForTests();
  });

  it('stays idle until a suite is actually accepted', () => {
    const { result } = renderHook(() => useRuntimePercentile({ ...ACCEPTED, accepted: false }));

    expect(result.current.kind).toBe('idle');
    expect(calls).toBe(0);
  });

  it('does not ask for a ranking of a runtime it never measured', () => {
    renderHook(() => useRuntimePercentile({ ...ACCEPTED, runtimeMs: 0 }));

    expect(calls).toBe(0);
  });

  it('surfaces the server ranking', async () => {
    respond = async () => ({ status: 'ranked', percentile: 71, sampleSize: 240 });
    const { result } = renderHook(() => useRuntimePercentile(ACCEPTED));

    await waitFor(() =>
      expect(result.current).toEqual({ kind: 'ranked', percentile: 71, sampleSize: 240 }),
    );
  });

  it('keeps "too few submissions" as its own state instead of dropping it', async () => {
    respond = async () => ({ status: 'insufficient-sample', sampleSize: 4, required: 25 });
    const { result } = renderHook(() => useRuntimePercentile(ACCEPTED));

    await waitFor(() =>
      expect(result.current).toEqual({ kind: 'small-sample', sampleSize: 4, required: 25 }),
    );
  });

  it('refuses to present a ranking computed from a handful of submissions', async () => {
    respond = async () => ({ status: 'ranked', percentile: 100, sampleSize: 3 });
    const { result } = renderHook(() => useRuntimePercentile(ACCEPTED));

    await waitFor(() =>
      expect(result.current).toEqual({ kind: 'small-sample', sampleSize: 3, required: 0 }),
    );
  });

  it('shows nothing when a ranking arrives with no sample size to judge it by', async () => {
    respond = async () => ({ status: 'ranked', percentile: 71, sampleSize: 0 });
    const { result } = renderHook(() => useRuntimePercentile(ACCEPTED));

    await waitFor(() => expect(result.current.kind).toBe('unavailable'));
  });

  it('treats an unreadable server as unavailable, not as a ranking', async () => {
    const { result } = renderHook(() => useRuntimePercentile(ACCEPTED));

    await waitFor(() => expect(result.current.kind).toBe('unavailable'));
  });

  it("never shows one account's ranking to the next", async () => {
    publishAccountSession({ id: 'a', anonymous: false });
    respond = async () => ({ status: 'ranked', percentile: 71, sampleSize: 240 });
    const { result } = renderHook(() => useRuntimePercentile(ACCEPTED));
    await waitFor(() => expect(result.current.kind).toBe('ranked'));

    respond = () => new Promise(() => {});
    act(() => publishAccountSession({ id: 'b', anonymous: false }));
    expect(result.current.kind).toBe('loading');
    expect(calls).toBe(2);
  });

  it('survives a transport that throws', async () => {
    respond = async () => {
      throw new Error('offline');
    };
    const { result } = renderHook(() => useRuntimePercentile(ACCEPTED));

    await waitFor(() => expect(result.current.kind).toBe('unavailable'));
  });
});
