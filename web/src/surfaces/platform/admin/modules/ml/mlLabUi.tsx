import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PlugZapIcon, RefreshCwIcon } from 'lucide-react';
import type { FetchResult } from '@linearbits/shared/api/client';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { btnCls } from '@admin/shell/forms/adminFormUi';

const TONE = {
  good: 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] text-good',
  accent: 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
  warn: 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] text-warn',
  bad: 'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] text-bad',
  muted: 'border-edge text-ink3',
} as const;

type MlTone = keyof typeof TONE;

export function MlChip({
  tone,
  title,
  children,
}: {
  tone: MlTone;
  title?: string;
  children: ReactNode;
}) {
  return (
    <span className={cn(consoleChrome.badge, TONE[tone])} title={title}>
      {children}
    </span>
  );
}

/** A 0–1 probability as a whole percent; em dash when not a number. */
export function pctLabel(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value * 100)}%` : '—';
}

/** `days_since_last_active` → "days since last active". */
export function featureLabel(feature: string): string {
  return feature.replace(/_/g, ' ');
}

/** A compact number: integers as-is, everything else to 3 significant digits. */
export function numLabel(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Number.isInteger(value)) return value.toLocaleString();
  return Number(value.toPrecision(3)).toLocaleString();
}

type MlReadState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: string; httpStatus: number }
  | { status: 'ready'; data: T };

/** One staff read; a newer reload wins over a slower earlier one. */
export function useMlRead<T>(fetcher: () => Promise<FetchResult<T>>, deps: readonly unknown[]) {
  const req = useLatestRequest();
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const [state, setState] = useState<MlReadState<T>>({ status: 'loading' });
  const load = useCallback(() => {
    const id = req.begin();
    setState({ status: 'loading' });
    void fetcherRef.current().then(
      (res) => {
        if (!req.isLatest(id)) return;
        setState(
          res.ok
            ? { status: 'ready', data: res.data }
            : { status: 'error', error: res.error, httpStatus: res.status },
        );
      },
      (error: unknown) => {
        if (!req.isLatest(id)) return;
        setState({
          status: 'error',
          error: error instanceof Error ? error.message : 'Request failed',
          httpStatus: 0,
        });
      },
    );
  }, [req]);
  // `deps` are the inputs the fetcher closes over (limit, days, reload).
  useEffect(load, [load, ...deps]);
  return { state, load };
}

/**
 * The quiet notice for an `available:false` answer, a route the server does
 * not have yet, or a staff gate that refuses this operator. Never an error
 * page: the ML service is optional infrastructure.
 */
export function MlUnavailable({
  reason,
  httpStatus,
  onRetry,
}: {
  reason: string;
  httpStatus?: number;
  onRetry?: () => void;
}) {
  const headline =
    httpStatus === 404
      ? 'ML staff routes are not installed on this server yet'
      : httpStatus === 403
        ? 'Your role cannot read the ML staff routes'
        : 'ML tools are unavailable';
  return (
    <div className={cn(consoleChrome.empty, 'gap-2 py-8')} role="status">
      <PlugZapIcon className="h-5 w-5 text-ink3" aria-hidden="true" />
      <p className="text-sm font-semibold text-ink">{headline}</p>
      {reason ? <p className="max-w-md text-[11px] leading-4 text-ink3">{reason}</p> : null}
      {onRetry ? (
        <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
          <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" /> Check again
        </button>
      ) : null}
    </div>
  );
}

/** A labelled horizontal probability bar (0–1). */
export function ProbabilityBar({
  label,
  value,
  tone = 'accent',
}: {
  label: string;
  value: number;
  tone?: 'accent' | 'good' | 'warn' | 'bad';
}) {
  const width = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="grid grid-cols-[minmax(6rem,10rem)_1fr_3rem] items-center gap-2 text-xs">
      <span className="truncate text-ink2" title={label}>
        {label}
      </span>
      <span className="h-2 overflow-hidden rounded-full bg-panel2" aria-hidden="true">
        <span
          className="block h-full rounded-full"
          style={{ width: `${width}%`, background: `var(--${tone})` }}
        />
      </span>
      <span className="text-right tabular-nums text-ink3">{pctLabel(value)}</span>
    </div>
  );
}
