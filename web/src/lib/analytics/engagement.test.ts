/** @vitest-environment happy-dom */

import { apiUrl } from '@linearbits/shared/api';
import { beforeEach, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

const consent = vi.hoisted(() => ({ allowed: true }));
vi.mock('@/lib/consent/consentStore', () => ({
  analyticsAllowed: () => consent.allowed,
  subscribeConsent: () => () => {},
}));

let runtime = createTestRuntime();

beforeEach(() => {
  vi.resetModules();
  runtime = createTestRuntime();
  consent.allowed = true;
  window.history.replaceState({}, '', '/learn/plans');
});

it('shares one guest-session request and sends consented events after it succeeds', async () => {
  let completeGuest!: (response: Response) => void;
  const guest = new Promise<Response>((resolve) => {
    completeGuest = resolve;
  });
  const fetcher = vi.fn((path: string, _init?: RequestInit) =>
    path === apiUrl('/api/auth/guest')
      ? guest
      : Promise.resolve(new Response(null, { status: 204 })),
  );
  vi.stubGlobal('fetch', fetcher);
  const { recordEngagement } = await import('./engagement');

  recordEngagement('plan_template_viewed', { section: 'plans', planId: 'free-practice' }, runtime);
  recordEngagement(
    'room_opened',
    { section: 'memory_rooms', problemId: 'two-sum-sorted' },
    runtime,
  );
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledWith(apiUrl('/api/auth/guest'), {
    method: 'POST',
    credentials: 'include',
  });

  completeGuest(new Response('{}', { status: 200 }));
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
  const events = fetcher.mock.calls.filter(([path]) => path === apiUrl('/api/engagement/events'));
  expect(events).toHaveLength(2);
  expect(JSON.parse(events[0]![1]!.body as string).name).toBe('plan_template_viewed');
  expect(events[0]![1]!.headers).toMatchObject({ 'X-Analytics-Consent': 'granted' });
});

it('does not create a session without consent or from the admin console', async () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  const { recordEngagement } = await import('./engagement');
  consent.allowed = false;
  recordEngagement('screen_view', {}, runtime);
  consent.allowed = true;
  window.history.replaceState({}, '', '/admin/analytics');
  recordEngagement('screen_view', {}, runtime);
  expect(fetcher).not.toHaveBeenCalled();
});

it('restores an expired session and retries the same event once', async () => {
  let eventCalls = 0;
  const fetcher = vi.fn((path: string, _init?: RequestInit) => {
    if (path === apiUrl('/api/auth/guest')) {
      return Promise.resolve(new Response('{}', { status: 200 }));
    }
    eventCalls += 1;
    return Promise.resolve(new Response(null, { status: eventCalls === 1 ? 401 : 204 }));
  });
  vi.stubGlobal('fetch', fetcher);
  const { recordEngagement } = await import('./engagement');
  recordEngagement('problem_opened', { problemId: 'two-sum-sorted' }, runtime);
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(4));
  expect(fetcher.mock.calls.filter(([path]) => path === apiUrl('/api/auth/guest'))).toHaveLength(2);
  const events = fetcher.mock.calls.filter(([path]) => path === apiUrl('/api/engagement/events'));
  expect(events).toHaveLength(2);
  expect(events[0]![1]!.body).toBe(events[1]![1]!.body);
});

it('pauses guest-session requests after a refusal instead of retrying per event', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    const fetcher = vi.fn((path: string, _init?: RequestInit) =>
      Promise.resolve(
        new Response('{}', { status: path === apiUrl('/api/auth/guest') ? 403 : 204 }),
      ),
    );
    vi.stubGlobal('fetch', fetcher);
    const { recordEngagement } = await import('./engagement');
    const guestCalls = () =>
      fetcher.mock.calls.filter(([path]) => path === apiUrl('/api/auth/guest')).length;

    recordEngagement('screen_view', {}, runtime);
    await vi.waitFor(() => expect(guestCalls()).toBe(1));
    await Promise.resolve();
    recordEngagement('screen_view', {}, runtime);
    recordEngagement('editor_action', {}, runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(guestCalls()).toBe(1);
    expect(fetcher.mock.calls.some(([path]) => path === apiUrl('/api/engagement/events'))).toBe(
      false,
    );

    vi.setSystemTime(Date.now() + 61_000);
    recordEngagement('screen_view', {}, runtime);
    await vi.waitFor(() => expect(guestCalls()).toBe(2));
  } finally {
    vi.useRealTimers();
  }
});

it('batches queued events to /api/engagement/events/batch and clears queue if consent is withdrawn', async () => {
  let consentListener: (() => void) | null = null;
  vi.doMock('@/lib/consent/consentStore', () => ({
    analyticsAllowed: () => consent.allowed,
    subscribeConsent: (fn: () => void) => {
      consentListener = fn;
      return () => {
        consentListener = null;
      };
    },
  }));
  const fetcher = vi.fn((path: string, _init?: RequestInit) =>
    Promise.resolve(new Response('{}', { status: path === apiUrl('/api/auth/guest') ? 200 : 204 })),
  );
  vi.stubGlobal('fetch', fetcher);

  const { recordEngagementBatched, flushEngagementBatch } = await import('./engagement');
  recordEngagementBatched(
    'paywall_view',
    { section: 'billing', feature: 'video_creatives' },
    runtime,
  );
  recordEngagementBatched('upgrade_dialog_view', { section: 'billing', action: 'wall' }, runtime);
  await flushEngagementBatch(runtime);

  const batchCalls = fetcher.mock.calls.filter(
    ([path]) => path === apiUrl('/api/engagement/events/batch'),
  );
  expect(batchCalls).toHaveLength(1);
  const parsed = JSON.parse(batchCalls[0]![1]?.body as string);
  expect(parsed.events).toHaveLength(2);
  expect(parsed.events[0].name).toBe('paywall_view');

  recordEngagementBatched('lock_view', { section: 'billing', feature: 'debug_trace' }, runtime);
  consent.allowed = false;
  (consentListener as (() => void) | null)?.();
  await flushEngagementBatch(runtime);
  expect(
    fetcher.mock.calls.filter(([path]) => path === apiUrl('/api/engagement/events/batch')),
  ).toHaveLength(1);
});
