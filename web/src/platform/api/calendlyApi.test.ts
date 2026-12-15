import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFetch, mockFetchResult, mockAuth } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  mockFetchResult: vi.fn(),
  mockAuth: vi.fn(),
}));

vi.mock('./platformClient', () => ({
  platformFetch: mockFetch,
  platformFetchResult: mockFetchResult,
  platformAuthRequest: mockAuth,
}));

import {
  AvailabilityRulesChangedError,
  BookingLinkLimitError,
  createEventType,
  fetchPublicSlots,
  getAnalytics,
  getAvailability,
  invalidateEventTypes,
  listEventTypes,
  replaceRules,
  reserveSlot,
} from './calendlyApi';

describe('calendlyApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Clear any request a preceding test deliberately left in flight.
    invalidateEventTypes();
  });

  it('asks for the analytics trend in the browser time zone', async () => {
    mockFetch.mockResolvedValueOnce(null);
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await getAnalytics();
    expect(mockFetch).toHaveBeenCalledWith(
      `/api/calendly/analytics?tz=${encodeURIComponent(zone)}`,
    );
  });

  it('unwraps the eventTypes envelope and defaults to an empty list', async () => {
    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { eventTypes: [{ id: 'e1', title: 'Intro' }] },
    });
    await expect(listEventTypes()).resolves.toEqual([{ id: 'e1', title: 'Intro' }]);
    expect(mockFetchResult).toHaveBeenCalledWith('/api/calendly/event-types');

    invalidateEventTypes();
    mockFetchResult.mockResolvedValueOnce({ ok: true, status: 200, data: { eventTypes: [] } });
    await expect(listEventTypes()).resolves.toEqual([]);

    invalidateEventTypes();
    mockFetchResult.mockResolvedValueOnce({ ok: false, status: 500, error: 'boom' });
    await expect(listEventTypes()).resolves.toBeNull();
  });

  it('shares one in-flight request but refreshes after that request settles', async () => {
    let release: (value: unknown) => void = () => {};
    mockFetchResult.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const firstRequest = listEventTypes();
    const secondRequest = listEventTypes();
    expect(mockFetchResult).toHaveBeenCalledTimes(1);
    expect(firstRequest).toBe(secondRequest);

    release({
      ok: true,
      status: 200,
      data: { eventTypes: [{ id: 'e1', title: 'Intro' }] },
    });
    await expect(firstRequest).resolves.toEqual([{ id: 'e1', title: 'Intro' }]);

    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { eventTypes: [{ id: 'e2', title: 'Updated elsewhere' }] },
    });
    await expect(listEventTypes()).resolves.toEqual([{ id: 'e2', title: 'Updated elsewhere' }]);
    expect(mockFetchResult).toHaveBeenCalledTimes(2);
  });

  it('invalidates the cached list after every mutation', async () => {
    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { eventTypes: [{ id: 'e1', title: 'Intro' }] },
    });
    await listEventTypes();

    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: { eventType: { id: 'e2', title: 'Chat' } },
    });
    await createEventType({ title: 'Chat', durationMinutes: 15 });

    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        eventTypes: [
          { id: 'e1', title: 'Intro' },
          { id: 'e2', title: 'Chat' },
        ],
      },
    });
    await expect(listEventTypes()).resolves.toHaveLength(2);
    // list, create, then a fresh list rather than the cached one.
    expect(mockFetchResult).toHaveBeenCalledTimes(3);
  });

  it('posts a create payload and unwraps the eventType', async () => {
    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: { eventType: { id: 'e2', title: 'Chat' } },
    });
    const created = await createEventType({ title: 'Chat', durationMinutes: 15 });
    expect(created).toEqual({ id: 'e2', title: 'Chat' });
    const [path, init] = mockFetchResult.mock.calls[0]!;
    expect(path).toBe('/api/calendly/event-types');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({ title: 'Chat', durationMinutes: 15 });
  });

  it('throws a BookingLinkLimitError when the booking_links allowance is full', async () => {
    mockFetchResult.mockResolvedValueOnce({
      ok: false,
      status: 402,
      error: 'usage limit reached',
      usageLimit: { key: 'booking_links', limit: 1, period: 'never', minPlan: 'pro' },
    });
    const attempt = createEventType({ title: 'Chat' });
    await expect(attempt).rejects.toBeInstanceOf(BookingLinkLimitError);
    await expect(attempt).rejects.toThrow('Your plan keeps 1 active booking link.');

    mockFetchResult.mockResolvedValueOnce({ ok: false, status: 500, error: 'create failed' });
    await expect(createEventType({ title: 'Chat' })).resolves.toBeNull();
  });

  it('returns empty availability on 200 and null on failure', async () => {
    mockFetchResult.mockResolvedValueOnce({ ok: true, status: 200, data: null });
    await expect(getAvailability()).resolves.toEqual({ rules: [], overrides: [] });

    mockFetchResult.mockResolvedValueOnce({ ok: false, status: 401, error: 'missing session' });
    await expect(getAvailability()).resolves.toBeNull();
  });

  it('fetches public slots without auth and unwraps them', async () => {
    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { slots: [{ startUtc: 'a', endUtc: 'b' }] },
    });
    const page = await fetchPublicSlots('tok', '2026-07-01', '2026-07-14');
    expect(page).toEqual({ slots: [{ startUtc: 'a', endUtc: 'b' }], hasMore: false });
    const [path, init] = mockFetchResult.mock.calls[0]!;
    expect(path).toContain('/api/calendly/book/tok/slots?');
    expect(path).toContain('from=2026-07-01');
    expect(init.auth).toBe(false);

    // A window cut at the server's cap says so; anything else reads as complete.
    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { slots: [{ startUtc: 'a', endUtc: 'b' }], hasMore: true, nextFrom: '2026-07-03' },
    });
    await expect(fetchPublicSlots('tok', '2026-07-01', '2027-07-01')).resolves.toEqual({
      slots: [{ startUtc: 'a', endUtc: 'b' }],
      hasMore: true,
    });

    mockFetchResult.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    await expect(fetchPublicSlots('tok', '2026-07-01', '2026-07-14')).resolves.toBeNull();
  });

  it('maps a successful reserve to the booking payload', async () => {
    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: { booking: { id: 'b1', startsAt: 's', endsAt: 'e', manageToken: 'm1' } },
    });
    const res = await reserveSlot('tok', { startsAt: 's', name: 'Ada', email: 'ada@example.com' });
    expect(res).toEqual({
      ok: true,
      data: { id: 'b1', startsAt: 's', endsAt: 'e', manageToken: 'm1' },
    });
  });

  it('passes a reserve failure through with its status', async () => {
    mockFetchResult.mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'slot no longer available',
    });
    const res = await reserveSlot('tok', { startsAt: 's', name: 'Ada', email: 'ada@example.com' });
    expect(res).toEqual({ ok: false, error: 'slot no longer available', status: 409 });
    expect(mockFetchResult).toHaveBeenCalledWith('/api/calendly/book/tok/reserve', {
      method: 'POST',
      body: JSON.stringify({ startsAt: 's', name: 'Ada', email: 'ada@example.com' }),
    });
  });

  it('sends the loaded rules and throws when the schedule changed since', async () => {
    const rules = [{ dayOfWeek: 1, startMinute: 540, endMinute: 600 }];
    const loaded = [{ dayOfWeek: 1, startMinute: 540, endMinute: 1020 }];
    mockFetchResult.mockResolvedValueOnce({ ok: false, status: 409, error: 'changed' });
    await expect(replaceRules(rules, loaded)).rejects.toBeInstanceOf(AvailabilityRulesChangedError);
    expect(mockFetchResult).toHaveBeenCalledWith('/api/calendly/availability/rules', {
      method: 'PUT',
      body: JSON.stringify({ rules, expectedRules: loaded }),
    });
    mockFetchResult.mockResolvedValueOnce({ ok: false, status: 500, error: 'boom' });
    await expect(replaceRules(rules)).resolves.toBeNull();
  });
});
