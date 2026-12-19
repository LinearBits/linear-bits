import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CheckIcon, ChevronDownIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react';
import { chromeText } from './chromeTypography';
import { cn } from './cn';
import { Skeleton } from './Skeleton';
import { focusRing } from './typography';

export interface MultiSelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean | undefined;
}

export interface MultiSelectProps {
  readonly options: readonly MultiSelectOption[];
  readonly values: readonly string[];
  readonly onValuesChange: (values: string[]) => void;
  readonly placeholder?: string | undefined;
  readonly searchPlaceholder?: string | undefined;
  readonly emptyLabel?: string | undefined;
  readonly errorLabel?: string | undefined;
  readonly badgeLimit?: number | undefined;
  readonly creatable?: boolean | undefined;
  readonly loading?: boolean | undefined;
  readonly error?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly ariaLabel?: string | undefined;
  readonly className?: string | undefined;
}

/**
 * MultiSelect — searchable multi-value combobox with removable chips, badge
 * overflow counter (`+N`), optional creatable custom tags, Backspace chip
 * deletion, and accessible loading/error/empty announcements.
 *
 * Adapted from Supabase `packages/ui-patterns/src/multi-select/multi-select.tsx`
 * & `SelectionListState/SelectionListState.tsx` (Apache-2.0).
 */
export function MultiSelect({
  options,
  values,
  onValuesChange,
  placeholder = 'Select items…',
  searchPlaceholder = 'Search…',
  emptyLabel = 'No results found',
  errorLabel = 'Unable to load options',
  badgeLimit = 3,
  creatable = false,
  loading = false,
  error = false,
  disabled = false,
  ariaLabel,
  className,
}: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  /** Close the popup; `restoreFocus` returns focus to the trigger (Escape / keyboard close). */
  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return undefined;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const labelByValue = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of options) map.set(opt.value, opt.label);
    return map;
  }, [options]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
    );
  }, [options, query]);

  const trimmedQuery = query.trim();
  const canCreate =
    creatable &&
    trimmedQuery.length > 0 &&
    !options.some(
      (opt) =>
        opt.value.toLowerCase() === trimmedQuery.toLowerCase() ||
        opt.label.toLowerCase() === trimmedQuery.toLowerCase(),
    ) &&
    !values.some((v) => v.toLowerCase() === trimmedQuery.toLowerCase());

  const toggle = (val: string) => {
    if (values.includes(val)) onValuesChange(values.filter((v) => v !== val));
    else onValuesChange([...values, val]);
  };

  /** Keyboard-reachable rows: enabled options, then the optional "Create …" row. */
  const navigable: { readonly id: string; readonly commit: () => void }[] = [];
  filtered.forEach((opt, idx) => {
    if (!opt.disabled) {
      navigable.push({ id: `${listId}-opt-${idx}`, commit: () => toggle(opt.value) });
    }
  });
  if (canCreate) {
    navigable.push({
      id: `${listId}-create`,
      commit: () => {
        onValuesChange([...values, trimmedQuery]);
        setQuery('');
      },
    });
  }

  const showList = !loading && !error && navigable.length > 0;
  const safeActive = Math.min(activeIndex, Math.max(0, navigable.length - 1));
  const activeId = open && showList ? navigable[safeActive]?.id : undefined;

  useEffect(() => {
    if (!activeId || typeof document === 'undefined') return;
    document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  const shownBadges = values.slice(0, Math.max(0, badgeLimit));
  const extraCount = Math.max(0, values.length - shownBadges.length);

  return (
    <div
      ref={rootRef}
      className={cn('relative w-full', className)}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (open && next instanceof Node && !event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <div
        ref={triggerRef}
        role="combobox"
        tabIndex={disabled ? -1 : 0}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-haspopup="listbox"
        aria-label={ariaLabel ?? placeholder}
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === 'Enter' || event.key === ' ' || (event.key === 'ArrowDown' && !open)) {
            event.preventDefault();
            setOpen((prev) => (event.key === 'ArrowDown' ? true : !prev));
          } else if (event.key === 'Escape' && open) {
            event.preventDefault();
            event.stopPropagation();
            close(true);
          } else if (event.key === 'Backspace' && values.length > 0 && !open) {
            onValuesChange(values.slice(0, -1));
          }
        }}
        className={cn(
          focusRing,
          chromeText.xs,
          'flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius)] border border-border-control bg-field px-2.5 py-1.5 text-ink transition-colors hover:border-border-control-hover',
          disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {values.length === 0 ? (
            <span className="truncate text-ink3">{placeholder}</span>
          ) : (
            <>
              {shownBadges.map((val) => (
                <span
                  key={val}
                  className="inline-flex items-center gap-1 rounded-sm border border-border-default bg-surface-100 px-1.5 py-0.5 text-ink"
                >
                  <span className="max-w-32 truncate">{labelByValue.get(val) ?? val}</span>
                  {!disabled && (
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label={`Remove ${labelByValue.get(val) ?? val}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        toggle(val);
                      }}
                      className={cn(
                        focusRing,
                        'inline-flex rounded-xs text-ink3 hover:bg-surface-200 hover:text-ink',
                      )}
                    >
                      <XIcon aria-hidden="true" className="size-3" />
                    </button>
                  )}
                </span>
              ))}
              {extraCount > 0 && (
                <span className="rounded-sm border border-border-default bg-surface-100 px-1.5 py-0.5 text-ink2 tabular-nums">
                  +{extraCount}
                </span>
              )}
            </>
          )}
        </div>
        <ChevronDownIcon
          aria-hidden="true"
          className={cn('size-3.5 shrink-0 text-ink3 transition-transform', open && 'rotate-180')}
        />
      </div>

      {open && (
        <div className="absolute start-0 end-0 z-[var(--z-dropdown,60)] mt-1.5 overflow-hidden rounded-[var(--radius)] border border-border-overlay bg-overlay shadow-theme-lg motion-safe:animate-auth-popover-in">
          <div className="relative border-b border-border-default bg-surface-100 px-2.5 py-1.5">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-ink3"
            />
            <input
              ref={inputRef}
              id={`${listId}-search`}
              tabIndex={0}
              type="text"
              role="searchbox"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              aria-controls={listId}
              aria-activedescendant={activeId}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  close(true);
                } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  if (navigable.length === 0) return;
                  const step = e.key === 'ArrowDown' ? 1 : -1;
                  setActiveIndex((safeActive + step + navigable.length) % navigable.length);
                } else if (e.key === 'Home' || e.key === 'End') {
                  if (navigable.length === 0) return;
                  e.preventDefault();
                  setActiveIndex(e.key === 'Home' ? 0 : navigable.length - 1);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (showList) navigable[safeActive]?.commit();
                } else if (e.key === 'Backspace' && query === '' && values.length > 0) {
                  onValuesChange(values.slice(0, -1));
                }
              }}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className={cn(
                chromeText.xs,
                'w-full bg-transparent ps-6 pe-2 text-ink placeholder:text-ink3 focus:outline-none',
              )}
            />
          </div>

          <div
            id={listId}
            role="listbox"
            aria-multiselectable="true"
            className="max-h-60 overflow-y-auto p-1"
          >
            {loading ? (
              <div aria-busy="true" role="status" className="flex flex-col gap-1.5 p-2">
                <span className="sr-only">Loading options</span>
                <Skeleton className="h-5 w-full" />
                <Skeleton className="h-5 w-4/5" />
                <Skeleton className="h-5 w-full" />
              </div>
            ) : error ? (
              <p role="alert" className={cn(chromeText.xs, 'px-2 py-3 text-bad')}>
                {errorLabel}
              </p>
            ) : filtered.length === 0 && !canCreate ? (
              <p role="status" className={cn(chromeText.xs, 'px-2 py-3 text-ink3')}>
                {emptyLabel}
              </p>
            ) : (
              <>
                {filtered.map((opt, idx) => {
                  const selected = values.includes(opt.value);
                  const optionId = `${listId}-opt-${idx}`;
                  const isActive = optionId === activeId;
                  return (
                    <button
                      key={opt.value}
                      id={optionId}
                      tabIndex={-1}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      disabled={opt.disabled}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => {
                        const navIdx = navigable.findIndex((row) => row.id === optionId);
                        if (navIdx >= 0) setActiveIndex(navIdx);
                      }}
                      onClick={() => toggle(opt.value)}
                      className={cn(
                        focusRing,
                        chromeText.xs,
                        'flex w-full items-center gap-2 rounded-[calc(var(--radius)-2px)] px-2 py-1.5 text-start text-ink transition-colors hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-50',
                        isActive && 'bg-surface-200',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex size-3.5 shrink-0 items-center justify-center rounded-xs border',
                          selected
                            ? 'border-ink bg-ink text-[var(--bg)]'
                            : 'border-border-control bg-transparent',
                        )}
                      >
                        {selected && <CheckIcon className="size-2.5" strokeWidth={3} />}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
                {canCreate && (
                  <button
                    id={`${listId}-create`}
                    tabIndex={-1}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onValuesChange([...values, trimmedQuery]);
                      setQuery('');
                    }}
                    className={cn(
                      focusRing,
                      chromeText.xs,
                      'flex w-full items-center gap-2 rounded-[calc(var(--radius)-2px)] px-2 py-1.5 text-start text-accent transition-colors hover:bg-surface-100',
                      activeId === `${listId}-create` && 'bg-surface-200',
                    )}
                  >
                    <PlusIcon aria-hidden="true" className="size-3.5 shrink-0" />
                    <span className="truncate">Create “{trimmedQuery}”</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
