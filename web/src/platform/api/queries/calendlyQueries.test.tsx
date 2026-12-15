// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import type { CalendlyEventType } from '../calendlyApi';
import { setAccountQueryData, useAccountQuery } from '../query/accountQuery';
import {
  bookingLinkQuery,
  calendlyAvailabilityQuery,
  calendlyEventTypesQuery,
  isAwaitingRead,
} from './calendlyQueries';

const api = vi.hoisted(() => ({
  listEventTypes: vi.fn(),
  getAvailability: vi.fn(),
  fetchPublicEventType: vi.fn(),
}));
vi.mock('../calendlyApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...api,
}));

const eventType = (id: string, title: string) =>
  ({ id, title, linkEnabled: true }) as unknown as CalendlyEventType;

beforeEach(() => {
  publishAccountSession({ id: 'a', anonymous: false });
});

afterEach(() => {
  resetAccountSessionForTests();
});

describe('calendly queries', () => {
  it("never shows the previous account's booking links to the next one", async () => {
    api.listEventTypes.mockResolvedValueOnce([eventType('et-a', 'A call')]);
    const { result } = renderHook(() => useAccountQuery(calendlyEventTypesQuery));
    await waitFor(() => expect(result.current.data?.[0]?.title).toBe('A call'));

    // The next account's read fails: it is left with nothing, not A's links.
    api.listEventTypes.mockResolvedValueOnce(null);
    act(() => publishAccountSession({ id: 'b', anonymous: false }));
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
    expect(api.listEventTypes).toHaveBeenCalledTimes(2);
  });

  it('treats a null answer as a failed read, which the next mount retries', async () => {
    api.getAvailability.mockResolvedValueOnce(null);
    const first = renderHook(() => useAccountQuery(calendlyAvailabilityQuery));
    await waitFor(() => expect(first.result.current.isError).toBe(true));
    first.unmount();

    api.getAvailability.mockResolvedValueOnce({ rules: [], overrides: [] });
    const second = renderHook(() => useAccountQuery(calendlyAvailabilityQuery));
    await waitFor(() => expect(second.result.current.data).toEqual({ rules: [], overrides: [] }));
    expect(api.getAvailability).toHaveBeenCalledTimes(2);
  });

  it('shows nothing while a retry of a failed read runs', async () => {
    let resolveRetry!: (value: unknown) => void;
    api.getAvailability.mockResolvedValueOnce(null).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRetry = resolve;
        }),
    );
    const { result } = renderHook(() => useAccountQuery(calendlyAvailabilityQuery));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(isAwaitingRead(result.current)).toBe(false);

    act(() => void result.current.refetch());
    await waitFor(() => expect(isAwaitingRead(result.current)).toBe(true));
    resolveRetry({ rules: [], overrides: [] });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(isAwaitingRead(result.current)).toBe(false);
  });

  it('tells a dead booking link from one that failed to load', async () => {
    api.fetchPublicEventType.mockResolvedValueOnce({ ok: true, data: null });
    const dead = renderHook(() => useAccountQuery(bookingLinkQuery('gone')));
    await waitFor(() => expect(dead.result.current.isSuccess).toBe(true));
    expect(dead.result.current.data).toBeNull();

    api.fetchPublicEventType.mockResolvedValueOnce({ ok: false });
    const failed = renderHook(() => useAccountQuery(bookingLinkQuery('flaky')));
    await waitFor(() => expect(failed.result.current.isError).toBe(true));
  });

  it('drops a write answer that lands after the account changed', async () => {
    api.listEventTypes
      .mockResolvedValueOnce([eventType('et-a', 'A call')])
      .mockResolvedValueOnce([eventType('et-b', 'B call')]);
    const { result } = renderHook(() => useAccountQuery(calendlyEventTypesQuery));
    await waitFor(() => expect(result.current.data).toHaveLength(1));

    act(() => publishAccountSession({ id: 'b', anonymous: false }));
    setAccountQueryData('user:a', calendlyEventTypesQuery, (list = []) => [
      eventType('et-new', 'Created by A'),
      ...list,
    ]);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.map((e) => e.title)).toEqual(['B call']);
  });
});
