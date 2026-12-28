/**
 * The building blocks every Analytics tab shares: a titled section whose
 * methodology sits behind an eye button, a sortable report table whose rows
 * open the console's details sidebar, metric cards with a period-over-period
 * chip, and the daily series charts.
 */
import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import {
  BadgeCheckIcon,
  DownloadIcon,
  Loader2Icon,
  MessageSquareTextIcon,
  UserPlusIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { plural } from '@/lib/utils/plural';
import { cn } from '@linearbits/shared/ui/cn';
import { downloadCsv, type CsvColumn } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { useToast } from '@admin/shell/ToastProvider';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import { BarStrip, StatCard, type StatDelta, type StatTone } from '@admin/shell/StatCard';
import type { EngagementReport } from './engagementApi';

/** `12.5%`, or `—` when there is no denominator to divide by. */
export function pct(value: number, total: number, digits = 1): string {
  return total > 0 ? ((value / total) * 100).toFixed(digits) + '%' : '—';
}

/**
 * A period-over-period chip, or a plain note when the previous period had
 * nothing to compare against (a percentage of zero is not a number).
 */
function periodChange(current: number, previous: number): { delta: StatDelta } | { note: string } {
  if (previous === 0) {
    return { note: current === 0 ? 'No change vs prior period' : 'New activity vs prior period' };
  }
  const percent = Math.round(((current - previous) / previous) * 100);
  return {
    delta: {
      value: percent,
      label: 'vs prior',
      format: (value) => `${value > 0 ? '+' : ''}${value}%`,
    },
  };
}

type MetricProps = Omit<ComponentProps<typeof StatCard>, 'value' | 'sub' | 'delta'> & {
  value: number | string;
  detail?: ReactNode;
  /** This period and the one before it, drawn as a delta chip. */
  compare?: readonly [current: number, previous: number];
  /** Which way is good news; more feedback reports, say, is not. */
  goodWhen?: StatDelta['goodWhen'];
};

/** A StatCard fed straight from the report: numbers are localised, changes become chips. */
export function Metric({ value, detail, compare, goodWhen, ...card }: MetricProps) {
  const change = compare ? periodChange(compare[0], compare[1]) : null;
  const note = change && 'note' in change ? change.note : undefined;
  // Without a chip (no prior-period base) the note still says so beside the detail.
  const sub =
    detail !== undefined && note ? (
      <>
        {detail} · {note}
      </>
    ) : (
      (detail ?? note)
    );
  return (
    <StatCard
      {...card}
      value={typeof value === 'number' ? value.toLocaleString() : value}
      {...(sub !== undefined ? { sub } : {})}
      {...(change && 'delta' in change
        ? { delta: { ...change.delta, ...(goodWhen ? { goodWhen } : {}) } }
        : {})}
    />
  );
}

export function MetricGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4', className)}>
      {children}
    </div>
  );
}

/** A titled block; what its numbers mean lives behind the eye, not under the table. */
export function Section({
  title,
  info,
  actions,
  children,
}: {
  title: string;
  info?: Omit<AdminInfo, 'title'>;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex min-h-7 flex-wrap items-center gap-1">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {info ? <InfoButton info={{ title, ...info }} label={`About ${title}`} /> : null}
        {actions ? <div className="ms-auto flex items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export type ReportColumn<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  sort?: (row: T) => string | number | null | undefined;
  numeric?: boolean;
};

/** A right-aligned, sortable count column. */
export function num<T>(header: string, get: (row: T) => number): ReportColumn<T> {
  return { header, cell: (row) => get(row).toLocaleString(), sort: get, numeric: true };
}

/** A sortable text column; an empty value reads as a dash. */
export function txt<T>(header: string, get: (row: T) => string): ReportColumn<T> {
  return { header, cell: (row) => get(row) || '—', sort: get };
}

/** `num` and `txt` already bound to a table's row type, for inline column lists. */
export type ColumnKit<T> = {
  num: (header: string, get: (row: T) => number) => ReportColumn<T>;
  txt: (header: string, get: (row: T) => string) => ReportColumn<T>;
};

const COLUMN_KIT = { num, txt };

/**
 * Row keys that stay unique when two rows share a natural key (two actions with
 * the same wording, a navigation pair seen twice) — the table and the details
 * sidebar both address rows by key.
 */
function uniqueKeys<T>(rows: readonly T[], natural: (row: T) => string) {
  const keys = new Map<T, string>();
  const seen = new Map<string, number>();
  for (const row of rows) {
    const base = natural(row);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    keys.set(row, count ? `${base}#${count}` : base);
  }
  return (row: T) => keys.get(row) ?? natural(row);
}

/**
 * The report's tables: sortable by every column, and a click on a record row
 * opens the console's details sidebar (pass `detail={false}` for aggregate
 * lists whose rows are not records).
 */
export function ReportTable<T>({
  label,
  rows,
  rowKey,
  columns,
  detail,
  minWidth = '36rem',
}: {
  label: string;
  rows: readonly T[];
  rowKey: (row: T) => string;
  /**
   * The columns, or a function of the kit — the kit's `num`/`txt` are typed by
   * `rows`, which a generic `num(…)` inside an inline array cannot infer.
   */
  columns: readonly ReportColumn<T>[] | ((kit: ColumnKit<T>) => readonly ReportColumn<T>[]);
  detail?: AdminTableDetail<T> | false;
  minWidth?: string;
}) {
  const key = useMemo(() => uniqueKeys(rows, rowKey), [rowKey, rows]);
  const resolved = typeof columns === 'function' ? columns(COLUMN_KIT) : columns;
  const adminColumns = resolved.map((column): AdminColumn<T> => ({
    id: column.header,
    header: column.header,
    cell: column.cell,
    headerClassName: 'normal-case tracking-normal',
    ...(column.sort ? { sortValue: column.sort } : {}),
    ...(column.numeric ? { align: 'right' as const } : {}),
  }));
  return (
    <div className="overflow-hidden rounded-xl border border-edge bg-panel">
      {rows.length > 0 ? (
        <div className="flex items-center justify-between gap-2 border-b border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] px-2.5 py-0.5">
          <span className="text-[10px] tabular-nums text-ink3">
            {rows.length.toLocaleString()} {rows.length === 1 ? 'row' : 'rows'}
          </span>
          <ReportCsvButton label={label} rows={rows} columns={resolved} />
        </div>
      ) : null}
      <AdminTable
        label={label}
        rows={rows}
        columns={adminColumns}
        rowKey={key}
        minWidth={minWidth}
        className="max-h-[32rem]"
        empty="No measured activity in this period."
        {...(detail !== undefined ? { detail } : {})}
      />
    </div>
  );
}

function slug(label: string): string {
  return (
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'report'
  );
}

/**
 * CSV of exactly what the table holds for the selected period and filters.
 * The raw values come from each column's sort getter (counts stay numbers);
 * a column without one exports its cell only when that is plain text. The
 * export audit row is written first, and no file is made if it fails.
 */
function ReportCsvButton<T>({
  label,
  rows,
  columns,
}: {
  label: string;
  rows: readonly T[];
  columns: readonly ReportColumn<T>[];
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const exportRows = async () => {
    setBusy(true);
    try {
      await recordConsoleExport('analytics_report', rows.length, { table: label });
    } catch (err) {
      toast(
        `Export not recorded, so no file was made: ${err instanceof Error ? err.message : String(err)}`,
        'bad',
      );
      setBusy(false);
      return;
    }
    const csvColumns: CsvColumn<T>[] = columns.map((column) => ({
      header: column.header,
      value: (row) => {
        if (column.sort) return column.sort(row) ?? '';
        const cell = column.cell(row);
        return typeof cell === 'string' || typeof cell === 'number' ? cell : '';
      },
    }));
    downloadCsv(`analytics-${slug(label)}`, csvColumns, rows);
    toast(
      `Exported ${rows.length.toLocaleString()} ${plural(rows.length, 'row')} of ${label}`,
      'good',
    );
    setBusy(false);
  };
  return (
    <button
      tabIndex={busy ? -1 : 0}
      type="button"
      onClick={() => void exportRows()}
      disabled={busy}
      aria-label={`Export ${label} as CSV`}
      className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[10px] font-semibold text-ink3 transition hover:bg-panel2 hover:text-ink disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
    >
      {busy ? (
        <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" />
      ) : (
        <DownloadIcon className="h-3 w-3" aria-hidden="true" />
      )}
      CSV
    </button>
  );
}

/** A horizontal share bar for a table cell: the value against the largest one. */
export function ShareBar({ value, max }: { value: number; max: number }) {
  const width = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <span className="flex min-w-[8rem] items-center gap-2">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel2" aria-hidden="true">
        <span className="block h-full rounded-full bg-accent" style={{ width: `${width}%` }} />
      </span>
      <span className="w-12 text-right tabular-nums text-ink">{value.toLocaleString()}</span>
    </span>
  );
}

type Series = {
  label: string;
  icon: LucideIcon;
  tone: StatTone;
  values: number[];
  /** Distinct-user series are not additive across days: show the peak instead. */
  distinct?: boolean;
};

/** The report's four daily series as small bar charts over the same UTC days. */
export function DailySeries({ days }: { days: EngagementReport['daily'] }) {
  if (days.length === 0) return null;
  const series: Series[] = [
    {
      label: 'Daily active learners',
      icon: UsersIcon,
      tone: 'accent',
      values: days.map((day) => day.activeUsers),
      distinct: true,
    },
    {
      label: 'New registrations',
      icon: UserPlusIcon,
      tone: 'good',
      values: days.map((day) => day.newUsers),
    },
    {
      label: 'Verified solves',
      icon: BadgeCheckIcon,
      tone: 'info',
      values: days.map((day) => day.verifiedSolves),
    },
    {
      label: 'Feedback reports',
      icon: MessageSquareTextIcon,
      tone: 'warn',
      values: days.map((day) => day.feedback),
    },
  ];
  const first = days[0]!.day;
  const last = days[days.length - 1]!.day;
  const dates = days.map((day) => day.day);
  return (
    <Section
      title="Daily activity"
      info={{
        summary: 'Each series by UTC day across the selected period.',
        points: ['Hover a bar to read that day’s value.'],
        note: 'Partial edge days are included. Active learners count distinct learners per day, so the card shows the peak day rather than a sum.',
      }}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {series.map(({ label, icon: Icon, tone, values, distinct }) => {
          const total = values.reduce((sum, value) => sum + value, 0);
          const peak = Math.max(0, ...values);
          return (
            <figure key={label} className="rounded-xl border border-edge bg-panel px-3 py-2.5">
              <figcaption className="flex items-center gap-1.5 text-[11px] font-semibold text-ink3">
                <Icon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {label}
                <span className="ms-auto tabular-nums text-ink">
                  {distinct ? `peak ${peak.toLocaleString()}` : total.toLocaleString()}
                </span>
              </figcaption>
              <BarStrip
                data={values}
                tone={tone}
                className="mt-2 h-16 w-full"
                label={`${label} by UTC day`}
                labels={dates}
              />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-ink3">
                <span>{first}</span>
                <span>{last}</span>
              </div>
            </figure>
          );
        })}
      </div>
    </Section>
  );
}

export function Cloud({
  title,
  terms,
  unit,
  onSelect,
}: {
  title: string;
  terms: { label: string; count: number }[];
  unit: string;
  onSelect: (label: string) => void;
}) {
  const positive = terms.filter((term) => term.count > 0);
  const max = Math.max(1, ...positive.map((term) => term.count));
  return (
    <section className="rounded-xl border border-edge bg-panel p-4">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <div className="mt-3 flex min-h-24 flex-wrap items-center gap-2" aria-label={title}>
        {positive.length ? (
          positive.map((term) => (
            <button
              tabIndex={0}
              key={term.label}
              type="button"
              onClick={() => onSelect(term.label)}
              title={term.count + ' ' + unit}
              aria-label={term.label + ': ' + term.count + ' ' + unit}
              className="rounded-md px-2 py-1 text-accent transition hover:bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
              style={{
                fontSize: 14 + Math.round(16 * Math.sqrt(term.count / max)) + 'px',
                opacity: 0.55 + 0.45 * Math.sqrt(term.count / max),
              }}
            >
              {term.label}
            </button>
          ))
        ) : (
          <span className="text-sm text-ink3">No measured terms yet.</span>
        )}
      </div>
    </section>
  );
}

/** A filter that a cloud or a sidebar applied, with the way back out. */
export function ActiveFilter({
  label,
  value,
  clearLabel,
  onClear,
}: {
  label: string;
  value: string;
  clearLabel: string;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_35%,var(--border))] bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)] px-3 py-1.5 text-xs text-ink">
      {label}: <strong>{value}</strong>
      <button
        tabIndex={0}
        type="button"
        className="ms-auto font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
        onClick={onClear}
      >
        {clearLabel}
      </button>
    </div>
  );
}

export type RoomRankMetric =
  'uniqueVisitors' | 'visits' | 'repeatVisits' | 'interactions' | 'verifiedSolvesAfterRoom';

export const ROOM_SECTION_INFO = {
  summary:
    'Coding and solves count distinct learners within seven days after a consented room open on the same problem.',
  note: 'Published problem rooms with no visits are included, including matching rooms when a pattern is selected.',
};

/** Compute top-10 popular and bottom-10 least visited memory rooms. */
export function rankEngagementRooms(
  rooms: EngagementReport['rooms'],
  rankBy: RoomRankMetric,
): { popular: EngagementReport['rooms']; least: EngagementReport['rooms'] } {
  const popular = [...rooms]
    .sort((a, b) => b[rankBy] - a[rankBy] || b.visits - a.visits || a.id.localeCompare(b.id))
    .slice(0, 10);
  const least = [...rooms]
    .sort((a, b) => a[rankBy] - b[rankBy] || a.visits - b.visits || a.id.localeCompare(b.id))
    .slice(0, 10);
  return { popular, least };
}
