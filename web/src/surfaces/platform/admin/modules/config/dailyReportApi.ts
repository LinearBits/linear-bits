import {
  platformAuthRequest,
  platformFetchStatus,
  requireDocument,
  type FetchResult,
} from '@linearbits/shared/api/client';

export type DailyPlatformReportStatus = 'never' | 'sending' | 'sent' | 'partial' | 'failed';

export type DailyPlatformReportConfig = {
  enabled: boolean;
  sendTime: string;
  timezone: string;
  recipients: string[];
};

export type DailyPlatformReportSettings = DailyPlatformReportConfig & {
  updatedAt: string;
  deliveryConfigured: boolean;
  automaticDeliveryEnabled: boolean;
  nextScheduledAt: string | null;
  lastSentAt: string | null;
  lastAttemptAt: string | null;
  lastStatus: DailyPlatformReportStatus;
  lastDeliveredCount: number;
  lastFailedCount: number;
  lastError: string | null;
  runId: number | null;
  statusUrl?: string;
};

export type DailyPlatformReportUpdate = DailyPlatformReportConfig & {
  expectedUpdatedAt: string;
};

const DAILY_REPORT_PATH = '/api/admin/platform-reports/daily';

/**
 * The handler always writes `enabled` and `recipients` on every response. A
 * body missing either is a dropped response: `editableSettings` would
 * otherwise read a missing `enabled` as the switch turned off and store that
 * as the saved snapshot (item 188), or throw on `recipients.map` mid-send
 * and leave Send spinning forever (item 190). See Learn infra flaw audit
 * items 188 and 190.
 */
const REQUIRED_DAILY_REPORT_KEYS: (keyof DailyPlatformReportSettings)[] = ['enabled', 'recipients'];

export async function fetchDailyPlatformReport(): Promise<
  FetchResult<DailyPlatformReportSettings>
> {
  const res = await platformFetchStatus<DailyPlatformReportSettings>(DAILY_REPORT_PATH);
  return requireDocument(res, REQUIRED_DAILY_REPORT_KEYS);
}

export async function updateDailyPlatformReport(
  settings: DailyPlatformReportUpdate,
): Promise<FetchResult<DailyPlatformReportSettings>> {
  const res = await platformAuthRequest<DailyPlatformReportSettings>(DAILY_REPORT_PATH, {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
  return requireDocument(res, REQUIRED_DAILY_REPORT_KEYS);
}

export async function sendDailyPlatformReport(): Promise<FetchResult<DailyPlatformReportSettings>> {
  const res = await platformAuthRequest<DailyPlatformReportSettings>(`${DAILY_REPORT_PATH}/send`, {
    method: 'POST',
  });
  return requireDocument(res, REQUIRED_DAILY_REPORT_KEYS);
}

export function fetchDailyPlatformReportRun(
  runId: number,
): Promise<FetchResult<DailyPlatformReportSettings>> {
  return platformFetchStatus<DailyPlatformReportSettings>(`${DAILY_REPORT_PATH}/runs/${runId}`);
}

type DailyPlatformReportPollOptions = {
  maxAttempts?: number;
  intervalMs?: number;
  signal?: AbortSignal;
};

const TERMINAL_REPORT_STATUSES = new Set<DailyPlatformReportStatus>(['sent', 'partial', 'failed']);

function waitForNextPoll(milliseconds: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timeout = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve(true);
    }, milliseconds);
    const abort = () => {
      globalThis.clearTimeout(timeout);
      resolve(false);
    };
    signal?.addEventListener('abort', abort, { once: true });
  });
}

export async function waitForDailyPlatformReportRun(
  runId: number,
  options: DailyPlatformReportPollOptions = {},
): Promise<FetchResult<DailyPlatformReportSettings>> {
  const maxAttempts = Math.max(1, Math.min(options.maxAttempts ?? 46, 60));
  const intervalMs = Math.max(0, options.intervalMs ?? 2_000);
  let latest: FetchResult<DailyPlatformReportSettings> | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (options.signal?.aborted) break;
    if (attempt > 0 && !(await waitForNextPoll(intervalMs, options.signal))) break;

    const result = await fetchDailyPlatformReportRun(runId);
    if (result.ok) {
      latest = result;
      if (TERMINAL_REPORT_STATUSES.has(result.data.lastStatus)) return result;
    } else {
      if (result.status === 401 || result.status === 403 || result.status === 404) return result;
      if (!latest) latest = result;
    }
  }

  return latest ?? { ok: false, status: 499, error: 'Report status tracking was cancelled.' };
}
