import { countLabel } from '@/lib/utils/plural';
import {
  type DailyPlatformReportConfig,
  type DailyPlatformReportSettings,
  type DailyPlatformReportStatus,
} from './dailyReportApi';

export const TIMEZONES = [
  'Africa/Cairo',
  'UTC',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'Asia/Dubai',
  'Asia/Riyadh',
];

export const REPORT_SECTIONS = [
  'Account growth and active learners',
  'Submissions and practice activity',
  'Retention and conversion trends',
  'Subscriptions, refunds, and revenue movement',
  'Support demand, client errors, and system health',
];

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export const MAX_RECIPIENTS = 20;

export function editableSettings(settings: DailyPlatformReportSettings): DailyPlatformReportConfig {
  return {
    enabled: settings.enabled,
    sendTime: settings.sendTime,
    timezone: settings.timezone,
    recipients: settings.recipients.map((recipient) => recipient.trim().toLowerCase()),
  };
}

export function settingsMatch(
  baseline: DailyPlatformReportConfig | null,
  draft: DailyPlatformReportConfig,
): boolean {
  return baseline !== null && JSON.stringify(baseline) === JSON.stringify(draft);
}

/**
 * Whether `updatedAt` names a real save. With no stored settings row the API
 * serves the built-in defaults stamped with Go's zero time, which is still the
 * version a save must quote (so `canSave` keeps reading it as present) but is
 * not a moment anyone saved: shown, it read "Settings updated 1 Jan 0001".
 */
export function savedStamp(value: string): boolean {
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).getUTCFullYear() > 1;
}

export function lastRunLabel(status: DailyPlatformReportStatus, failedCount: number): string {
  if (status === 'sending') return 'Delivery in progress';
  if (status === 'partial' || (status === 'sent' && failedCount > 0)) {
    return 'Partially delivered';
  }
  if (status === 'failed') return 'Delivery failed';
  if (status === 'sent') return 'Delivered';
  return 'No delivery attempted';
}

export function deliveryToast(settings: DailyPlatformReportSettings): {
  message: string;
  variant: 'good' | 'bad' | 'info';
} {
  const delivered = settings.lastDeliveredCount;
  const failed = settings.lastFailedCount;
  if (settings.lastStatus === 'sending') {
    return {
      message: 'Report delivery started. Check the last-run status for completion.',
      variant: 'info',
    };
  }
  if (settings.lastStatus === 'partial' || (settings.lastStatus === 'sent' && failed > 0)) {
    return {
      message: `Report partially delivered: ${delivered} delivered, ${failed} failed.`,
      variant: 'bad',
    };
  }
  if (settings.lastStatus === 'failed') {
    return {
      message: `Report delivery failed for ${countLabel(failed, 'recipient')}.`,
      variant: 'bad',
    };
  }
  if (settings.lastStatus === 'sent') {
    return {
      message: `Report delivered to ${countLabel(delivered, 'recipient')}.`,
      variant: 'good',
    };
  }
  return { message: 'No report delivery was started.', variant: 'info' };
}
