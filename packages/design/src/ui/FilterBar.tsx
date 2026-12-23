/**
 * Supabase Studio `FilterBar` — single compact bordered bar composing inline
 * `Property | operator | Value` chips, keyboard-navigable suggestions, and
 * IME-safe free-text search.
 */
import { FilterIcon, SearchIcon, XIcon } from 'lucide-react';
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from './cn';
import { isImeComposing } from './imeComposing';
import { focusRing, RADIUS_CTRL } from './typography';
import { usePopoverDismiss } from './usePopoverDismiss';

export interface FilterOption {
  readonly value: string;
  readonly label?: string | undefined;
}

export interface FilterProperty {
  readonly key: string;
  readonly label: string;
  readonly operators?: readonly string[] | undefined;
  readonly options?: readonly FilterOption[] | undefined;
  readonly placeholder?: string | undefined;
}

export interface FilterCondition {
  readonly id: string;
  readonly property: string;
  readonly operator: string;
  readonly value: string;
}

export interface FilterBarValue {
  readonly freeform: string;
  readonly conditions: readonly FilterCondition[];
}

export interface FilterBarProps {
  readonly properties: readonly FilterProperty[];
  readonly value: FilterBarValue;
  readonly onChange: (next: FilterBarValue) => void;
  readonly placeholder?: string | undefined;
  readonly label?: string | undefined;
  readonly actions?: ReactNode;
  readonly className?: string | undefined;
}

type DraftStep =
  | { readonly stage: 'idle' }
  | { readonly stage: 'operator'; readonly property: FilterProperty }
  | { readonly stage: 'value'; readonly property: FilterProperty; readonly operator: string };

const DEFAULT_OPERATORS = ['=', '!=', 'contains'] as const;

let conditionSeq = 0;

export function FilterBar({
  properties,
  value,
  onChange,
  placeholder = 'Filter or search…',
  label = 'Filter items',
  actions,
  className,
}: FilterBarProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DraftStep>({ stage: 'idle' });
  const [draftInput, setDraftInput] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  /** True once the user moved the highlight with the arrow keys since the last edit. */
  const [navigated, setNavigated] = useState(false);

  usePopoverDismiss(rootRef, open, () => setOpen(false));

  const propByKey = useMemo(
    () => new Map(properties.map((p) => [p.key, p] as const)),
    [properties],
  );

  const suggestions = useMemo(() => {
    const q = (draft.stage === 'idle' ? value.freeform : draftInput).trim().toLowerCase();
    if (draft.stage === 'idle') {
      return properties
        .filter((p) => !q || p.label.toLowerCase().includes(q) || p.key.toLowerCase().includes(q))
        .map((p) => ({
          id: `prop:${p.key}`,
          label: p.label,
          hint: p.key,
          kind: 'property' as const,
          property: p,
        }));
    }
    if (draft.stage === 'operator') {
      const ops = draft.property.operators ?? DEFAULT_OPERATORS;
      return ops
        .filter((op) => !q || op.toLowerCase().includes(q))
        .map((op) => ({
          id: `op:${op}`,
          label: op,
          hint: draft.property.label,
          kind: 'operator' as const,
          operator: op,
        }));
    }
    const opts = draft.property.options ?? [];
    return opts
      .filter(
        (opt) =>
          !q ||
          (opt.label ?? opt.value).toLowerCase().includes(q) ||
          opt.value.toLowerCase().includes(q),
      )
      .map((opt) => ({
        id: `val:${opt.value}`,
        label: opt.label ?? opt.value,
        hint: opt.label && opt.label !== opt.value ? opt.value : undefined,
        kind: 'value' as const,
        optionValue: opt.value,
      }));
  }, [draft, draftInput, properties, value.freeform]);

  const commitCondition = (property: FilterProperty, operator: string, condValue: string) => {
    const trimmed = condValue.trim();
    if (!trimmed) return;
    conditionSeq += 1;
    const nextCondition: FilterCondition = {
      id: `fc-${conditionSeq}`,
      property: property.key,
      operator,
      value: trimmed,
    };
    onChange({
      freeform: '',
      conditions: [...value.conditions, nextCondition],
    });
    setDraft({ stage: 'idle' });
    setDraftInput('');
    setActiveIndex(0);
    setOpen(false);
    inputRef.current?.focus();
  };

  const removeCondition = (id: string) => {
    onChange({
      ...value,
      conditions: value.conditions.filter((c) => c.id !== id),
    });
  };

  const selectSuggestion = (index: number) => {
    const item = suggestions[index];
    if (!item) return;
    if (item.kind === 'property') {
      const ops = item.property.operators ?? DEFAULT_OPERATORS;
      if (ops.length === 1 && ops[0]) {
        setDraft({ stage: 'value', property: item.property, operator: ops[0] });
      } else {
        setDraft({ stage: 'operator', property: item.property });
      }
      if (value.freeform) onChange({ ...value, freeform: '' });
      setDraftInput('');
      setActiveIndex(0);
      setOpen(true);
      inputRef.current?.focus();
      return;
    }
    if (item.kind === 'operator' && draft.stage === 'operator') {
      setDraft({ stage: 'value', property: draft.property, operator: item.operator });
      setDraftInput('');
      setActiveIndex(0);
      setOpen(true);
      inputRef.current?.focus();
      return;
    }
    if (item.kind === 'value' && draft.stage === 'value') {
      commitCondition(draft.property, draft.operator, item.optionValue);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isImeComposing(event)) return;
    if (event.key === 'Escape') {
      if (draft.stage !== 'idle' || open) {
        // Handled here: keep a surrounding dialog or sheet from closing on the same key.
        event.preventDefault();
        event.stopPropagation();
      }
      if (draft.stage !== 'idle') {
        setDraft({ stage: 'idle' });
        setDraftInput('');
      }
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown' && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setNavigated(true);
      setActiveIndex((i) => (open ? (i + 1) % suggestions.length : i));
      return;
    }
    if (event.key === 'ArrowUp' && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setNavigated(true);
      setActiveIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
      return;
    }
    if (event.key === 'Backspace') {
      const text = draft.stage === 'idle' ? value.freeform : draftInput;
      if (text === '') {
        if (draft.stage === 'value') {
          setDraft({ stage: 'operator', property: draft.property });
          return;
        }
        if (draft.stage === 'operator') {
          setDraft({ stage: 'idle' });
          return;
        }
        const last = value.conditions[value.conditions.length - 1];
        if (last) removeCondition(last.id);
      }
      return;
    }
    if (event.key === 'Enter') {
      if (draft.stage === 'value') {
        event.preventDefault();
        const picked = suggestions[activeIndex];
        if (picked && picked.kind === 'value' && draftInput.trim() === '') {
          commitCondition(draft.property, draft.operator, picked.optionValue);
        } else if (draftInput.trim()) {
          commitCondition(draft.property, draft.operator, draftInput);
        } else if (picked && picked.kind === 'value') {
          commitCondition(draft.property, draft.operator, picked.optionValue);
        }
        return;
      }
      if (draft.stage === 'operator' && suggestions[activeIndex]) {
        event.preventDefault();
        selectSuggestion(activeIndex);
        return;
      }
      if (
        open &&
        draft.stage === 'idle' &&
        (value.freeform === '' || navigated) &&
        suggestions[activeIndex]
      ) {
        // Free text stays a live search; Enter picks a property only when nothing is typed
        // or the user explicitly highlighted one with the arrow keys.
        event.preventDefault();
        setNavigated(false);
        selectSuggestion(activeIndex);
      }
    }
  };

  const hasFilters = value.conditions.length > 0 || value.freeform.trim().length > 0;
  const activeInputValue = draft.stage === 'idle' ? value.freeform : draftInput;
  const inputPlaceholder =
    draft.stage === 'operator'
      ? `Operator for ${draft.property.label}…`
      : draft.stage === 'value'
        ? (draft.property.placeholder ?? `Value for ${draft.property.label}…`)
        : placeholder;

  return (
    <div role="search" aria-label={label} className={cn('relative min-w-0 w-full', className)}>
      <div
        ref={rootRef}
        data-slot="filter-bar"
        className={cn(
          'relative flex min-h-8 w-full min-w-0 flex-wrap items-center gap-1 border border-edge bg-panel px-2 py-1 text-xs transition-colors hover:border-border-control focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25',
          RADIUS_CTRL,
        )}
      >
        <SearchIcon className="size-3.5 shrink-0 text-ink3" aria-hidden="true" strokeWidth={1.75} />

        {value.conditions.map((cond) => {
          const prop = propByKey.get(cond.property);
          const optLabel = prop?.options?.find((o) => o.value === cond.value)?.label ?? cond.value;
          return (
            <span
              key={cond.id}
              data-slot="filter-chip"
              className="inline-flex h-5 max-w-full items-center overflow-hidden rounded-[4px] border border-edge bg-surface-75 text-xs leading-none"
            >
              <span className="bg-panel2 px-1.5 py-0.5 font-medium text-ink2">
                {prop?.label ?? cond.property}
              </span>
              <span className="border-x border-edge px-1 py-0.5 font-mono text-[11px] text-ink3">
                {cond.operator}
              </span>
              <span className="truncate px-1.5 py-0.5 font-medium text-ink">{optLabel}</span>
              <button
                tabIndex={0}
                type="button"
                aria-label={`Remove ${prop?.label ?? cond.property} filter`}
                onClick={() => removeCondition(cond.id)}
                className={cn(
                  focusRing,
                  'grid size-5 shrink-0 place-items-center text-ink3 transition-colors hover:bg-panel2 hover:text-ink',
                )}
              >
                <XIcon className="size-3" aria-hidden="true" />
              </button>
            </span>
          );
        })}

        {draft.stage !== 'idle' ? (
          <span className="inline-flex h-5 items-center gap-1 rounded-[4px] border border-accent/45 bg-accent/10 px-1.5 font-mono text-xs text-accent">
            <span>{draft.property.label}</span>
            {draft.stage === 'value' ? <span className="text-ink3">{draft.operator}</span> : null}
          </span>
        ) : null}

        <input
          ref={inputRef}
          id={`${listId}-input`}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={open && suggestions.length > 0}
          aria-controls={open && suggestions.length > 0 ? listId : undefined}
          aria-activedescendant={
            open && suggestions[activeIndex] ? `${listId}-opt-${activeIndex}` : undefined
          }
          aria-autocomplete="list"
          value={activeInputValue}
          placeholder={inputPlaceholder}
          onFocus={() => {
            if (properties.length > 0) setOpen(true);
          }}
          onClick={() => {
            if (properties.length > 0 && !open) setOpen(true);
          }}
          onChange={(event) => {
            const nextVal = event.target.value;
            setActiveIndex(0);
            setNavigated(false);
            if (draft.stage === 'idle') {
              onChange({ ...value, freeform: nextVal });
            } else {
              setDraftInput(nextVal);
            }
            if (properties.length > 0) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="min-w-[6rem] flex-1 bg-transparent py-0.5 text-xs text-ink outline-none placeholder:text-ink3"
        />

        <div className="ms-auto flex shrink-0 items-center gap-1">
          {properties.length > 0 && draft.stage === 'idle' ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setOpen((prev) => !prev);
                inputRef.current?.focus();
              }}
              aria-label="Add filter"
              className={cn(
                focusRing,
                'inline-flex h-5 items-center gap-1 rounded-[4px] px-1.5 text-xs font-medium text-ink3 transition-colors hover:bg-panel2 hover:text-ink',
              )}
            >
              <FilterIcon className="size-3" aria-hidden="true" />
              <span className="hidden sm:inline">Filter</span>
            </button>
          ) : null}
          {hasFilters ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setDraft({ stage: 'idle' });
                setDraftInput('');
                onChange({ freeform: '', conditions: [] });
              }}
              aria-label="Clear all filters"
              className={cn(
                focusRing,
                'grid size-5 place-items-center rounded-[4px] text-ink3 transition-colors hover:bg-panel2 hover:text-ink',
              )}
            >
              <XIcon className="size-3" aria-hidden="true" />
            </button>
          ) : null}
          {actions}
        </div>

        {open && suggestions.length > 0 ? (
          <div
            id={listId}
            role="listbox"
            className="absolute start-0 top-full z-[var(--z-dropdown,60)] mt-1 max-h-56 w-64 max-w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-[var(--radius)] border border-edge bg-panel p-1 shadow-lg"
          >
            <div className="px-2 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ink3">
              {draft.stage === 'idle'
                ? 'Filter by property'
                : draft.stage === 'operator'
                  ? `Operator · ${draft.property.label}`
                  : `Value · ${draft.property.label}`}
            </div>
            {suggestions.map((item, idx) => (
              <button
                tabIndex={0}
                key={item.id}
                id={`${listId}-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectSuggestion(idx);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-[4px] px-2 py-1.5 text-start text-xs transition-colors',
                  idx === activeIndex ? 'bg-selection text-ink' : 'text-ink2 hover:bg-surface-200',
                )}
              >
                <span className="truncate font-medium">{item.label}</span>
                {item.hint ? (
                  <span className="shrink-0 font-mono text-[11px] text-ink3">{item.hint}</span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
