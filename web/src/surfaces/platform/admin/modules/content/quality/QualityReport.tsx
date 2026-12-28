import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { RefreshCwIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';

export type ReportState<T> =
  { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; data: T };

/** One read-only report fetch; a newer Refresh wins over a slower earlier one. */
export function useReport<T>(
  fetcher: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>,
) {
  const req = useLatestRequest();
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const [state, setState] = useState<ReportState<T>>({ status: 'loading' });

  const load = useCallback(() => {
    const id = req.begin();
    setState({ status: 'loading' });
    void fetcherRef.current().then(
      (res) => {
        if (!req.isLatest(id)) return;
        setState(
          res.ok ? { status: 'ready', data: res.data } : { status: 'error', error: res.error },
        );
      },
      (error: unknown) => {
        if (!req.isLatest(id)) return;
        setState({
          status: 'error',
          error: error instanceof Error ? error.message : 'Report unavailable',
        });
      },
    );
  }, [req]);

  useEffect(load, [load]);
  return { state, load };
}

/** The card a content-quality report renders in: title, Refresh, load and error states. */
export function ReportCard<T>({
  icon: Icon,
  title,
  info,
  state,
  loadingLabel,
  onRefresh,
  children,
}: {
  icon: LucideIcon;
  title: string;
  /** How to read the report, behind an eye beside its title. */
  info?: AdminInfo;
  state: ReportState<T>;
  loadingLabel: string;
  onRefresh: () => void;
  children: (data: T) => ReactNode;
}) {
  const loading = state.status === 'loading';
  return (
    <section className="mx-auto w-full max-w-3xl space-y-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface)_50%,transparent)] p-3 text-left">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-accent" aria-hidden />
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {info ? (
          <InfoButton info={{ title, ...info }} label={`About ${title}`} icon={Icon} />
        ) : null}
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={cn(btnCls, 'ms-auto')}
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          Refresh
        </button>
      </div>
      {state.status === 'loading' ? <LoadingLine>{loadingLabel}</LoadingLine> : null}
      {state.status === 'error' ? <ErrorRetry message={state.error} onRetry={onRefresh} /> : null}
      {state.status === 'ready' ? children(state.data) : null}
    </section>
  );
}

/** Table header cell for the dense report tables. */
export function Th({ children }: { children: ReactNode }) {
  return (
    <th scope="col" className="px-2 py-1.5 font-semibold">
      {children}
    </th>
  );
}
