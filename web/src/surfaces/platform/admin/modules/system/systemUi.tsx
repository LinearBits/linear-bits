import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DownloadIcon, SearchIcon } from 'lucide-react';
import type { FetchResult } from '@linearbits/shared/api/client';
import { downloadCsv, type CsvColumn } from '@admin/lib/csv';
import { recordConsoleExport, type ConsoleExportSurface } from '@admin/lib/exportAudit';
import { useToast } from '@admin/shell/ToastProvider';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { EmptyStatePresentational } from '@linearbits/design/ui/StatePanels';
import { StatusCode } from '@linearbits/design/ui/TelemetryPrimitives';
import { SYSTEM_EXPORT_CAP, systemStatusTone } from './systemApi';

/**
 * One CSV flow for every System list: walk (or take the loaded rows), write
 * the audit row, and only then build the file. An export the server could not
 * record is not produced at all.
 */
export function useSystemCsvExport() {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <Row,>(options: {
      what: string;
      name: string;
      surface: ConsoleExportSurface;
      filters: Readonly<Record<string, string | number | boolean | null | undefined>>;
      columns: readonly CsvColumn<Row>[];
      collect: () => Promise<FetchResult<{ rows: Row[]; total: number; capped: boolean }>>;
    }) => {
      setBusy(true);
      try {
        const res = await options.collect();
        if (!res.ok) {
          toast(res.error || `Could not export ${options.what}`, 'bad');
          return;
        }
        try {
          await recordConsoleExport(options.surface, res.data.rows.length, {
            ...options.filters,
            ...(res.data.capped ? { capped_at: SYSTEM_EXPORT_CAP } : {}),
          });
        } catch (err) {
          toast(
            `Export not recorded, so no file was made: ${err instanceof Error ? err.message : String(err)}`,
            'bad',
          );
          return;
        }
        downloadCsv(options.name, options.columns, res.data.rows);
        toast(
          res.data.capped
            ? `Exported the first ${res.data.rows.length.toLocaleString()} of ${res.data.total.toLocaleString()} ${options.what} (cap ${SYSTEM_EXPORT_CAP.toLocaleString()}). Narrow the filter for the rest.`
            : `Exported ${res.data.rows.length.toLocaleString()} ${options.what}`,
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

export function ExportCsvButton({
  label,
  busy,
  disabled = false,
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
      className={cn(btnCls, 'min-h-8')}
      disabled={busy || disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
    </button>
  );
}

export type FetchState<T> =
  | { status: 'loading'; data: T | null }
  | { status: 'ready'; data: T }
  | { status: 'error'; data: T | null; error: string };

/**
 * Loads `load()` whenever `load` (memoise it on its filters) or `reload` changes and drops a response that a
 * newer request has overtaken. The previous data stays visible while loading.
 */
export function useSystemFetch<T>(
  load: () => Promise<FetchResult<T>>,
  reload: number,
): FetchState<T> {
  const request = useLatestRequest();
  const [state, setState] = useState<FetchState<T>>({ status: 'loading', data: null });

  useEffect(() => {
    const id = request.begin();
    setState((current) => ({ status: 'loading', data: current.data }));
    void load().then(
      (res) => {
        if (!request.isLatest(id)) return;
        if (res.ok) setState({ status: 'ready', data: res.data });
        else setState((current) => ({ status: 'error', data: current.data, error: res.error }));
      },
      (error: unknown) => {
        if (!request.isLatest(id)) return;
        const message = error instanceof Error ? error.message : 'Request failed';
        setState((current) => ({ status: 'error', data: current.data, error: message }));
      },
    );
  }, [load, reload, request]);

  return state;
}

/** URL-backed filter state; every filter change returns to the first page. */
export function useSystemParams() {
  const [params, setParams] = useSearchParams();
  const update = useCallback(
    (patch: Record<string, string | null>, resetPage = true) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          if (resetPage) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  const page = (() => {
    const n = Number(params.get('page'));
    return Number.isSafeInteger(n) && n > 1 ? n - 1 : 0;
  })();
  const setPage = useCallback(
    (next: number) => update({ page: next > 0 ? String(next + 1) : null }, false),
    [update],
  );
  return { params, update, page, setPage };
}

export function StatusBadge({ status }: { status: string }) {
  const label = status.replace(/_/g, ' ') || 'unknown';
  const tone = systemStatusTone(status);
  return <StatusCode code={label} tone={tone === 'neutral' ? 'default' : tone} />;
}

export function When({ iso }: { iso: string | null | undefined }) {
  if (!iso) return <span className="text-foreground-lighter">—</span>;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return <span className="text-foreground-lighter">—</span>;
  return (
    <time
      dateTime={iso}
      title={formatDateTime(iso, READABLE_DATE_TIME)}
      className="border-b border-dashed border-border-muted font-mono text-xs tabular-nums text-foreground-light"
    >
      {relativeTime(iso)}
    </time>
  );
}

export function stamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return formatDateTime(iso, READABLE_DATE_TIME);
}

/** The calm state for a table this database does not have. */
export function Unavailable({ what, detail }: { what: string; detail?: string | undefined }) {
  return (
    <EmptyStatePresentational
      role="status"
      title={`${what} is not recorded in this database`}
      description={
        detail ?? 'The table has not been created here, so there is nothing to show yet.'
      }
      className="m-3"
    />
  );
}

/** Search box that commits on Enter, so typing does not refetch per key. */
export function SearchBox({
  label,
  placeholder,
  value,
  onCommit,
}: {
  label: string;
  placeholder: string;
  value: string;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onCommit(draft.trim());
  };
  return (
    <form onSubmit={submit} className="flex min-w-0 flex-1 items-center gap-1.5 sm:max-w-xs">
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft.trim() !== value) onCommit(draft.trim());
        }}
        className={cn(inputCls, 'min-h-8')}
      />
      <button tabIndex={0} type="submit" className={btnCls} aria-label="Search">
        <SearchIcon className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </form>
  );
}

export function FilterSelect({
  label,
  value,
  options,
  onChange,
  allLabel,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  /** Label of the empty option; omit to make a choice required. */
  allLabel?: string;
}) {
  const known = !value || options.some((option) => option.value === value);
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(inputCls, 'min-h-8 w-auto max-w-[12rem]')}
    >
      {allLabel !== undefined ? <option value="">{allLabel}</option> : null}
      {known ? null : <option value={value}>{value}</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="search"
      aria-label={label}
      className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border-default bg-surface-75 px-3 py-2"
    >
      {children}
    </div>
  );
}

export function DetailList({ items }: { items: readonly [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-xs">
      {items.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className={consoleChrome.metaLabel}>{label}</dt>
          <dd className="min-w-0 break-words text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ListFooter({ total, children }: { total: number; children: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-default bg-surface-75 px-3 py-1.5 text-[11px] text-foreground-lighter">
      <span className="tabular-nums">
        {total.toLocaleString()} {total === 1 ? 'row' : 'rows'}
      </span>
      {children}
    </div>
  );
}
