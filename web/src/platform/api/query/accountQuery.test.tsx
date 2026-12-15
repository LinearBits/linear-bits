// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import {
  accountQuery,
  invalidateAccountQueries,
  PlatformQueryError,
  platformData,
  readAccountQueryData,
  setAccountQueryData,
  useAccountQuery,
} from './accountQuery';
import { queryClient } from './queryClient';

afterEach(() => {
  resetAccountSessionForTests();
});

describe('account queries', () => {
  it('keys every read by the identity and empties the cache when it changes', async () => {
    publishAccountSession({ id: 'a', anonymous: false });
    const read = vi.fn(async () => `for ${currentReader()}`);
    let reader = 'a';
    const currentReader = () => reader;
    const query = accountQuery(['test', 'greeting'], read);

    const { result } = renderHook(() => useAccountQuery(query));
    await waitFor(() => expect(result.current.data).toBe('for a'));
    expect(queryClient.getQueryData(['user:a', 'test', 'greeting'])).toBe('for a');

    reader = 'b';
    act(() => publishAccountSession({ id: 'b', anonymous: false }));
    // The departed account's entry is gone before the next read lands.
    expect(queryClient.getQueryData(['user:a', 'test', 'greeting'])).toBeUndefined();
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data).toBe('for b'));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('reads nothing for a null query', () => {
    const { result } = renderHook(() => useAccountQuery<string>(null));
    expect(result.current.isPending).toBe(true);
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('turns a failed platform read into an error state', async () => {
    const query = accountQuery(['test', 'broken'], () =>
      platformData(Promise.resolve({ ok: false as const, status: 503, error: 'down' })),
    );
    const { result } = renderHook(() => useAccountQuery(query));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(PlatformQueryError);
    expect((result.current.error as PlatformQueryError).status).toBe(503);
  });

  it('drops a write that lands after the identity changed', () => {
    publishAccountSession({ id: 'a', anonymous: false });
    const query = accountQuery(['test', 'note'], async () => 'server');
    setAccountQueryData('user:a', query, 'mine');
    expect(readAccountQueryData(query)).toBe('mine');

    publishAccountSession({ id: 'b', anonymous: false });
    setAccountQueryData('user:a', query, 'late');
    expect(readAccountQueryData(query)).toBeUndefined();
    expect(queryClient.getQueryData(['user:a', 'test', 'note'])).toBeUndefined();
  });

  it('refetches a mounted read when its domain is invalidated', async () => {
    let value = 1;
    const query = accountQuery(['test', 'count'], async () => value);
    const { result } = renderHook(() => useAccountQuery(query));
    await waitFor(() => expect(result.current.data).toBe(1));
    value = 2;
    await act(() => invalidateAccountQueries(['test']));
    await waitFor(() => expect(result.current.data).toBe(2));
  });
});
