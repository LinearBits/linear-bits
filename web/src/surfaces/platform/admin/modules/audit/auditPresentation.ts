export type AuditTone = 'good' | 'bad' | 'neutral';

const BAD_WORDS = new Set(['delete', 'anonymize', 'refund', 'revoke', 'erase']);
const GOOD_WORDS = new Set(['create', 'publish']);

/**
 * Badge tone for an action verb. Matched per word (`orbit.comment.delete`,
 * `credential_revoke`), so `unpublish` is not read as a publish.
 */
export function auditActionTone(action: string): AuditTone {
  const words = action.toLowerCase().split(/[^a-z]+/);
  if (words.some((word) => BAD_WORDS.has(word))) return 'bad';
  if (words.some((word) => GOOD_WORDS.has(word))) return 'good';
  return 'neutral';
}

export const AUDIT_TONE_CLASS: Record<AuditTone, string> = {
  good: 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
  bad: 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad',
  neutral: '',
};

/**
 * Where the audited record lives in the console, or null when no module opens
 * it. `/data` only links tables the explorer's catalog actually has — many audit
 * resources (`billing`, `site_config`) are features, not tables. Every target is
 * gated by `canOpen(moduleId)`, so a viewer is never linked into a module that
 * would bounce them; a refused owning module falls back to the explorer row.
 */
export function auditRecordHref(
  resource: string,
  recordId: string | null,
  tables: ReadonlySet<string>,
  canOpen: (moduleId: string) => boolean = () => true,
): string | null {
  if (resource === 'feature_flags' && canOpen('flags')) return '/admin/flags';
  if (!recordId) return null;
  const id = encodeURIComponent(recordId);
  if (resource === 'profiles' && canOpen('users')) return `/admin/users?open=${id}`;
  if (resource === 'product_feedback' && canOpen('feedback')) return `/admin/feedback?open=${id}`;
  if (tables.has(resource) && canOpen('database')) {
    return `/admin/data?resource=${encodeURIComponent(resource)}&open=${id}`;
  }
  return null;
}

export type AuditDiffStatus = 'added' | 'removed' | 'changed' | 'same';
type AuditDiffRow = {
  key: string;
  before: unknown;
  after: unknown;
  status: AuditDiffStatus;
};
export type AuditDiff =
  { kind: 'object'; rows: AuditDiffRow[] } | { kind: 'raw' } | { kind: 'none' };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** JSON with sorted keys, so `{a,b}` and `{b,a}` compare equal. */
function stableJson(value: unknown): string {
  if (value === undefined) return 'undefined';
  return JSON.stringify(value, (_key, v: unknown) =>
    isPlainObject(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}

/**
 * Key-level comparison of two snapshots. Objects (or one object against an
 * absent snapshot, as on create/delete) diff by key; anything else is shown raw.
 */
export function diffAuditSnapshots(before: unknown, after: unknown): AuditDiff {
  const hasBefore = before !== null && before !== undefined;
  const hasAfter = after !== null && after !== undefined;
  if (!hasBefore && !hasAfter) return { kind: 'none' };
  if ((hasBefore && !isPlainObject(before)) || (hasAfter && !isPlainObject(after))) {
    return { kind: 'raw' };
  }
  const b = (hasBefore ? before : {}) as Record<string, unknown>;
  const a = (hasAfter ? after : {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].sort();
  const rows = keys.map((key): AuditDiffRow => {
    const inBefore = Object.hasOwn(b, key);
    const inAfter = Object.hasOwn(a, key);
    const status: AuditDiffStatus =
      inBefore && !inAfter
        ? 'removed'
        : !inBefore && inAfter
          ? 'added'
          : stableJson(b[key]) === stableJson(a[key])
            ? 'same'
            : 'changed';
    return { key, before: b[key], after: a[key], status };
  });
  return { kind: 'object', rows };
}

/** A snapshot cell: strings bare, everything else as compact JSON. */
export function formatAuditValue(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}
