/**
 * Multi-select filter: check several options, isolate one with "Only", then save.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/FilterPopover.tsx` (Apache-2.0).
 */
import { useId, useState, type ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { cn } from './cn';
import { Btn } from './formControls';
import { PopoverMenuPanel, usePopoverMenu } from './popoverMenu';
import { focusRing } from './typography';

export interface FilterPopoverProps<T extends object, K extends keyof T = keyof T> {
  readonly name: string;
  readonly title?: string | undefined;
  readonly options: readonly T[];
  readonly activeOptions: readonly T[K][];
  readonly valueKey: K;
  readonly labelKey: keyof T;
  readonly onSaveFilters: (options: T[K][]) => void;
  readonly disabled?: boolean | undefined;
  readonly searchable?: boolean | undefined;
  readonly searchPlaceholder?: string | undefined;
  readonly renderLabel?: ((option: T) => ReactNode) | undefined;
  readonly className?: string | undefined;
}

export function FilterPopover<T extends object, K extends keyof T = keyof T>({
  name,
  title = `Filter by ${name.toLowerCase()}`,
  options,
  activeOptions,
  valueKey,
  labelKey,
  onSaveFilters,
  disabled = false,
  searchable = false,
  searchPlaceholder = 'Search options…',
  renderLabel,
  className,
}: FilterPopoverProps<T, K>) {
  const menu = usePopoverMenu({ width: searchable ? 272 : 224 });
  const [draft, setDraft] = useState<readonly T[K][]>(activeOptions);
  const [search, setSearch] = useState('');
  const inputPrefix = useId();
  const labelOf = (option: T) => String(option[labelKey]);
  const active = options.filter((option) => activeOptions.includes(option[valueKey])).map(labelOf);
  const needle = search.trim().toLowerCase();
  const shown = options.filter((option) => labelOf(option).toLowerCase().includes(needle));

  const toggleOpen = () => {
    setDraft(activeOptions);
    setSearch('');
    menu.toggle();
  };
  const save = (next: readonly T[K][]) => {
    onSaveFilters(
      options.map((option) => option[valueKey]).filter((value) => next.includes(value)),
    );
    menu.close();
  };

  return (
    <>
      <button
        ref={menu.anchorRef}
        type="button"
        tabIndex={0}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={menu.open}
        onClick={toggleOpen}
        className={cn(
          focusRing,
          'inline-flex h-8 min-w-0 max-w-full items-center gap-1.5 rounded-[var(--radius)] border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none pointer-coarse:h-11',
          active.length
            ? 'border-0 raised-control-surface aria-expanded:bg-surface-200'
            : 'border-dashed border-border-stronger text-ink2 hover:bg-surface-100 hover:text-ink',
          className,
        )}
      >
        <span className="truncate">
          {name}
          {active.length > 2
            ? `: ${active[0]} and ${active.length - 1} others`
            : active.length
              ? `: ${active.join(', ')}`
              : ''}
        </span>
        <ChevronDownIcon aria-hidden="true" className="size-3.5 shrink-0 text-ink3" />
      </button>
      <PopoverMenuPanel menu={menu} role="dialog" aria-modal="false" aria-label={title}>
        {searchable ? (
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-9 shrink-0 border-b border-border-default bg-transparent px-3 text-xs text-ink outline-none placeholder:text-ink3 pointer-coarse:h-11"
          />
        ) : null}
        <div className="max-h-56 min-h-0 overflow-y-auto p-1">
          {shown.length ? null : (
            <p role="status" className="m-0 px-3 py-2 text-xs text-ink3">
              No results found
            </p>
          )}
          {shown.map((option) => {
            const value = option[valueKey];
            const id = `${inputPrefix}-${String(value)}`;
            return (
              <div
                key={String(value)}
                className="group flex min-h-8 items-center gap-2 rounded-[var(--radius)] px-2 hover:bg-surface-200 focus-within:bg-surface-200 pointer-coarse:min-h-11"
              >
                <input
                  id={id}
                  type="checkbox"
                  checked={draft.includes(value)}
                  onChange={() =>
                    setDraft((previous) =>
                      previous.includes(value)
                        ? previous.filter((item) => item !== value)
                        : [...previous, value],
                    )
                  }
                  className={cn(focusRing, 'size-3.5 shrink-0 accent-[var(--accent)]')}
                />
                <label
                  htmlFor={id}
                  className="min-w-0 flex-1 cursor-pointer truncate py-1 text-xs text-ink"
                >
                  {renderLabel ? renderLabel(option) : labelOf(option)}
                </label>
                <button
                  type="button"
                  tabIndex={0}
                  onClick={() => setDraft([value])}
                  className={cn(
                    focusRing,
                    'shrink-0 rounded px-1 text-xs text-ink3 opacity-0 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100',
                  )}
                >
                  Only
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex shrink-0 justify-end gap-1.5 border-t border-border-default px-3 py-2">
          <Btn size="xs" variant="quiet" onClick={() => save([])}>
            Clear
          </Btn>
          <Btn size="xs" variant="primary" onClick={() => save(draft)}>
            Save
          </Btn>
        </div>
      </PopoverMenuPanel>
    </>
  );
}
