/**
 * Column and direction picker for a list or table.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/SortDropdown.tsx` (Apache-2.0).
 */
import { ArrowDownNarrowWideIcon, ArrowDownWideNarrowIcon, CheckIcon } from 'lucide-react';
import { cn } from './cn';
import { PopoverMenuPanel, popoverMenuItemClass, usePopoverMenu } from './popoverMenu';
import { focusRing } from './typography';

export interface SortDropdownOption {
  readonly label: string;
  readonly value: string;
}

export interface SortDropdownProps {
  readonly options: readonly SortDropdownOption[];
  /** Encoded as `<column>_asc` or `<column>_desc`. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly labelPrefix?: string | undefined;
  /** Accessible name when the visible text is not enough ("Sort library"). */
  readonly label?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

const DIRECTIONS = [
  { id: 'asc', label: 'Ascending' },
  { id: 'desc', label: 'Descending' },
] as const;

export function SortDropdown({
  options,
  value,
  onChange,
  labelPrefix = 'Sorted by',
  label,
  disabled = false,
  className,
}: SortDropdownProps) {
  const menu = usePopoverMenu({ width: 208 });
  const split = value.lastIndexOf('_');
  const column = split > 0 ? value.slice(0, split) : value;
  const direction = split > 0 && value.slice(split + 1) === 'desc' ? 'desc' : 'asc';
  const columnLabel = options.find((option) => option.value === column)?.label ?? column;
  const Icon = direction === 'desc' ? ArrowDownWideNarrowIcon : ArrowDownNarrowWideIcon;
  const text = [labelPrefix, columnLabel].filter(Boolean).join(' ');

  const choose = (nextColumn: string, nextDirection: string) => {
    onChange(`${nextColumn}_${nextDirection}`);
    menu.close();
  };
  const row = (key: string, rowLabel: string, active: boolean, pick: () => void) => (
    <button
      key={key}
      type="button"
      tabIndex={0}
      role="menuitemradio"
      aria-checked={active}
      onClick={pick}
      className={cn(popoverMenuItemClass(active), 'justify-between')}
    >
      {rowLabel}
      {active ? <CheckIcon aria-hidden="true" className="size-3.5 text-accent" /> : null}
    </button>
  );

  return (
    <>
      <button
        ref={menu.anchorRef}
        type="button"
        tabIndex={0}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-label={label ? `${label}: ${columnLabel}, ${direction}ending` : undefined}
        onClick={menu.toggle}
        className={cn(
          focusRing,
          'inline-flex h-8 min-w-0 items-center gap-1.5 rounded-[var(--radius)] border border-border-control bg-control px-2.5 text-xs font-medium text-ink transition-colors hover:border-border-control-hover disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none pointer-coarse:h-11',
          className,
        )}
      >
        <Icon aria-hidden="true" className="size-3.5 shrink-0 text-ink3" />
        <span className="truncate">{text}</span>
      </button>
      <PopoverMenuPanel menu={menu} role="menu" aria-label={label ?? 'Sort options'}>
        <div role="group" aria-label="Sort by" className="py-1">
          {options.map((option) =>
            row(option.value, option.label, option.value === column, () =>
              choose(option.value, direction),
            ),
          )}
        </div>
        <div role="group" aria-label="Direction" className="border-t border-border-default py-1">
          {DIRECTIONS.map((item) =>
            row(item.id, item.label, item.id === direction, () => choose(column, item.id)),
          )}
        </div>
      </PopoverMenuPanel>
    </>
  );
}
