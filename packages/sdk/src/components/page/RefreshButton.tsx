import { RefreshCwIcon } from 'lucide-react';
import { Btn, chromeText, cn } from './base';
import { oldestRead } from './format';
import { Timestamp } from './Timestamp';

type ReadTime = number | string | Date | null | undefined;
/** Several reads' times; `false` (from `readTimeOf`) marks a read that does not apply. */
type ReadTimes = readonly (ReadTime | false)[];

function epochOf(time: ReadTime | false): number | null | false {
  if (time === false) return false;
  if (time === null || time === undefined) return null;
  const ms = time instanceof Date ? time.getTime() : new Date(time).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * One time for a screen fed by one read or several: the oldest of a list (so
 * "Updated …" never claims more than the stalest figure shows), `null` until
 * every read has landed; a `false` entry is skipped.
 */
function readTime(at: ReadTime | ReadTimes): ReadTime {
  return Array.isArray(at) ? oldestRead(...at.map(epochOf)) : (at as ReadTime);
}

/**
 * "Updated 3 min. ago" for live data: the time a read last succeeded, as a
 * `<time>` with the full date in its tooltip, kept current on one shared clock.
 * `at` takes several reads' times (`[orders.updatedAt, stock.updatedAt]`): the
 * oldest is shown, and nothing until every read has landed; `false`
 * (`readTimeOf(tasks)` for a refused read) is skipped. Renders nothing
 * until there is a time (`null` before the first read). `label` replaces the
 * "Updated" prefix and `locale` words the time ("قبل 3 دقائق") for another
 * language.
 */
export function UpdatedAt({
  at,
  label = 'Updated',
  locale,
  className,
}: {
  readonly at: ReadTime | ReadTimes;
  readonly label?: string | undefined;
  readonly locale?: string | undefined;
  readonly className?: string | undefined;
}) {
  const time = readTime(at);
  if (time === null || time === undefined) return null;
  return (
    <span className={cn(chromeText.xs, 'text-ink3 tabular-nums', className)}>
      {label} <Timestamp value={time} show="relative" locale={locale} />
    </span>
  );
}

/**
 * Re-reads a screen's data; spins while a read is in flight (still for reduced
 * motion). `updatedAt` (a resource's `updatedAt`, or several as an array)
 * shows "Updated …" before it. `label` and `updatedLabel` replace "Refresh"
 * and "Updated", and `locale` words the time, for another language.
 */
export function RefreshButton({
  loading,
  onClick,
  disabled = false,
  updatedAt,
  label = 'Refresh',
  updatedLabel,
  locale,
}: {
  readonly loading: boolean;
  readonly onClick: () => void;
  readonly disabled?: boolean | undefined;
  readonly updatedAt?: ReadTime | ReadTimes;
  readonly label?: string | undefined;
  readonly updatedLabel?: string | undefined;
  /** The language of the "Updated …" time; the viewer's when absent. */
  readonly locale?: string | undefined;
}) {
  const button = (
    <Btn
      variant="quiet"
      disabled={disabled}
      aria-busy={loading}
      icon={
        <RefreshCwIcon
          className={cn('size-3.5', loading && 'animate-spin motion-reduce:animate-none')}
        />
      }
      onClick={onClick}
    >
      {label}
    </Btn>
  );
  if (updatedAt === undefined) return button;
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <UpdatedAt at={updatedAt} label={updatedLabel} locale={locale} />
      {button}
    </span>
  );
}
