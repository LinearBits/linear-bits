import type { RefObject } from 'react';
import { FEATURE_FLAG_GROUP_LABELS, type FeatureFlagGroup } from '@/lib/featureFlags';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Popover } from '@admin/shell/overlays';
import type { FlagFilter, FlagRowState, FlagSort } from './flagRows';

const STATE_CHIPS: { id: FlagRowState | 'overridden' | 'staged'; label: string }[] = [
  { id: 'on', label: 'On' },
  { id: 'off', label: 'Off' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'unavailable', label: 'Unavailable' },
  { id: 'store_unavailable', label: 'Storage outage' },
  { id: 'build_blocked', label: 'Not in build' },
  { id: 'overridden', label: 'Overridden' },
  { id: 'staged', label: 'Staged' },
];

const SORT_OPTIONS: { id: FlagSort; label: string }[] = [
  { id: 'group', label: 'Group order' },
  { id: 'name', label: 'Name' },
  { id: 'recent', label: 'Recently changed' },
  { id: 'overrides', label: 'Overrides first' },
];

export function activeFilterCount(filter: FlagFilter): number {
  return filter.states.size + (filter.group === 'all' ? 0 : 1);
}

export function FlagFiltersPopover({
  open,
  onClose,
  anchorRef,
  filter,
  sort,
  filtersActive,
  onToggleStateChip,
  onGroupChange,
  onSortChange,
  onClearFilters,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLButtonElement | null>;
  filter: FlagFilter;
  sort: FlagSort;
  filtersActive: boolean;
  onToggleStateChip: (id: FlagRowState | 'overridden' | 'staged') => void;
  onGroupChange: (group: FeatureFlagGroup | 'all') => void;
  onSortChange: (sort: FlagSort) => void;
  onClearFilters: () => void;
}) {
  return (
    <Popover
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      label="Feature flag filters"
      className="w-[min(24rem,calc(100vw-1rem))] p-3"
    >
      <form
        aria-label="Feature flag filters"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onClose();
        }}
      >
        <fieldset>
          <legend className={consoleChrome.metaLabel}>Effective state</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            {STATE_CHIPS.map((chip) => (
              <label
                key={chip.id}
                className="flex min-h-8 items-center gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2 py-1 text-xs text-ink2"
              >
                <input
                  type="checkbox"
                  checked={filter.states.has(chip.id)}
                  onChange={() => onToggleStateChip(chip.id)}
                />
                {chip.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className={consoleChrome.metaLabel}>Group</span>
            <select
              className={inputCls}
              aria-label="Filter by group"
              value={filter.group}
              onChange={(event) => onGroupChange(event.target.value as FeatureFlagGroup | 'all')}
            >
              <option value="all">All groups</option>
              {Object.entries(FEATURE_FLAG_GROUP_LABELS).map(([group, label]) => (
                <option key={group} value={group}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className={consoleChrome.metaLabel}>Sort</span>
            <select
              className={inputCls}
              aria-label="Sort flags"
              value={sort}
              onChange={(event) => onSortChange(event.target.value as FlagSort)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-edge pt-2.5">
          <button
            tabIndex={!filtersActive ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={!filtersActive}
            onClick={onClearFilters}
          >
            Clear filters
          </button>
          <button tabIndex={0} type="submit" className={primaryBtnCls}>
            Done
          </button>
        </div>
      </form>
    </Popover>
  );
}
