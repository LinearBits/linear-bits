import { useId, type ReactNode, type Ref } from 'react';
import { focusRing } from '@linearbits/sdk/ui';
import { SearchField } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';
import type { ArcadeStrings } from '../locale/messages';
import { HUB_CATEGORY_FILTERS, type HubFilters } from '../hub/hubFilters';

/**
 * The game search and category chips shared by the catalog toolbar (`md`) and
 * the live room's sidebar (`sm`).
 */
type FilterSize = 'md' | 'sm';

export function categoryFilterLabel(
  picker: ArcadeStrings['picker'],
  category: HubFilters['category'],
): string {
  switch (category) {
    case 'all':
      return picker.filterAll;
    case 'couple':
      return picker.filterCouple;
    case 'party':
      return picker.filterParty;
    case 'board':
      return picker.filterBoard;
  }
}

const SEARCH_SIZE: Record<FilterSize, { field: 'md' | 'lg'; wrap: string | undefined }> = {
  md: { field: 'lg', wrap: 'min-w-[12rem] flex-1 sm:max-w-xs' },
  sm: { field: 'md', wrap: undefined },
};

export function GameSearchInput({
  value,
  onChange,
  label,
  clearLabel,
  size = 'md',
  inputRef,
  keyShortcut,
  slashFocus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  clearLabel: string;
  size?: FilterSize;
  inputRef?: Ref<HTMLInputElement> | undefined;
  keyShortcut?: string | undefined;
  /** Binds `/` to this field (the page's main search) and shows the key hint. */
  slashFocus?: boolean | undefined;
}) {
  const s = SEARCH_SIZE[size];
  const fieldId = useId();
  return (
    <SearchField
      id={fieldId}
      name="games-search"
      size={s.field}
      className={s.wrap}
      value={value}
      onChange={onChange}
      onClear={() => onChange('')}
      label={label}
      clearLabel={clearLabel}
      inputRef={inputRef}
      slashFocus={slashFocus}
      aria-keyshortcuts={keyShortcut}
    />
  );
}

export function FilterChip({
  active,
  onClick,
  size = 'md',
  children,
}: {
  active: boolean;
  onClick: () => void;
  size?: FilterSize;
  children: ReactNode;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        focusRing,
        'inline-flex touch-manipulation items-center gap-1 rounded-md border font-semibold transition pointer-coarse:min-h-11 motion-reduce:transition-none',
        size === 'md' ? 'min-h-9 px-3 text-xs' : 'min-h-7 px-2.5 text-[length:var(--fs-2xs)]',
        active
          ? 'border-[var(--eg-brand-line)] bg-[var(--eg-brand-soft)] text-[var(--eg-brand-ink)] shadow-sm'
          : 'border-edge bg-panel/60 text-ink3 hover:bg-panel hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

/** One chip per category; `children` adds further filter chips to the same row. */
export function CategoryFilterChips({
  picker,
  value,
  onChange,
  size = 'md',
  label,
  children,
}: {
  picker: ArcadeStrings['picker'];
  value: HubFilters['category'];
  onChange: (category: HubFilters['category']) => void;
  size?: FilterSize;
  label?: string | undefined;
  children?: ReactNode;
}) {
  const t = useArcadeStrings();
  return (
    <div
      role="group"
      aria-label={label ?? t.gallery.categories}
      className={cn('flex flex-wrap items-center', size === 'md' ? 'gap-1.5' : 'gap-1')}
    >
      {HUB_CATEGORY_FILTERS.map((category) => (
        <FilterChip
          key={category}
          size={size}
          active={value === category}
          onClick={() => onChange(category)}
        >
          {categoryFilterLabel(picker, category)}
        </FilterChip>
      ))}
      {children}
    </div>
  );
}
