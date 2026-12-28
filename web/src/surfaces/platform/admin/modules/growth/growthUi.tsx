import { useEffect, useId, useRef, type ReactNode } from 'react';
import { PlugZapIcon, RefreshCwIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import type { AdminTableDetail } from '@admin/shell/AdminTable';
import { useAdminDetail, type AdminDetailSpec } from '@admin/shell/detail/adminDetailContext';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import type { PromoStatus, ReferralClaimStatus } from './growthApi';

const SHORT_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
const DATE_TIME: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return Number.isNaN(Date.parse(iso)) ? '' : formatDateTime(iso, SHORT_DATE);
}

const UTC_DAY: Intl.DateTimeFormatOptions = { ...SHORT_DATE, timeZone: 'UTC' };

/**
 * A series' `YYYY-MM-DD` UTC day, the same day in every zone. Formatted as the
 * instant of its UTC midnight in the browser's zone, it read as the day
 * before anywhere west of Greenwich.
 */
export function utcDayLabel(day: string): string {
  const iso = `${day}T00:00:00Z`;
  return Number.isNaN(Date.parse(iso)) ? day : formatDateTime(iso, UTC_DAY);
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  return Number.isNaN(Date.parse(iso)) ? '' : formatDateTime(iso, DATE_TIME);
}

/** A 0–1 ratio as a whole percentage, or an em dash when there is no ratio yet. */
export function ratioLabel(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : `${Math.round(value * 100)}%`;
}

const TONE = {
  good: 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] text-good',
  accent: 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
  warn: 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] text-warn',
  bad: 'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] text-bad',
  muted: 'border-edge text-ink3',
} as const;

export type ChipTone = keyof typeof TONE;

export function Chip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return <span className={cn(consoleChrome.badge, TONE[tone])}>{children}</span>;
}

export const PROMO_STATUS_META: Record<PromoStatus, { label: string; tone: ChipTone }> = {
  live: { label: 'Live', tone: 'good' },
  scheduled: { label: 'Scheduled', tone: 'accent' },
  exhausted: { label: 'Used up', tone: 'warn' },
  expired: { label: 'Expired', tone: 'muted' },
  inactive: { label: 'Inactive', tone: 'muted' },
  archived: { label: 'Archived', tone: 'muted' },
};

export function PromoStatusChip({ status }: { status: PromoStatus }) {
  const meta = PROMO_STATUS_META[status];
  return <Chip tone={meta.tone}>{meta.label}</Chip>;
}

export const CLAIM_STATUS_META: Record<ReferralClaimStatus, { label: string; tone: ChipTone }> = {
  pending: { label: 'Joined', tone: 'accent' },
  activated: { label: 'Activated', tone: 'good' },
  revoked: { label: 'Revoked', tone: 'warn' },
};

export function ClaimStatusChip({ status }: { status: ReferralClaimStatus }) {
  const meta = CLAIM_STATUS_META[status];
  return <Chip tone={meta.tone}>{meta.label}</Chip>;
}

/** What each fraud heuristic on a claim means, for the sidebar and the chip's title. */
const REFERRAL_FLAG_META: Record<string, { label: string; explain: string }> = {
  same_domain: {
    label: 'Same domain',
    explain:
      'The friend and the referrer share a non-webmail email domain — usually colleagues, sometimes one person with two accounts.',
  },
  burst: {
    label: 'Burst',
    explain:
      'The referrer had five or more claims within 24 hours of this one — a link posted somewhere public, or accounts made to farm rewards.',
  },
};

export function flagMeta(flag: string): { label: string; explain: string } {
  return (
    REFERRAL_FLAG_META[flag] ?? {
      label: flag.replace(/_/g, ' '),
      explain: 'A heuristic the server raised on this claim.',
    }
  );
}

export function FlagChip({ flag }: { flag: string }) {
  const meta = flagMeta(flag);
  return (
    <span title={meta.explain}>
      <Chip tone="warn">{meta.label}</Chip>
    </span>
  );
}

/**
 * The backend ships separately from the console and can lag it: a missing
 * route reads as "not installed yet", never as a crash or a bare 404.
 */
export function GrowthUnavailable({
  what,
  detail,
  onRetry,
}: {
  what: string;
  detail: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div className={cn(consoleChrome.empty, 'gap-2 py-8')} role="status">
      <PlugZapIcon className="h-5 w-5 text-ink3" aria-hidden="true" />
      <p className="text-sm font-semibold text-ink">{what}: not installed on this server yet</p>
      <p className="max-w-md text-[11px] leading-4 text-ink3">{detail}</p>
      {onRetry ? (
        <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
          <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" /> Check again
        </button>
      ) : null}
    </div>
  );
}

const PERIOD_OPTIONS = [7, 30, 90] as const;
export type GrowthPeriod = (typeof PERIOD_OPTIONS)[number];

export function parsePeriod(value: string | null): GrowthPeriod {
  const parsed = Number(value);
  return (PERIOD_OPTIONS as readonly number[]).includes(parsed) ? (parsed as GrowthPeriod) : 30;
}

export function PeriodSwitch({
  value,
  onChange,
  disabled = false,
}: {
  value: GrowthPeriod;
  onChange: (next: GrowthPeriod) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="Period"
      className="inline-flex gap-0.5 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_70%,transparent)] p-0.5"
    >
      {PERIOD_OPTIONS.map((days) => (
        <button
          tabIndex={disabled ? -1 : 0}
          key={days}
          type="button"
          aria-pressed={value === days}
          disabled={disabled}
          onClick={() => onChange(days)}
          className={cn(
            'min-h-7 rounded-md px-2 text-[11px] font-semibold tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] disabled:opacity-50',
            value === days ? 'bg-panel text-ink shadow-theme-sm' : 'text-ink3 hover:text-ink',
          )}
        >
          {days} days
        </button>
      ))}
    </div>
  );
}

/** A ribbon medal for the top three referrers, in theme tones. */
export function RankMedal({ rank }: { rank: number }) {
  if (rank > 3) {
    return (
      <span className="inline-block w-6 text-center text-[11px] tabular-nums text-ink3">
        {rank}
      </span>
    );
  }
  const tone =
    rank === 1
      ? 'var(--warn)'
      : rank === 2
        ? 'var(--text-3)'
        : 'color-mix(in srgb, var(--warn) 55%, var(--bad))';
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
      role="img"
      aria-label={rank === 1 ? 'First place' : rank === 2 ? 'Second place' : 'Third place'}
    >
      <path d="M7 2h4l2 6H9z" fill={tone} opacity="0.55" />
      <path d="M17 2h-4l-2 6h4z" fill={tone} opacity="0.8" />
      <circle cx="12" cy="15" r="7" fill={tone} />
      <circle
        cx="12"
        cy="15"
        r="5"
        fill="none"
        stroke="var(--surface)"
        strokeOpacity="0.55"
        strokeWidth="1"
      />
      <text
        x="12"
        y="15"
        dominantBaseline="central"
        textAnchor="middle"
        className="text-[8px] font-bold"
        style={{ fill: 'var(--surface)' }}
      >
        {rank}
      </text>
    </svg>
  );
}

/**
 * Keeps the open record in the URL (`?open=`) for a list whose rows open the
 * console's details sidebar through `AdminTable`'s `detail` spec.
 *
 * A row the operator opens (click, Enter, J/K) is written to the URL; closing
 * the sidebar clears it; and a link or reload carrying `?open=` opens that row
 * once the list has loaded, with the same spec the table builds.
 */
export function useRecordDetailUrl<Row>({
  rows,
  rowKey,
  detail,
  openKey,
  setOpenKey,
  ready,
}: {
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  detail: AdminTableDetail<Row>;
  openKey: string | null;
  setOpenKey: (key: string | null) => void;
  ready: boolean;
}): string | null {
  const host = useAdminDetail();
  const owner = useId();
  const spec = host?.spec ?? null;
  const keys = rows.map(rowKey);
  const specIsOurs = spec !== null && keys.includes(spec.key);

  const build = (index: number): AdminDetailSpec | null => {
    const row = rows[index];
    if (row === undefined) return null;
    return {
      key: rowKey(row),
      owner,
      title: detail.title ? detail.title(row) : rowKey(row),
      ...(detail.subtitle ? { subtitle: detail.subtitle(row) } : {}),
      ...(detail.icon ? { icon: detail.icon } : {}),
      ...(detail.badges ? { badges: detail.badges(row) } : {}),
      body: detail.render ? (
        detail.render(row)
      ) : (
        <AdminDetailSection fields={detail.fields?.(row) ?? []} />
      ),
      ...(detail.actions ? { actions: detail.actions(row) } : {}),
      position: `${index + 1} of ${rows.length}`,
      onPrevious: index > 0 ? () => openRef.current(index - 1) : undefined,
      onNext: index < rows.length - 1 ? () => openRef.current(index + 1) : undefined,
    };
  };
  const open = (index: number) => {
    const next = build(index);
    if (next && host) host.open(next);
  };
  const openRef = useRef(open);
  openRef.current = open;

  // Sidebar → URL.
  const previousKey = useRef<string | null>(null);
  const specKey = specIsOurs ? spec.key : null;
  useEffect(() => {
    if (specKey && specKey !== openKey) setOpenKey(specKey);
    if (!specKey && previousKey.current && openKey === previousKey.current) setOpenKey(null);
    previousKey.current = specKey;
    // Only a change of the open record writes the URL; `openKey` is read, not watched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specKey]);

  // URL → sidebar, once per distinct `?open=` value and only after the rows load.
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!openKey) {
      handled.current = null;
      return;
    }
    if (!ready || !host || handled.current === openKey) return;
    if (host.spec?.key === openKey) {
      handled.current = openKey;
      return;
    }
    // Not in this list yet (a code just created, a reload in flight): try
    // again the next time the list settles.
    const index = keys.indexOf(openKey);
    if (index < 0) return;
    handled.current = openKey;
    openRef.current(index);
    // `keys` follows `rows`; `ready` flips once they arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey, ready, host]);

  // Fresh rows, or a fresh `detail` (an action going busy), re-render a record
  // this hook opened (the table refreshes its own). One the settled list no
  // longer holds — archived out of a status filter — closes rather than keep
  // offering actions on the state it had. Callers memoise `detail`.
  const keysSignature = keys.join('\n');
  useEffect(() => {
    const current = host?.spec;
    if (!current || current.owner !== owner) return;
    const index = keys.indexOf(current.key);
    if (index >= 0) openRef.current(index);
    else if (ready) host?.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, keysSignature, detail]);

  // A list that unmounts takes the record it opened with it.
  const hostRef = useRef(host);
  hostRef.current = host;
  useEffect(
    () => () => {
      const current = hostRef.current;
      if (current?.spec?.owner === owner) current.close();
    },
    [owner],
  );

  return specIsOurs ? spec.key : null;
}
