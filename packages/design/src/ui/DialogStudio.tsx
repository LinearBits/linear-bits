/**
 * Composable, easy-to-fill dialog & sheet studio primitives:
 * - `DialogTemplateToggle` & `DialogTemplateRail` (collapsible searchable template side-rail)
 * - `SyntaxClauseChip` (inline syntax/context chip beside field labels, e.g. `on`, `as`, `for`, `to`)
 * - `PillChoiceGroup` & `MultiPillChoiceGroup` (one-click radio/toggle pills with roving arrow keys)
 * - `QuickFillChips` (one-click suggestion pills beneath inputs)
 * - `LivePreviewBlock` (locked live-generated preview with optional numbered lines & inline editor slot)
 * - `FormProgressPill` (required-field completion indicator with click-to-jump)
 * - `DialogShortcutHint` & `useDialogSubmitShortcut` (`⌘↵` / `⌘S` velocity without hijacking IME)
 * - `DialogDiscardBar` (inline unsaved-changes confirmation inside footer — no jarring double modal)
 */
import {
  CheckIcon,
  LockIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { CopyButton } from './CopyButton';
import { Btn } from './formControls';
import { isImeComposing } from './imeComposing';
import { ShortcutBadge } from './ShortcutTooltip';
import { TONE_CHIP, type UiTone } from './tone';
import { focusRing, RADIUS_CTRL } from './typography';

/* ── Inline syntax / context chip (e.g. `Table [on] clause`) ── */

export interface SyntaxClauseChipProps {
  readonly children: ReactNode;
  readonly tone?: UiTone | undefined;
  readonly className?: string | undefined;
}

/** Compact inline badge explaining a field's role, SQL/syntax clause, unit, or autofill state. */
export function SyntaxClauseChip({
  children,
  tone = 'muted',
  className,
}: SyntaxClauseChipProps) {
  return (
    <span
      data-slot="syntax-clause-chip"
      className={cn(
        'inline-flex items-center rounded-[4px] border px-1.5 py-px font-mono text-[11px] font-medium leading-tight tracking-tight',
        tone === 'muted'
          ? 'border-edge bg-panel2 text-ink2'
          : TONE_CHIP[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ── Collapsible template rail header toggle (`[>|]`) ── */

export interface DialogTemplateToggleProps {
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly label?: string | undefined;
  readonly controlsId?: string | undefined;
  readonly count?: number | undefined;
  readonly className?: string | undefined;
}

/** Header button that toggles a dialog or sheet's side-by-side template rail. */
export function DialogTemplateToggle({
  open,
  onToggle,
  label = 'Templates',
  controlsId,
  count,
  className,
}: DialogTemplateToggleProps) {
  const ariaLabel = open ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`;
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onToggle}
      aria-pressed={open}
      aria-label={ariaLabel}
      aria-controls={controlsId}
      title={ariaLabel}
      data-slot="dialog-template-toggle"
      className={cn(
        focusRing,
        RADIUS_CTRL,
        'inline-flex h-7 shrink-0 items-center gap-1.5 border px-2 text-[12px] font-medium transition-colors active:scale-[0.97] pointer-coarse:h-11 pointer-coarse:px-3',
        open
          ? 'border-accent/50 bg-accent/12 text-ink'
          : 'border-edge bg-panel2/60 text-ink2 hover:border-border-control-hover hover:bg-panel2 hover:text-ink',
        className,
      )}
    >
      {open ? (
        <PanelRightCloseIcon className="size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <PanelRightOpenIcon className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{label}</span>
      {typeof count === 'number' && count > 0 ? (
        <span className="rounded-sm bg-panel px-1 font-mono text-[11px] tabular-nums text-ink3">
          {count}
        </span>
      ) : null}
    </button>
  );
}

/* ── Searchable side-by-side Template Rail ── */

export interface DialogTemplateItem {
  readonly id: string;
  readonly title: string;
  readonly description?: string | undefined;
  /** Short verb or category pill rendered beside the title, e.g. `SELECT`, `Retail`, `Starter`. */
  readonly badge?: string | undefined;
  readonly badgeTone?: UiTone | undefined;
  /** Grouping filter pill (defaults to `badge` when omitted). */
  readonly category?: string | undefined;
  readonly meta?: string | undefined;
  readonly keywords?: readonly string[] | undefined;
}

export interface DialogTemplateRailProps {
  readonly id?: string | undefined;
  readonly title?: string | undefined;
  readonly items: readonly DialogTemplateItem[];
  readonly activeId?: string | null | undefined;
  readonly onSelect: (item: DialogTemplateItem) => void;
  readonly searchPlaceholder?: string | undefined;
  readonly emptyLabel?: string | undefined;
  readonly showCategories?: boolean | undefined;
  readonly footer?: ReactNode;
  readonly className?: string | undefined;
}

const BADGE_TONE_CLS: Record<UiTone, string> = {
  default: 'border-edge bg-panel2 text-ink2',
  accent: 'border-accent/40 bg-accent/12 text-accent',
  good: 'border-good/40 bg-good/12 text-good',
  warn: 'border-warn/40 bg-warn/12 text-warn',
  bad: 'border-bad/40 bg-bad/12 text-bad',
  muted: 'border-edge bg-panel2/80 text-ink3',
};

/**
 * Searchable side-by-side template gallery for dialogs and sheets.
 * One click applies a starter preset without leaving the form.
 */
export function DialogTemplateRail({
  id,
  title = 'Templates',
  items,
  activeId,
  onSelect,
  searchPlaceholder = 'Search templates…',
  emptyLabel = 'No matching templates.',
  showCategories = true,
  footer,
  className,
}: DialogTemplateRailProps) {
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');

  const categories = useMemo(() => {
    if (!showCategories) return [];
    const seen = new Set<string>();
    for (const item of items) {
      const cat = item.category ?? item.badge;
      if (cat) seen.add(cat);
    }
    return seen.size > 1 ? Array.from(seen) : [];
  }, [items, showCategories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const itemCat = item.category ?? item.badge;
      if (category !== 'all' && itemCat !== category) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.description ?? '',
        item.badge ?? '',
        item.category ?? '',
        item.meta ?? '',
        ...(item.keywords ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, query, category]);

  return (
    <aside
      id={id}
      aria-label={title}
      data-slot="dialog-template-rail"
      className={cn(
        'flex min-h-0 flex-col bg-surface-75 text-ink',
        className,
      )}
    >
      <div className="flex shrink-0 flex-col gap-2 border-b border-edge px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="m-0 inline-flex items-center gap-1.5 text-[13px] font-semibold leading-snug text-ink">
            <SparklesIcon className="size-3.5 text-accent" aria-hidden="true" />
            <span>{title}</span>
          </h3>
          <span className="font-mono text-[11px] tabular-nums text-ink3">
            {filtered.length === items.length
              ? items.length
              : `${filtered.length} / ${items.length}`}
          </span>
        </div>
        {items.length > 3 ? (
          <div className="relative">
            <label htmlFor={searchId} className="sr-only">
              {searchPlaceholder}
            </label>
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink3"
            />
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              className={cn(
                focusRing,
                RADIUS_CTRL,
                'w-full border border-edge bg-field py-1.5 ps-8 pe-7 text-[12px] text-ink placeholder:text-ink3 hover:border-border-control-hover focus:border-accent',
              )}
            />
            {query ? (
              <button
                tabIndex={0}
                type="button"
                aria-label="Clear template search"
                onClick={() => setQuery('')}
                className={cn(
                  focusRing,
                  'absolute end-1.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded text-ink3 hover:bg-panel2 hover:text-ink',
                )}
              >
                <XIcon className="size-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}
        {categories.length > 0 ? (
          <div
            role="group"
            aria-label="Filter templates"
            className="flex flex-wrap gap-1"
          >
            <button
              tabIndex={0}
              type="button"
              aria-pressed={category === 'all'}
              onClick={() => setCategory('all')}
              className={cn(
                focusRing,
                'rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors active:scale-[0.97]',
                category === 'all'
                  ? 'border-accent/50 bg-accent/12 text-ink'
                  : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
              )}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                tabIndex={0}
                type="button"
                aria-pressed={category === cat}
                onClick={() => setCategory(cat)}
                className={cn(
                  focusRing,
                  'rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors active:scale-[0.97]',
                  category === cat
                    ? 'border-accent/50 bg-accent/12 text-ink'
                    : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
            <p className="m-0 text-[12px] text-ink3">{emptyLabel}</p>
            {query || category !== 'all' ? (
              <Btn
                size="xs"
                variant="quiet"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
              >
                Clear filters
              </Btn>
            ) : null}
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {filtered.map((item) => {
              const active = activeId === item.id;
              const badgeTone = item.badgeTone ?? 'muted';
              return (
                <li key={item.id}>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelect(item)}
                    data-template-id={item.id}
                    className={cn(
                      focusRing,
                      RADIUS_CTRL,
                      'group flex w-full min-w-0 flex-col gap-1.5 border p-2.5 text-start transition-[border-color,background-color,transform] duration-150 active:scale-[0.99] pointer-coarse:min-h-11',
                      active
                        ? 'border-accent/60 bg-accent/10 text-ink shadow-xs'
                        : 'border-edge bg-panel hover:border-border-control-hover hover:bg-panel2/70',
                    )}
                  >
                    <div className="flex w-full items-start gap-2">
                      {item.badge ? (
                        <span
                          className={cn(
                            'mt-px shrink-0 rounded-[4px] border px-1.5 py-px font-mono text-[10px] font-semibold uppercase tracking-wide',
                            BADGE_TONE_CLS[badgeTone],
                          )}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1 text-[12.5px] font-semibold leading-snug text-ink">
                        {item.title}
                      </span>
                      {active ? (
                        <CheckIcon
                          className="mt-0.5 size-3.5 shrink-0 text-accent"
                          aria-hidden="true"
                        />
                      ) : item.meta ? (
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink3">
                          {item.meta}
                        </span>
                      ) : null}
                    </div>
                    {item.description ? (
                      <p className="m-0 text-[12px] leading-snug text-ink3">
                        {item.description}
                      </p>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {footer ? (
        <div className="shrink-0 border-t border-edge px-3 py-2">{footer}</div>
      ) : null}
    </aside>
  );
}

/* ── PillChoiceGroup (single-select radio pills with arrow-key roving) ── */

export interface PillChoiceOption<V extends string = string> {
  readonly value: V;
  readonly label: ReactNode;
  readonly description?: string | undefined;
  readonly icon?: ReactNode;
  readonly badge?: string | undefined;
  readonly tone?: UiTone | undefined;
  readonly disabled?: boolean | undefined;
}

export interface PillChoiceGroupProps<V extends string = string> {
  readonly name?: string | undefined;
  readonly value: V;
  readonly options: readonly PillChoiceOption<V>[];
  readonly onChange: (value: V) => void;
  readonly 'aria-label'?: string | undefined;
  readonly 'aria-labelledby'?: string | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly 'aria-invalid'?: boolean | 'true' | 'false' | undefined;
  readonly 'aria-required'?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly showIndicator?: boolean | undefined;
  readonly allowEmpty?: boolean | undefined;
  readonly size?: 'sm' | 'md' | undefined;
  readonly className?: string | undefined;
}

/**
 * Single-click horizontal radio pills (e.g. `SELECT | INSERT | UPDATE | DELETE | ALL`)
 * replacing hidden dropdowns for low-cardinality choices. Supports full arrow-key roving.
 */
export function PillChoiceGroup<V extends string = string>({
  name,
  value,
  options,
  onChange,
  disabled = false,
  showIndicator = true,
  allowEmpty = false,
  size = 'sm',
  className,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
}: PillChoiceGroupProps<V>) {
  const autoName = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const resolvedName = name ?? autoName;

  const enabledOptions = useMemo(
    () => options.filter((opt) => !disabled && !opt.disabled),
    [options, disabled],
  );
  const focusValue =
    enabledOptions.find((opt) => opt.value === value)?.value ?? enabledOptions[0]?.value;

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (enabledOptions.length === 0) return;
    const isNext = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const isPrev = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!isNext && !isPrev && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const currentIdx = enabledOptions.findIndex((opt) => opt.value === value);
    let nextOpt = enabledOptions[0]!;
    if (event.key === 'Home') nextOpt = enabledOptions[0]!;
    else if (event.key === 'End') nextOpt = enabledOptions[enabledOptions.length - 1]!;
    else {
      const base = currentIdx < 0 ? 0 : currentIdx;
      const step = isNext ? 1 : -1;
      nextOpt =
        enabledOptions[(base + step + enabledOptions.length) % enabledOptions.length]!;
    }
    onChange(nextOpt.value);
    const radios = groupRef.current?.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    const match = radios
      ? Array.from(radios).find((input) => input.value === nextOpt.value)
      : undefined;
    match?.focus();
  };

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid}
      aria-required={ariaRequired}
      data-slot="pill-choice-group"
      onKeyDown={handleKeyDown}
      className={cn('flex flex-wrap gap-1.5', className)}
    >
      {options.map((opt) => {
        const checked = value === opt.value;
        const isDisabled = disabled || Boolean(opt.disabled);
        const isTabStop = !isDisabled && opt.value === focusValue;
        return (
          <label
            key={opt.value}
            title={opt.description}
            data-state={checked ? 'checked' : 'unchecked'}
            className={cn(
              RADIUS_CTRL,
              'relative inline-flex cursor-pointer items-center gap-1.5 border font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] pointer-coarse:min-h-11 pointer-coarse:px-3',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/60 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-bg',
              size === 'md' ? 'px-3 py-1.5 text-[13px]' : 'px-2.5 py-1 text-[12px]',
              checked
                ? 'border-accent/60 bg-accent/12 text-ink shadow-xs'
                : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:bg-panel2/70 hover:text-ink',
              isDisabled && 'cursor-not-allowed opacity-50',
            )}
          >
            <input
              type="radio"
              name={resolvedName}
              value={opt.value}
              checked={checked}
              disabled={isDisabled}
              tabIndex={isTabStop ? 0 : -1}
              onChange={() => onChange(opt.value)}
              onClick={() => {
                if (allowEmpty && checked && !isDisabled) {
                  onChange('' as V);
                }
              }}
              className="sr-only"
            />
            {showIndicator ? (
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-3 shrink-0 place-items-center rounded-full border transition-colors',
                  checked ? 'border-accent bg-accent/15' : 'border-border-control bg-field',
                )}
              >
                {checked ? <span className="size-1.5 rounded-full bg-accent" /> : null}
              </span>
            ) : null}
            {opt.icon ? (
              <span className="inline-flex shrink-0 items-center" aria-hidden="true">
                {opt.icon}
              </span>
            ) : null}
            <span className="leading-snug">{opt.label}</span>
            {opt.badge ? (
              <span
                className={cn(
                  'rounded-[3px] px-1 font-mono text-[10px] font-medium',
                  checked ? 'bg-accent/18 text-accent' : 'bg-panel2 text-ink3',
                )}
              >
                {opt.badge}
              </span>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}

/* ── MultiPillChoiceGroup (multi-select toggle pills replacing checkbox stacks) ── */

export interface MultiPillChoiceGroupProps<V extends string = string> {
  readonly values: readonly V[];
  readonly options: readonly PillChoiceOption<V>[];
  readonly onChange: (values: V[]) => void;
  readonly 'aria-label'?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

/** One-click multi-select toggle pills replacing plain vertical checkbox lists. */
export function MultiPillChoiceGroup<V extends string = string>({
  values,
  options,
  onChange,
  disabled = false,
  className,
  'aria-label': ariaLabel,
}: MultiPillChoiceGroupProps<V>) {
  const toggle = (val: V) => {
    if (values.includes(val)) onChange(values.filter((v) => v !== val));
    else onChange([...values, val]);
  };
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      data-slot="multi-pill-choice-group"
      className={cn('flex flex-wrap gap-1.5', className)}
    >
      {options.map((opt) => {
        const selected = values.includes(opt.value);
        const isDisabled = disabled || Boolean(opt.disabled);
        return (
          <button
            key={opt.value}
            tabIndex={0}
            type="button"
            disabled={isDisabled}
            aria-pressed={selected}
            title={opt.description}
            onClick={() => toggle(opt.value)}
            className={cn(
              focusRing,
              RADIUS_CTRL,
              'inline-flex items-center gap-1.5 border px-2.5 py-1 text-[12px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] pointer-coarse:min-h-11 pointer-coarse:px-3',
              selected
                ? 'border-accent/60 bg-accent/12 text-ink shadow-xs'
                : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:bg-panel2/70 hover:text-ink',
              isDisabled && 'cursor-not-allowed opacity-50',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-3.5 shrink-0 place-items-center rounded-[3px] border transition-colors',
                selected
                  ? 'border-accent bg-accent text-accent-contrast'
                  : 'border-border-control bg-field',
              )}
            >
              {selected ? <CheckIcon className="size-2.5 stroke-[3]" /> : null}
            </span>
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── QuickFillChips (instant suggestion chips under inputs) ── */

export interface QuickFillOption {
  readonly label: string;
  readonly value: string;
  readonly title?: string | undefined;
}

export interface QuickFillChipsProps {
  readonly options: readonly QuickFillOption[];
  readonly activeValue?: string | undefined;
  readonly onPick: (value: string) => void;
  readonly label?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

/** One-click value chips placed below an input (e.g. `7d`, `14d`, `30d`, `Month end`). */
export function QuickFillChips({
  options,
  activeValue,
  onPick,
  label = 'Quick fill',
  disabled = false,
  className,
}: QuickFillChipsProps) {
  if (options.length === 0) return null;
  return (
    <div
      role="group"
      aria-label={label}
      data-slot="quick-fill-chips"
      className={cn('flex flex-wrap items-center gap-1', className)}
    >
      {options.map((opt) => {
        const active = activeValue !== undefined && activeValue === opt.value;
        return (
          <button
            key={`${opt.label}:${opt.value}`}
            tabIndex={0}
            type="button"
            disabled={disabled}
            aria-pressed={activeValue !== undefined ? active : undefined}
            title={opt.title}
            onClick={() => onPick(opt.value)}
            className={cn(
              focusRing,
              'rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-9 pointer-coarse:px-3',
              active
                ? 'border-accent/55 bg-accent/14 text-ink'
                : 'border-edge bg-panel2/60 text-ink2 hover:border-border-control-hover hover:bg-panel2 hover:text-ink',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ── LivePreviewBlock (read-only generated preview + optional inline editor slot) ── */

export interface LivePreviewBlockProps {
  readonly label?: ReactNode;
  readonly lockedHint?: ReactNode;
  readonly lines?: readonly string[] | undefined;
  readonly copyText?: string | undefined;
  readonly inlineEditor?: ReactNode;
  readonly trailingLine?: string | undefined;
  readonly headerActions?: ReactNode;
  readonly children?: ReactNode;
  readonly className?: string | undefined;
}

/**
 * Structured live preview card (inspired by Supabase's RLS SQL editor preview):
 * locked header bar explaining which options control the generated output, optional
 * numbered code/clause lines, copy button, and an embedded interactive slot.
 */
export function LivePreviewBlock({
  label = 'Live preview',
  lockedHint,
  lines,
  copyText,
  inlineEditor,
  trailingLine,
  headerActions,
  children,
  className,
}: LivePreviewBlockProps) {
  const showCode = Boolean(lines?.length || inlineEditor || trailingLine);
  const resolvedCopy =
    copyText ?? (lines ? [...lines, ...(trailingLine ? [trailingLine] : [])].join('\n') : undefined);

  return (
    <section
      data-slot="live-preview-block"
      aria-label={typeof label === 'string' ? label : 'Live preview'}
      className={cn(
        RADIUS_CTRL,
        'overflow-hidden border border-edge bg-surface-75 text-ink',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge bg-panel2/60 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          {lockedHint ? (
            <LockIcon className="size-3 shrink-0 text-ink3" aria-hidden="true" />
          ) : null}
          <span className="truncate font-mono text-[11px] font-semibold uppercase tracking-wide text-ink2">
            {lockedHint ?? label}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {headerActions}
          {resolvedCopy ? (
            <CopyButton
              text={resolvedCopy}
              size="xs"
              variant="quiet"
              copyLabel="Copy preview"
            />
          ) : null}
        </div>
      </div>

      {showCode ? (
        <div className="overflow-x-auto bg-[var(--code-bg,var(--panel))] font-mono text-[12px] leading-relaxed">
          {lines?.map((line, idx) => (
            <div
              key={`${idx}:${line}`}
              className="flex min-w-0 items-baseline px-2 py-px text-ink2"
            >
              <span
                aria-hidden="true"
                className="me-3 w-5 shrink-0 select-none text-end text-[11px] tabular-nums text-ink3"
              >
                {idx + 1}
              </span>
              <span className="whitespace-pre text-[var(--code-foreground,var(--ink))]">
                {line}
              </span>
            </div>
          ))}
          {inlineEditor ? (
            <div className="flex min-w-0 items-start border-y border-accent/25 bg-accent/6 px-2 py-1.5">
              <span
                aria-hidden="true"
                className="me-3 w-5 shrink-0 select-none pt-1 text-end text-[11px] tabular-nums text-accent"
              >
                {(lines?.length ?? 0) + 1}
              </span>
              <div className="min-w-0 flex-1">{inlineEditor}</div>
            </div>
          ) : null}
          {trailingLine ? (
            <div className="flex min-w-0 items-baseline px-2 py-px text-ink2">
              <span
                aria-hidden="true"
                className="me-3 w-5 shrink-0 select-none text-end text-[11px] tabular-nums text-ink3"
              >
                {(lines?.length ?? 0) + (inlineEditor ? 2 : 1)}
              </span>
              <span className="whitespace-pre text-[var(--code-foreground,var(--ink))]">
                {trailingLine}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {children ? <div className="p-3">{children}</div> : null}
    </section>
  );
}

/* ── FormProgressPill (live required-field completion & click-to-jump) ── */

export interface FormProgressPillProps {
  readonly completed: number;
  readonly total: number;
  readonly nextLabel?: string | undefined;
  readonly onJumpNext?: (() => void) | undefined;
  readonly className?: string | undefined;
}

/** Compact required-fields progress indicator that jumps straight to the next missing field. */
export function FormProgressPill({
  completed,
  total,
  nextLabel,
  onJumpNext,
  className,
}: FormProgressPillProps) {
  if (total <= 0) return null;
  const clamped = Math.max(0, Math.min(completed, total));
  const done = clamped >= total;
  const pct = Math.round((clamped / total) * 100);
  const remaining = total - clamped;
  const text = done
    ? 'All required ready'
    : `${remaining} required left${nextLabel ? ` · ${nextLabel}` : ''}`;

  const content = (
    <>
      <span
        aria-hidden="true"
        className="relative h-1.5 w-10 shrink-0 overflow-hidden rounded-full bg-panel2"
      >
        <span
          className={cn(
            'block h-full rounded-full transition-[width,background-color] duration-200',
            done ? 'bg-good' : 'bg-accent',
          )}
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="truncate tabular-nums">{text}</span>
    </>
  );

  if (!done && onJumpNext) {
    return (
      <button
        tabIndex={0}
        type="button"
        onClick={onJumpNext}
        data-slot="form-progress-pill"
        className={cn(
          focusRing,
          'inline-flex max-w-full items-center gap-2 rounded-full border border-edge bg-panel px-2.5 py-0.5 text-[11px] font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink pointer-coarse:min-h-9',
          className,
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      role="status"
      data-slot="form-progress-pill"
      className={cn(
        'inline-flex max-w-full items-center gap-2 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
        done
          ? 'border-good/35 bg-good/10 text-good'
          : 'border-edge bg-panel text-ink2',
        className,
      )}
    >
      {content}
    </span>
  );
}

/* ── DialogShortcutHint & submit shortcut hook ── */

export interface DialogShortcutHintProps {
  readonly label?: string | undefined;
  readonly keys?: readonly string[] | undefined;
  readonly className?: string | undefined;
}

/** Subtle footer keyboard hint (e.g. `⌘↵ to save`). Hidden on tiny screens. */
export function DialogShortcutHint({
  label = 'to save',
  keys = ['mod', 'enter'],
  className,
}: DialogShortcutHintProps) {
  return (
    <span
      data-slot="dialog-shortcut-hint"
      className={cn(
        'hidden items-center gap-1.5 text-[11px] text-ink3 sm:inline-flex',
        className,
      )}
    >
      <ShortcutBadge keys={keys} />
      <span>{label}</span>
    </span>
  );
}

/**
 * Returns a `onKeyDown` handler that invokes `onSubmit` on `⌘/Ctrl+Enter`
 * (and optionally `⌘/Ctrl+S`), skipping IME composition and disabled states.
 */
export function useDialogSubmitShortcut(
  onSubmit: (() => void) | undefined,
  options: { readonly allowSaveChord?: boolean | undefined; readonly disabled?: boolean | undefined } = {},
) {
  const { allowSaveChord = true, disabled = false } = options;
  const submitRef = useRef(onSubmit);
  useEffect(() => {
    submitRef.current = onSubmit;
  }, [onSubmit]);

  return useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      const fn = submitRef.current;
      if (!fn || disabled || isImeComposing(event)) return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key === 'enter' || (allowSaveChord && key === 's')) {
        event.preventDefault();
        event.stopPropagation();
        fn();
      }
    },
    [allowSaveChord, disabled],
  );
}

/* ── Inline dirty-discard confirmation bar (no double modal!) ── */

export interface DialogDiscardBarProps {
  readonly message?: ReactNode;
  readonly keepLabel?: string | undefined;
  readonly discardLabel?: string | undefined;
  readonly onKeepEditing: () => void;
  readonly onDiscard: () => void;
  readonly className?: string | undefined;
}

/** Footer bar shown inline when closing a dirty dialog/sheet instead of popping a second modal. */
export function DialogDiscardBar({
  message = 'Discard unsaved changes?',
  keepLabel = 'Keep editing',
  discardLabel = 'Discard',
  onKeepEditing,
  onDiscard,
  className,
}: DialogDiscardBarProps) {
  return (
    <div
      role="alert"
      data-slot="dialog-discard-bar"
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-warn/40 bg-warn/10 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]',
        className,
      )}
    >
      <p className="m-0 me-auto text-[12.5px] font-medium text-ink">{message}</p>
      <Btn size="sm" variant="ghost" autoFocus onClick={onKeepEditing}>
        {keepLabel}
      </Btn>
      <Btn
        size="sm"
        variant="danger"
        onClick={(event) => {
          // Ignore the tail click of a rapid double-click on Cancel.
          if (event.detail > 1) return;
          onDiscard();
        }}
      >
        {discardLabel}
      </Btn>
    </div>
  );
}
