import { useRef, useState } from 'react';
import { FilterIcon, SearchIcon, SlidersHorizontalIcon } from 'lucide-react';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Popover } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import { SORT_OPTIONS, type AccountFilterValues } from './usersUrlState';

export function AccountFilters({
  rangeStart,
  rangeEnd,
  total,
  planIds,
  draft,
  appliedSummary,
  activeFilterCount,
  clearRevision,
  sortValue,
  onSortChange,
  onApply,
  onClear,
}: {
  rangeStart: number;
  rangeEnd: number;
  total: number;
  planIds: readonly string[];
  /** Seeds the fields on mount and follows every edit, so a remount keeps them. */
  draft: { current: AccountFilterValues };
  appliedSummary: string;
  activeFilterCount: number;
  clearRevision: number;
  sortValue: string;
  onSortChange: (value: string) => void;
  onApply: (next: AccountFilterValues) => void;
  onClear: () => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState(() => draft.current.q);
  const [planFilter, setPlanFilter] = useState(() => draft.current.plan);
  const [accountStatusFilter, setAccountStatusFilter] = useState(() => draft.current.accountStatus);
  const [adminsOnly, setAdminsOnly] = useState(() => draft.current.adminsOnly);
  const [joinedAfter, setJoinedAfter] = useState(() => draft.current.joinedAfter);
  const [joinedBefore, setJoinedBefore] = useState(() => draft.current.joinedBefore);
  const remember = (patch: Partial<AccountFilterValues>) => {
    draft.current = { ...draft.current, ...patch };
  };
  const [seenClearRevision, setSeenClearRevision] = useState(clearRevision);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  if (seenClearRevision !== clearRevision) {
    // A clear can start outside this form (the table's empty state), and the
    // drafts must reset in place: a keyed remount would swap the search input
    // out from under the operator.
    setSeenClearRevision(clearRevision);
    setQuery('');
    setPlanFilter('');
    setAccountStatusFilter('');
    setAdminsOnly(false);
    setJoinedAfter('');
    setJoinedBefore('');
    setFiltersOpen(false);
  }
  const datesInverted = Boolean(joinedAfter && joinedBefore && joinedAfter > joinedBefore);
  const apply = () => {
    if (datesInverted) return;
    setFiltersOpen(false);
    onApply({
      q: query.trim(),
      plan: planFilter,
      accountStatus: accountStatusFilter,
      adminsOnly,
      joinedAfter,
      joinedBefore,
    });
  };
  return (
    <>
      <div className="border-b border-border-default bg-surface-75 p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 id="accounts-directory-title" className="heading-default text-ink">
              Account directory
            </h2>
            <p className="font-mono text-[11px] tabular-nums text-foreground-lighter">
              {rangeStart}–{rangeEnd} of {total.toLocaleString()} accounts
            </p>
          </div>
          <form
            className="flex min-w-0 flex-1 flex-wrap gap-2 lg:max-w-2xl lg:justify-end"
            onSubmit={(event) => {
              event.preventDefault();
              apply();
            }}
          >
            <label className="relative min-w-[12rem] flex-1 lg:max-w-sm">
              <span className="sr-only">Search accounts</span>
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
              <input
                className={cn(inputCls, 'pl-8')}
                value={query}
                onChange={(event) => {
                  remember({ q: event.target.value });
                  setQuery(event.target.value);
                }}
                placeholder="Email, name, or profile id"
              />
            </label>
            <button tabIndex={0} type="submit" className={primaryBtnCls}>
              Search
            </button>
            <label className="sr-only" htmlFor="accounts-sort">
              Sort accounts
            </label>
            <select
              id="accounts-sort"
              className={cn(inputCls, 'w-auto')}
              value={sortValue}
              onChange={(event) => onSortChange(event.target.value)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              tabIndex={0}
              ref={filterButtonRef}
              type="button"
              className={cn(
                btnCls,
                activeFilterCount > 0 &&
                  'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
              )}
              aria-haspopup="dialog"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <SlidersHorizontalIcon className="h-3.5 w-3.5" /> Filters
              {activeFilterCount > 0 ? (
                <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-contrast">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          </form>
        </div>
        {appliedSummary ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-[4px] border border-border-brand bg-brand-200/25 px-2 py-0.5 font-mono text-[11px] font-medium text-accent">
              <FilterIcon className="h-3 w-3" /> {appliedSummary}
            </span>
            <button
              tabIndex={0}
              type="button"
              className="text-[11px] font-medium text-foreground-lighter transition-colors hover:text-accent"
              onClick={onClear}
            >
              Clear all
            </button>
          </div>
        ) : null}
      </div>

      <Popover
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        anchorRef={filterButtonRef}
        label="Account filters"
        className="w-[min(22rem,calc(100vw-1rem))] p-3"
      >
        <div className="mb-3 flex items-start gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent">
            <FilterIcon className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-bold text-ink">Refine accounts</p>
            <p className="text-[11px] text-ink3">
              Combine plan, status, staff access, and signup date.
            </p>
          </div>
        </div>
        <div className="space-y-3">
          <Field label="Plan">
            <select
              data-popover-autofocus
              className={inputCls}
              value={planFilter}
              onChange={(event) => {
                remember({ plan: event.target.value });
                setPlanFilter(event.target.value);
              }}
            >
              <option value="">Any plan</option>
              {planIds.map((planId) => (
                <option key={planId} value={planId}>
                  {planId}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Account status">
            <select
              className={inputCls}
              value={accountStatusFilter}
              onChange={(event) => {
                remember({ accountStatus: event.target.value });
                setAccountStatusFilter(event.target.value);
              }}
            >
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Joined from">
              <input
                type="date"
                className={inputCls}
                value={joinedAfter}
                max={joinedBefore || undefined}
                onChange={(event) => {
                  remember({ joinedAfter: event.target.value });
                  setJoinedAfter(event.target.value);
                }}
              />
            </Field>
            <Field label="Joined through">
              <input
                type="date"
                className={inputCls}
                value={joinedBefore}
                min={joinedAfter || undefined}
                onChange={(event) => {
                  remember({ joinedBefore: event.target.value });
                  setJoinedBefore(event.target.value);
                }}
              />
            </Field>
          </div>
          {datesInverted ? (
            <p className="text-[11px] text-bad" role="alert">
              The start date is after the end date.
            </p>
          ) : null}
          <label className="flex min-h-10 items-center gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] px-3 text-xs font-semibold text-ink2">
            <input
              type="checkbox"
              checked={adminsOnly}
              onChange={(event) => {
                remember({ adminsOnly: event.target.checked });
                setAdminsOnly(event.target.checked);
              }}
            />
            Admins & staff
          </label>
          <div className="flex justify-end gap-2 border-t border-edge pt-3">
            <button tabIndex={0} type="button" className={btnCls} onClick={onClear}>
              Clear
            </button>
            <button
              tabIndex={datesInverted ? -1 : 0}
              type="button"
              className={primaryBtnCls}
              disabled={datesInverted}
              onClick={apply}
            >
              Apply filters
            </button>
          </div>
        </div>
      </Popover>
    </>
  );
}
