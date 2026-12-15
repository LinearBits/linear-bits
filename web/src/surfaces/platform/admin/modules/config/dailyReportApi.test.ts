import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  fetchDailyPlatformReport,
  fetchDailyPlatformReportRun,
  sendDailyPlatformReport,
  updateDailyPlatformReport,
  waitForDailyPlatformReportRun,
  type DailyPlatformReportSettings,
} from './dailyReportApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
  platformFetchStatus: vi.fn(),
  requireDocument: vi.fn((result: unknown) => result),
}));

describe('dailyReportApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads the owner-only daily report settings', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({ ok: true, status: 200, data: null });

    await fetchDailyPlatformReport();

    expect(platformFetchStatus).toHaveBeenCalledWith('/api/admin/platform-reports/daily');
  });

  it('replaces the schedule and complete recipient list', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue({ ok: true, status: 200, data: null });
    const settings = {
      enabled: true,
      sendTime: '08:00',
      timezone: 'Africa/Cairo',
      recipients: ['reports@example.com', 'ops@linearbits.com'],
      expectedUpdatedAt: '2026-09-05T08:00:00Z',
    };

    await updateDailyPlatformReport(settings);

    expect(platformAuthRequest).toHaveBeenCalledWith('/api/admin/platform-reports/daily', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  });

  it('requests an immediate report without changing the saved schedule', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue({ ok: true, status: 200, data: null });

    await sendDailyPlatformReport();

    expect(platformAuthRequest).toHaveBeenCalledWith('/api/admin/platform-reports/daily/send', {
      method: 'POST',
    });
  });

  it('loads one exact run status', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({ ok: true, status: 200, data: null });

    await fetchDailyPlatformReportRun(42);

    expect(platformFetchStatus).toHaveBeenCalledWith('/api/admin/platform-reports/daily/runs/42');
  });

  it('boundedly polls the exact run until it reaches a terminal state', async () => {
    const sending = reportSettings({ lastStatus: 'sending', runId: 42 });
    const delivered = reportSettings({
      lastStatus: 'sent',
      lastDeliveredCount: 1,
      lastSentAt: '2026-09-05T08:00:02Z',
      runId: 42,
    });
    vi.mocked(platformFetchStatus)
      .mockResolvedValueOnce({ ok: true, status: 200, data: sending })
      .mockResolvedValueOnce({ ok: true, status: 200, data: sending })
      .mockResolvedValueOnce({ ok: true, status: 200, data: delivered });

    const result = await waitForDailyPlatformReportRun(42, { maxAttempts: 5, intervalMs: 0 });

    expect(result).toEqual({ ok: true, status: 200, data: delivered });
    expect(platformFetchStatus).toHaveBeenCalledTimes(3);
  });

  it('stops polling at the configured bound when a run remains in progress', async () => {
    const sending = reportSettings({ lastStatus: 'sending', runId: 42 });
    vi.mocked(platformFetchStatus).mockResolvedValue({ ok: true, status: 200, data: sending });

    const result = await waitForDailyPlatformReportRun(42, { maxAttempts: 2, intervalMs: 0 });

    expect(result).toEqual({ ok: true, status: 200, data: sending });
    expect(platformFetchStatus).toHaveBeenCalledTimes(2);
  });
});

function reportSettings(
  overrides: Partial<DailyPlatformReportSettings> = {},
): DailyPlatformReportSettings {
  return {
    enabled: true,
    sendTime: '08:00',
    timezone: 'Africa/Cairo',
    recipients: ['reports@example.com'],
    updatedAt: '2026-09-05T07:30:00Z',
    deliveryConfigured: true,
    automaticDeliveryEnabled: true,
    nextScheduledAt: '2026-09-06T05:00:00Z',
    lastSentAt: null,
    lastAttemptAt: '2026-09-05T08:00:00Z',
    lastStatus: 'never',
    lastDeliveredCount: 0,
    lastFailedCount: 0,
    lastError: null,
    runId: null,
    ...overrides,
  };
}
