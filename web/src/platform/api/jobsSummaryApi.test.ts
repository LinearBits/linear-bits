import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchResult = vi.hoisted(() => vi.fn());
vi.mock('./platformClient', () => ({ platformFetchResult: fetchResult }));

import { getJobsSummary, getJobsUnreadCount, getJobsEnrichmentSummary } from './jobsSummaryApi';

const NOW = Date.parse('2026-11-16T09:00:00Z');

function respond(byPath: Record<string, unknown>) {
  fetchResult.mockImplementation(async (path?: string) => {
    const key = Object.keys(byPath).find((prefix) => path?.startsWith(prefix));
    return key && byPath[key] !== undefined ? { ok: true, data: byPath[key] } : { ok: false };
  });
}

describe('getJobsSummary', () => {
  beforeEach(() => fetchResult.mockReset());

  it('reads tracker counts, unread mail and the next scheduled interview', async () => {
    respond({
      '/api/jobs/applications': {
        counts: { saved: 4, applied: 3, interviewing: 1, offer: 0, appliedLast7: 2 },
      },
      '/api/jobs/inbox': { unread: 9, unreadUpdates: 4 },
      '/api/jobs/mail/threads': { unread: 1 },
      '/api/jobs/first-party/messages': { unread: 0 },
      '/api/jobs/interview-events': {
        interviewEvents: [
          { status: 'scheduled', title: 'Onsite', startsAt: '2026-11-25T15:00:00Z' },
          { status: 'scheduled', title: 'Phone screen', startsAt: '2026-11-18T15:00:00Z' },
          { status: 'scheduled', title: 'Past', startsAt: '2026-11-01T15:00:00Z' },
          { status: 'action_required', title: 'Pick a time' },
        ],
      },
    });
    expect(await getJobsSummary(NOW)).toEqual({
      saved: 4,
      applied: 3,
      interviewing: 1,
      offer: 0,
      appliedLast7: 2,
      unread: 5,
      actionRequired: 1,
      nextInterview: { title: 'Phone screen', startsAt: '2026-11-18T15:00:00Z' },
    });
  });

  it('is null when the tracker cannot be read, and tolerates the other reads failing', async () => {
    respond({});
    expect(await getJobsSummary(NOW)).toBeNull();
    respond({ '/api/jobs/applications': { counts: { applied: 1 } } });
    expect(await getJobsSummary(NOW)).toMatchObject({ applied: 1, unread: 0, nextInterview: null });
  });
});

describe('getJobsUnreadCount', () => {
  beforeEach(() => fetchResult.mockReset());

  it('adds unread updates, apply-inbox mail and first-party messages like the Jobs bell', async () => {
    respond({
      '/api/jobs/inbox': { unreadUpdates: 2 },
      '/api/jobs/mail/threads': { unread: 3 },
      '/api/jobs/first-party/messages': { unread: 1 },
    });
    expect(await getJobsUnreadCount()).toBe(6);
  });

  it('counts mail-thread replies once (as mail) when the server sends no update count', async () => {
    respond({
      '/api/jobs/inbox': {
        notifications: [
          { id: 1, kind: 'email_reply', title: '', body: 'mail-thread:t1', createdAt: '' },
          { id: 2, kind: 'ai_apply', title: '', body: '', createdAt: '' },
        ],
      },
      '/api/jobs/mail/threads': { unread: 1 },
      '/api/jobs/first-party/messages': { unread: 0 },
    });
    expect(await getJobsUnreadCount()).toBe(2);
  });

  it('sums available channels when optional reads fail and returns null only if all fail', async () => {
    respond({ '/api/jobs/inbox': { unreadUpdates: 2 } });
    expect(await getJobsUnreadCount()).toBe(2);
    respond({
      '/api/jobs/inbox': { unreadUpdates: 2 },
      '/api/jobs/mail/threads': { unread: 3 },
    });
    expect(await getJobsUnreadCount()).toBe(5);
    respond({});
    expect(await getJobsUnreadCount()).toBeNull();
  });
});

describe('getJobsEnrichmentSummary', () => {
  it('reads the current session instead of retaining a prior account result', async () => {
    fetchResult.mockReset();
    fetchResult.mockResolvedValueOnce({
      ok: true,
      data: { metadata: { primaryCodingLanguage: 'go' } },
    });
    fetchResult.mockResolvedValueOnce({ ok: true, data: { available: false } });
    expect(await getJobsEnrichmentSummary()).toEqual({ primaryCodingLanguage: 'go' });
    expect(await getJobsEnrichmentSummary()).toBeNull();
    expect(fetchResult).toHaveBeenCalledTimes(2);
  });

  it('rejects a failed read rather than answering "no résumé"', async () => {
    fetchResult.mockReset();
    fetchResult.mockResolvedValueOnce({ ok: false });
    await expect(getJobsEnrichmentSummary()).rejects.toThrow();
  });
});
