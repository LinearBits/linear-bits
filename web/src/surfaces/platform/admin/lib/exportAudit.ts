import { platformAuthRequest } from '@linearbits/shared/api/client';
import { csvCell } from '@admin/lib/csv';

/** Mirrors `consoleExportSurfaces` in backend/internal/domains/admin/admin/console_export_audit.go. */
export type ConsoleExportSurface =
  | 'accounts'
  | 'revenue_subscribers'
  | 'revenue_refunds'
  | 'comps'
  | 'interview_bookings'
  | 'audit_log'
  | 'revenue_events'
  | 'revenue_past_due'
  | 'credential_trust'
  | 'system_mail'
  | 'system_webhooks'
  | 'system_alerts'
  | 'system_ai_spend'
  | 'client_errors'
  | 'pages'
  | 'plan_templates'
  | 'interview_event_types'
  | 'admin_access_team'
  | 'growth_promo_codes'
  | 'growth_promo_redemptions'
  | 'growth_referrals'
  | 'analytics_report'
  | 'analytics_telemetry'
  | 'billing_plan_features'
  | 'billing_usage_limits'
  | 'billing_content_access';

/**
 * Writes the `export` audit row for a module CSV. The file is built in the
 * browser, so this is the only trace the server gets: it throws when the row
 * was not written, and the caller must not produce the file.
 */
export async function recordConsoleExport(
  surface: ConsoleExportSurface,
  rows: number,
  filters: Readonly<Record<string, string | number | boolean | null | undefined>> = {},
): Promise<void> {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === null || value === undefined || value === '' || value === false) continue;
    // The server keeps only snake_case keys and silently drops the rest, so a
    // camelCase filter (`actorEmail`) left the row describing an unfiltered export.
    clean[key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)] = String(value);
  }
  const res = await platformAuthRequest<{ ok: boolean }>('/api/admin/exports', {
    method: 'POST',
    body: JSON.stringify({ surface, format: 'csv', rows, filters: clean }),
  });
  if (!res.ok) throw new Error(res.error || 'Could not record the export');
}

export async function downloadAuditedCsv(
  surface: ConsoleExportSurface,
  filename: string,
  headers: string[],
  rows: unknown[][],
  filters: Readonly<Record<string, string | number | boolean | null | undefined>> = {},
): Promise<void> {
  await recordConsoleExport(surface, rows.length, filters);
  const csv = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join(
    '\r\n',
  );
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
