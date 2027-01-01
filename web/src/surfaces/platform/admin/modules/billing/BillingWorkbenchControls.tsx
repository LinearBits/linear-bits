import { useState, type Dispatch, type SetStateAction } from 'react';
import { RefreshCwIcon } from 'lucide-react';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { STATUS_OPTIONS } from './billingWorkbenchConfig';

export function SubscriberFilters({
  emailDraft,
  planIds,
  planFilter,
  statusFilter,
  onPlanFilterChange,
  onStatusFilterChange,
  onSearch,
}: {
  /** Seeds the input on mount and follows every keystroke, so a remount keeps the text. */
  emailDraft: { current: string };
  planIds: readonly string[];
  planFilter: string;
  statusFilter: string;
  onPlanFilterChange: (value: string) => void;
  onStatusFilterChange: Dispatch<SetStateAction<string>>;
  onSearch: (email: string) => void;
}) {
  const [emailFilter, setEmailFilter] = useState(() => emailDraft.current);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(emailFilter.trim());
      }}
    >
      <Field label="Email">
        <input
          className={inputCls}
          value={emailFilter}
          onChange={(e) => {
            emailDraft.current = e.target.value;
            setEmailFilter(e.target.value);
          }}
          placeholder="Search email"
        />
      </Field>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-1.5">
        <Field label="Plan">
          <select
            className={inputCls}
            value={planFilter}
            onChange={(e) => onPlanFilterChange(e.target.value)}
          >
            {['all', ...planIds].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select
            className={inputCls}
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button tabIndex={0} type="submit" className={primaryBtnCls}>
          Search
        </button>
        {/* The one revenue-ops question asked every day, so it is one
            click rather than two inside the Status select. */}
        <button
          tabIndex={0}
          type="button"
          className={cn(
            btnCls,
            statusFilter === 'past_due' &&
              'border-[color:color-mix(in_srgb,var(--bad)_50%,transparent)] text-bad',
          )}
          aria-pressed={statusFilter === 'past_due'}
          onClick={() => onStatusFilterChange((s) => (s === 'past_due' ? 'all' : 'past_due'))}
        >
          Past due
        </button>
      </div>
    </form>
  );
}

/**
 * The mirror panels read once on mount, and the operator keeps this screen open
 * while editing plans one route away — so each owns a refresh that doubles as
 * the retry on its own failure branch.
 */
export function RefreshButton({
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
      className={cn(btnCls, 'size-8 px-0')}
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={onClick}
    >
      <RefreshCwIcon className={cn('h-3.5 w-3.5', busy && 'animate-spin')} aria-hidden="true" />
    </button>
  );
}
