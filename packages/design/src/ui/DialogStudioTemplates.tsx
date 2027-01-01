/**
 * Template rail & inline clause-chip primitives for DialogStudio:
 * - `SyntaxClauseChip`
 * - `DialogTemplateToggle`
 * - `DialogTemplateRail`
 */
import {
  CheckIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  PlusIcon,
  SearchIcon,
  Share2Icon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { cn } from './cn';
import { Btn } from './formControls';
import { TONE_CHIP, type UiTone } from './tone';
import { focusRing, RADIUS_CTRL } from './typography';

/* ── Inline syntax / context chip (e.g. `Table [on] clause`) ── */

export interface SyntaxClauseChipProps {
  readonly children: ReactNode;
  readonly tone?: UiTone | undefined;
  readonly className?: string | undefined;
}

/** Compact inline badge explaining a field's role, SQL/syntax clause, unit, or autofill state. */
export function SyntaxClauseChip({ children, tone = 'muted', className }: SyntaxClauseChipProps) {
  return (
    <span
      data-slot="syntax-clause-chip"
      className={cn(
        'inline-flex items-center rounded-[4px] border px-1.5 py-px font-mono text-[12px] font-medium leading-tight tracking-tight',
        tone === 'muted' ? 'border-edge bg-panel2 text-ink2' : TONE_CHIP[tone],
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
          ? 'border-border-brand bg-accent/10 text-ink'
          : 'border-border-default bg-surface-200/50 text-ink2 hover:border-border-control-hover hover:bg-surface-200 hover:text-ink',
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
        <span className="rounded-sm bg-panel px-1 font-mono text-[12px] tabular-nums text-ink3">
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
  /** Whether this template can be removed directly from the rail (e.g. saved user/company template). */
  readonly removable?: boolean | undefined;
  /** Whether this personal template can be promoted/shared to the company from the rail. */
  readonly shareable?: boolean | undefined;
}

export interface DialogTemplateRailProps {
  readonly id?: string | undefined;
  readonly title?: string | undefined;
  readonly items: readonly DialogTemplateItem[];
  readonly activeId?: string | null | undefined;
  readonly onSelect: (item: DialogTemplateItem) => void;
  readonly onDelete?: ((item: DialogTemplateItem) => void) | undefined;
  readonly onShare?: ((item: DialogTemplateItem) => void) | undefined;
  readonly onSaveCurrent?: (() => void) | undefined;
  readonly saveCurrentLabel?: string | undefined;
  readonly saveCurrentDisabled?: boolean | undefined;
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
  onDelete,
  onShare,
  onSaveCurrent,
  saveCurrentLabel = 'Save current as template',
  saveCurrentDisabled = false,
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
      className={cn('flex h-full min-h-0 flex-1 flex-col bg-surface-75 text-ink', className)}
    >
      <div className="flex shrink-0 flex-col gap-2 border-b border-edge px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="m-0 inline-flex items-center gap-1.5 text-[13px] font-semibold leading-snug text-ink">
            <SparklesIcon className="size-3.5 text-accent" aria-hidden="true" />
            <span>{title}</span>
          </h3>
          <span className="font-mono text-[12px] tabular-nums text-ink3">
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
          <div role="group" aria-label="Filter templates" className="flex flex-wrap gap-1">
            <button
              tabIndex={0}
              type="button"
              aria-pressed={category === 'all'}
              onClick={() => setCategory('all')}
              className={cn(
                focusRing,
                'shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[12px] font-medium transition-colors active:scale-[0.97]',
                category === 'all'
                  ? 'border-border-brand bg-accent/10 text-ink'
                  : 'border-border-default bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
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
                  'shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[12px] font-medium transition-colors active:scale-[0.97]',
                  category === cat
                    ? 'border-border-brand bg-accent/10 text-ink'
                    : 'border-border-default bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 pb-6">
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
              ) : onSaveCurrent ? (
                <Btn
                  size="xs"
                  disabled={saveCurrentDisabled}
                  onClick={onSaveCurrent}
                >
                  <PlusIcon className="size-3" aria-hidden="true" />
                  {saveCurrentLabel}
                </Btn>
              ) : null}
            </div>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {filtered.map((item) => {
                const active = activeId === item.id;
                const badgeTone = item.badgeTone ?? 'muted';
                const canShare = Boolean(item.shareable && onShare);
                const canDelete = Boolean(item.removable && onDelete);
                return (
                  <li key={item.id} className="group/item relative">
                    <button
                      tabIndex={0}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSelect(item)}
                      data-template-id={item.id}
                      className={cn(
                        focusRing,
                        RADIUS_CTRL,
                        'group flex w-full min-w-0 flex-col gap-1 border p-2.5 text-start transition-[border-color,background-color,transform] duration-150 active:scale-[0.99] pointer-coarse:min-h-11',
                        (canShare || canDelete) && 'pe-14',
                        active
                          ? 'border-border-brand bg-accent/8 text-ink'
                          : 'border-border-default bg-panel hover:border-border-control-hover hover:bg-surface-200/50',
                      )}
                    >
                      {item.badge || active || item.meta ? (
                        <div className="flex w-full items-center justify-between gap-2">
                          {item.badge ? (
                            <span
                              className={cn(
                                'shrink-0 rounded-[4px] border px-1.5 py-px font-mono text-[12px] font-semibold uppercase leading-tight tracking-wide',
                                BADGE_TONE_CLS[badgeTone],
                              )}
                            >
                              {item.badge}
                            </span>
                          ) : (
                            <span />
                          )}
                          {active ? (
                            <CheckIcon
                              className="size-3.5 shrink-0 text-accent"
                              aria-hidden="true"
                            />
                          ) : item.meta ? (
                            <span
                              title={item.meta}
                              className="min-w-0 truncate font-mono text-[12px] tabular-nums text-ink3"
                            >
                              {item.meta}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      <span className="min-w-0 text-[12.5px] font-semibold leading-snug text-ink">
                        {item.title}
                      </span>
                      {item.description ? (
                        <p className="m-0 text-[12px] leading-snug text-ink3">{item.description}</p>
                      ) : null}
                    </button>
                    {canShare || canDelete ? (
                      <div className="absolute end-1.5 top-1.5 flex items-center gap-0.5 opacity-80 transition-opacity group-hover/item:opacity-100 focus-within:opacity-100">
                        {canShare ? (
                          <button
                            tabIndex={0}
                            type="button"
                            aria-label={`Share ${item.title} with company`}
                            title="Share with company"
                            onClick={() => onShare?.(item)}
                            className={cn(
                              focusRing,
                              'grid size-6 place-items-center rounded text-ink3 hover:bg-panel2 hover:text-ink pointer-coarse:size-9',
                            )}
                          >
                            <Share2Icon className="size-3" aria-hidden="true" />
                          </button>
                        ) : null}
                        {canDelete ? (
                          <button
                            tabIndex={0}
                            type="button"
                            aria-label={`Delete ${item.title}`}
                            title="Delete template"
                            onClick={() => onDelete?.(item)}
                            className={cn(
                              focusRing,
                              'grid size-6 place-items-center rounded text-ink3 hover:bg-bad/12 hover:text-bad pointer-coarse:size-9',
                            )}
                          >
                            <Trash2Icon className="size-3" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-surface-75 to-transparent"
        />
      </div>

      {onSaveCurrent || footer ? (
        <div className="flex shrink-0 flex-col gap-1.5 border-t border-edge px-3 py-2">
          {onSaveCurrent ? (
            <Btn
              size="xs"
              disabled={saveCurrentDisabled}
              onClick={onSaveCurrent}
              className="w-full justify-center"
            >
              <PlusIcon className="size-3" aria-hidden="true" />
              {saveCurrentLabel}
            </Btn>
          ) : null}
          {footer}
        </div>
      ) : null}
    </aside>
  );
}
