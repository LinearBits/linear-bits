import { formatDateTime } from '@admin/lib/format';
import type { ResourceRow } from '@admin/modules/data/resourceApi';

/** A session or participant column as display text; '—' when the row has none. */
export function cell(row: ResourceRow, key: string): string {
  const v = row[key];
  if (v == null) return '—';
  return String(v);
}

export function asStringOrEmpty(value: unknown): string {
  if (value == null) return '';
  return String(value);
}

export function asTrimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** A timestamp column in the operator's locale, or the raw value when it is not a date. */
export function timeCell(row: ResourceRow, key: string): string {
  const raw = cell(row, key);
  if (raw === '—' || Number.isNaN(new Date(raw).getTime())) return raw;
  return formatDateTime(raw, { dateStyle: 'medium', timeStyle: 'short' });
}

export function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

export function rubricSummary(rubric: unknown): string {
  const items = parseJsonArray(rubric);
  if (!items.length) return '—';
  let scored = 0;
  let total = 0;
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const score = Number((item as { score?: unknown }).score);
    // 0 is "unscored", not a bottom score: every rubric template seeds score: 0,
    // and the product's own debrief averages with the same `> 0` rule. Counting
    // the zeros here would drag every session's average toward the floor.
    if (Number.isFinite(score) && score > 0) {
      scored += 1;
      total += score;
    }
  }
  if (!scored) return `${items.length} criteria · unscored`;
  const avg = total / scored;
  return `${items.length} criteria · avg ${avg.toFixed(1)}/5 (${scored} scored)`;
}

export function briefLabel(brief: unknown): string {
  const obj = parseJsonObject(brief);
  const candidate =
    asTrimmed(obj.candidateName) ||
    asTrimmed(obj.candidate) ||
    asTrimmed(obj.name) ||
    asTrimmed(obj.role) ||
    asTrimmed(obj.company);
  return candidate || '—';
}

/** Seconds under a minute, minutes under two hours, then hours and minutes. */
export function durationLabel(created?: string | null, ended?: string | null): string {
  if (!created || !ended || created === '—' || ended === '—') return '—';
  const start = new Date(created).getTime();
  const end = new Date(ended).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return '—';
  const ms = end - start;
  const clamped = Math.max(0, ms);
  const seconds = Math.round(clamped / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(clamped / 60_000);
  if (minutes < 120) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** Shared tone for session status and participant admission pills. */
export function pillTone(value: string): string {
  switch (value.toLowerCase()) {
    case 'active':
    case 'approved':
      return 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good';
    case 'pending':
      return 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn';
    case 'kicked':
      return 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad';
    default:
      return 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] text-ink3';
  }
}

export const RECOMMENDATIONS = [
  ['', 'Unset'],
  ['strong_hire', 'Strong hire'],
  ['hire', 'Hire'],
  ['lean_hire', 'Lean hire'],
  ['no_hire', 'No hire'],
] as const;
