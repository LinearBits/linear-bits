export const SYSTEM_PAGE_SIZE = 50;

export type SystemTone = 'good' | 'bad' | 'warn' | 'neutral';

export const SYSTEM_TONE_CLASS: Record<SystemTone, string> = {
  good: 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
  bad: 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad',
  warn: 'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
  neutral: '',
};

export type MailStatus = 'pending' | 'retrying' | 'sent' | 'failed' | 'suppressed';
export const MAIL_STATUSES: readonly MailStatus[] = [
  'pending',
  'retrying',
  'sent',
  'failed',
  'suppressed',
];

export type MailRow = {
  id: number;
  event: string;
  workspace: string;
  cadence: string;
  to: string;
  subject: string;
  status: string;
  attempts: number;
  last_error: string;
  created_at: string;
  scheduled_for: string | null;
  next_attempt_at: string | null;
  delivered_at: string | null;
  dead_lettered_at: string | null;
  suppressed_at: string | null;
};

export type MailSummary = {
  statuses: Record<string, number>;
  sendsByDay: { day: string; count: number }[];
  lifecycle: Record<string, number>;
  kinds: string[];
};

export type WebhookProvider = 'stripe' | 'resend';
export const WEBHOOK_STATUSES: Record<WebhookProvider, readonly string[]> = {
  stripe: ['processed', 'processing', 'failed'],
  resend: ['processed'],
};

export type WebhookRow = {
  event_id: string;
  provider: string;
  event_type: string;
  status: string;
  error: string;
  processed_at: string | null;
  /**
   * When an owner dismissed this failed Stripe event so it stops paging, and
   * who (their email). Null and '' until someone does, and again once the
   * event fails anew.
   */
  dismissed_at: string | null;
  dismissed_by: string;
};

export type AlertRow = {
  key: string;
  last_fired_at: string;
  last_message: string;
  fire_count: number;
  updated_at: string;
  /**
   * When an owner last acknowledged the alert. The stamp is never cleared, so
   * an alert that fired again after it reads as open: see `alertAcknowledged`.
   */
  acknowledged_at: string | null;
  /** The acknowledging profile's id (a UUID), not an email. */
  acknowledged_by: string;
};

export type SpendRow = {
  day: string;
  source: string;
  model: string;
  kind: string;
  calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  cost_cents: number;
};

export type SpendTotal = {
  key: string;
  calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  cost_cents: number;
};

export type SpendSummary = {
  total: SpendTotal;
  by_source: SpendTotal[];
  by_model: SpendTotal[];
  by_day: SpendTotal[];
};

export type SystemPage<Row, Extra = object> = {
  rows: Row[];
  total: number;
  available: boolean;
} & Extra;

export type MailPage = SystemPage<MailRow, { summary: MailSummary }>;
export type WebhookPage = SystemPage<
  WebhookRow,
  { provider: WebhookProvider; summary: Record<string, number> }
>;
/**
 * `acknowledgements` is false before migration 308: the route still lists
 * alerts but cannot record who saw them, so the console hides the column.
 */
export type AlertPage = SystemPage<AlertRow, { acknowledgements: boolean }>;
export type SpendPage = SystemPage<SpendRow, { days: number; summary: SpendSummary }>;

export type OutboxBacklog = {
  available: boolean;
  pending: number;
  retrying: number;
  dead_lettered_7d: number;
  delivered_24h: number;
  oldest_pending_at: string | null;
  last_error: string;
};

export type ReportRun = {
  id: number;
  kind: string;
  scheduled_date: string | null;
  status: string;
  recipient_count: number;
  delivered_count: number;
  last_error: string;
  created_at: string;
  completed_at: string | null;
};

export type SeedRow = {
  name: string;
  status: string;
  row_count: number;
  checksum_current: boolean;
  last_run_at: string | null;
};

export type JobsSnapshot = {
  generatedAt: string;
  migrations: {
    available: boolean;
    appliedVersion: string;
    latestVersion: string;
    appliedCount: number;
    totalCount: number;
    pendingCount: number;
    driftedCount: number;
    upToDate: boolean;
  };
  seeds: SeedRow[];
  problemStats: { available: boolean; watermark: string | null; refreshed_at: string | null };
  platformReports: { available: boolean; runs: ReportRun[]; deliveries: Record<string, number> };
  mailOutbox: OutboxBacklog;
  calendlyOutbox: OutboxBacklog;
};

export type SystemListParams = {
  page?: number;
  pageSize?: number;
  q?: string;
  status?: string;
  kind?: string;
};
