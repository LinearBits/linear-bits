import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DownloadIcon, RefreshCwIcon, UserRoundIcon } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { type FetchResult } from '@linearbits/shared/api/client';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, stampedTime } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import { LEDGER_EXPORT_CAP } from './revenueLedgersApi';

export const PAGE_SIZE = 50;

const SHORT_DATE_TIME: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
};

export const SHORT_DATE: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
};

export function stamp(iso: string | null | undefined, options = SHORT_DATE_TIME): string {
  return iso ? formatDateTime(iso, options) : '—';
}

/** "3h ago · Oct 20, 2026, 10:00 AM" for the sidebar, or nothing. */
export function when(iso: string | null | undefined): string | null {
  return iso ? stampedTime(iso) || iso : null;
}

/** Stripe's status vocabulary, toned by what it means for revenue. */
function statusTone(status: string): string {
  switch (status) {
    case 'active':
      return 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] text-good';
    case 'trialing':
    case 'comp':
      return 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent';
    case 'past_due':
    case 'unpaid':
    case 'incomplete_expired':
    case 'failed':
      return 'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] text-bad';
    case 'canceled':
    case 'cancel_intent':
    case 'pending':
      return 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] text-warn';
    default:
      return '';
  }
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={cn(consoleChrome.badge, statusTone(status))}>{status || 'none'}</span>;
}

/**
 * The customer cell: a real button so keyboard users can open the account too.
 * It has no click handler of its own on purpose — its click reaches the row,
 * which opens the customer and the details sidebar together, once.
 */
export function CustomerCell({
  email,
  name,
  profileId,
  openable,
}: {
  email: string;
  name: string;
  profileId: string;
  openable: boolean;
}) {
  const label = email || name || profileId || 'Deleted account';
  const body = (
    <>
      <span className="line-clamp-2 font-medium text-ink [overflow-wrap:anywhere]" title={label}>
        {label}
      </span>
      {name && email ? (
        <span className="line-clamp-2 text-[11px] text-ink3 [overflow-wrap:anywhere]">{name}</span>
      ) : null}
    </>
  );
  if (!openable || !profileId) return <div className="max-w-[16rem]">{body}</div>;
  return (
    <button
      tabIndex={0}
      type="button"
      className="block max-w-[16rem] rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
      aria-label={`Open billing for ${label}`}
    >
      {body}
    </button>
  );
}

export function customerLabel(row: {
  email: string;
  display_name: string;
  profile_id: string;
}): string {
  return row.email || row.display_name || row.profile_id || 'Deleted account';
}

export function Mono({ children }: { children: ReactNode }) {
  return <span className="break-all font-mono text-[11px]">{children}</span>;
}

/** Sidebar actions every ledger record shares: the account link and its id. */
export function CustomerActions({
  profileId,
  canOpenAccounts,
  copy,
}: {
  profileId: string;
  canOpenAccounts: boolean;
  copy?: { label: string; text: string } | undefined;
}) {
  return (
    <>
      {copy?.text ? <CopyTextButton label={copy.label} text={copy.text} /> : null}
      {canOpenAccounts && profileId ? (
        <GuardedLink to={`/admin/users?open=${encodeURIComponent(profileId)}`} className={btnCls}>
          <UserRoundIcon className="h-3.5 w-3.5" aria-hidden="true" /> Open in Accounts
        </GuardedLink>
      ) : null}
    </>
  );
}

/** URL-backed filter state: each panel owns a prefix so panels never collide. */
export function useLedgerParams<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams();
  const values = useMemo(() => {
    const out = {} as Record<K, string>;
    for (const key of keys) out[key] = params.get(key) ?? '';
    return out;
    // `keys` is a module constant at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const set = useCallback(
    (patch: Partial<Record<K, string>>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch) as [K, string | undefined][]) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return [values, set] as const;
}

/** One page of a ledger, re-fetched whenever the filter key or page changes. */
export function usePagedLedger<T extends { rows: unknown[]; total: number }>(
  fetchPage: (paging: { start: number; end: number }) => Promise<FetchResult<T>>,
  filterKey: string,
) {
  const [page, setPage] = useState(0);
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useLatestRequest();
  const [pagedKey, setPagedKey] = useState(filterKey);
  if (pagedKey !== filterKey) {
    setPagedKey(filterKey);
    setPage(0);
  }
  const load = useCallback(async () => {
    const mine = request.begin();
    setLoading(true);
    const start = page * PAGE_SIZE;
    const res = await fetchPage({ start, end: start + PAGE_SIZE });
    if (!request.isLatest(mine)) return;
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Could not load the ledger');
      return;
    }
    if (page > 0 && start >= res.data.total) {
      setPage(Math.max(0, Math.ceil(res.data.total / PAGE_SIZE) - 1));
      return;
    }
    setError('');
    setData(res.data);
  }, [fetchPage, page, request]);
  useEffect(() => {
    void load();
  }, [load]);
  return { page, setPage, data, loading, error, load };
}

export function LedgerFrame({
  loading,
  error,
  hasData,
  onRetry,
  children,
}: {
  loading: boolean;
  error: string;
  hasData: boolean;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (loading && !hasData) return <LoadingLine>Loading…</LoadingLine>;
  if (error && !hasData) return <ErrorRetry message={error} onRetry={onRetry} />;
  return (
    <>
      {error ? <ErrorRetry layout="banner" message={error} onRetry={onRetry} /> : null}
      {children}
    </>
  );
}

export function ExportButton({
  label,
  busy,
  disabled,
  onClick,
}: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={busy || disabled ? -1 : 0}
      type="button"
      className={btnCls}
      disabled={busy || disabled}
      onClick={onClick}
      aria-label={label}
    >
      <DownloadIcon className="h-3 w-3" aria-hidden="true" /> CSV
    </button>
  );
}

export function RefreshIcon({
  label,
  busy,
  onClick,
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={busy ? -1 : 0}
      type="button"
      className={btnCls}
      disabled={busy}
      onClick={onClick}
      aria-label={label}
    >
      <RefreshCwIcon className={cn('h-3 w-3', busy && 'animate-spin')} aria-hidden="true" />
    </button>
  );
}

export function useCsvExport() {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <Row,>(
      what: string,
      walk: () => Promise<FetchResult<{ rows: Row[]; total: number; capped: boolean }>>,
      record: (rows: number) => Promise<void>,
      write: (rows: Row[]) => void,
    ) => {
      setBusy(true);
      try {
        const res = await walk();
        if (!res.ok) {
          toast(res.error || `Could not export ${what}`, 'bad');
          return;
        }
        if (res.data.rows.length === 0) {
          toast(`No ${what} match the current filters.`, 'info');
          return;
        }
        // The audit row first: an export the server could not record is not
        // produced at all.
        try {
          await record(res.data.rows.length);
        } catch (err) {
          toast(err instanceof Error ? err.message : `Could not export ${what}`, 'bad');
          return;
        }
        write(res.data.rows);
        toast(
          res.data.capped
            ? `Exported the newest ${res.data.rows.length.toLocaleString()} of ${res.data.total.toLocaleString()} ${what} (cap ${LEDGER_EXPORT_CAP.toLocaleString()}). Narrow the filter for the rest.`
            : `Exported ${res.data.rows.length.toLocaleString()} ${what}`,
          res.data.capped ? 'info' : 'good',
        );
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { busy, run };
}
