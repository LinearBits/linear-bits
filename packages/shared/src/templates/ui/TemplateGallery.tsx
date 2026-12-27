import { useMemo, useState, type ReactNode } from 'react';
import {
  CopyIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { cn } from '@linearbits/design/ui/cn';
import { Btn, INPUT_CLS } from '@linearbits/design/ui/formControls';
import { focusRing, RADIUS_CTRL, RADIUS_SHELL } from '@linearbits/design/ui/typography';
import { renderTemplateSegments, templateStrings } from '../render';
import { searchTemplates } from '../search';
import type { TemplateDefinition } from '../types';

export interface TemplateGalleryCategory {
  readonly id: string;
  readonly label: string;
}

export interface TemplateGalleryProps<T extends TemplateDefinition> {
  readonly templates: readonly T[];
  readonly onPick: (template: T) => void;
  /** Chips in this order; a category with no templates is left out. */
  readonly categories?: readonly TemplateGalleryCategory[] | undefined;
  /** Ids of the person's own templates. They get a "Yours" chip and the edit actions. */
  readonly savedIds?: ReadonlySet<string> | undefined;
  readonly stars?: ReadonlySet<string> | undefined;
  readonly onStar?: ((template: T, on: boolean) => void) | undefined;
  /** Ids used before, latest first. */
  readonly recent?: readonly string[] | undefined;
  readonly activeId?: string | null | undefined;
  readonly onCreate?: (() => void) | undefined;
  readonly createLabel?: string | undefined;
  readonly onEdit?: ((template: T) => void) | undefined;
  readonly onDuplicate?: ((template: T) => void) | undefined;
  readonly onDelete?: ((template: T) => void) | undefined;
  /** A picture of the result. Without it a card shows the first lines of its text. */
  readonly renderPreview?: ((template: T) => ReactNode) | undefined;
  /** A short fact on the card, such as "30 minutes". */
  readonly renderMeta?: ((template: T) => ReactNode) | undefined;
  readonly searchLabel?: string | undefined;
  readonly searchPlaceholder?: string | undefined;
  /** Leaves the search box out when there are fewer templates than this. */
  readonly searchFrom?: number | undefined;
  readonly headingLevel?: 2 | 3 | 4 | undefined;
  readonly className?: string | undefined;
  readonly gridClassName?: string | undefined;
}

type Filter = 'all' | 'yours' | 'starred' | 'recent' | `category:${string}`;

const EXCERPT_CHARS = 220;

const ICON_BTN = cn(
  focusRing,
  RADIUS_CTRL,
  'grid size-7 shrink-0 place-items-center text-ink3 transition-colors hover:bg-panel2 hover:text-ink motion-reduce:transition-none pointer-coarse:size-11',
);

/** The opening lines of a template with its variables shown as blanks to fill. */
export function TemplateExcerpt({
  payload,
  className,
}: {
  readonly payload: unknown;
  readonly className?: string | undefined;
}) {
  const segments = useMemo(() => {
    const text = templateStrings(payload).filter((item) => item.trim());
    const longest = text.reduce((best, item) => (item.length > best.length ? item : best), '');
    return renderTemplateSegments(longest.slice(0, EXCERPT_CHARS * 2), {});
  }, [payload]);
  let left = EXCERPT_CHARS;
  return (
    <p
      aria-hidden="true"
      className={cn('m-0 line-clamp-4 text-[12px] leading-relaxed text-ink3', className)}
    >
      {segments.map((segment, index) => {
        if (left <= 0) return null;
        const text = segment.text.replace(/^\[\[|\]\]$/g, '').replace(/\s+/g, ' ');
        left -= text.length;
        return segment.kind === 'missing' ? (
          <span key={index} className="rounded-sm bg-accent/12 px-1 text-ink2">
            {text}
          </span>
        ) : (
          <span key={index}>{text}</span>
        );
      })}
    </p>
  );
}

function FilterChip({
  label,
  count,
  selected,
  onSelect,
}: {
  readonly label: string;
  readonly count: number;
  readonly selected: boolean;
  readonly onSelect: () => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        focusRing,
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors motion-reduce:transition-none pointer-coarse:h-11',
        selected
          ? 'border-accent bg-accent/12 text-ink'
          : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
      )}
    >
      {label}
      <span className="tabular-nums text-ink3">{count}</span>
    </button>
  );
}

/** Search, filter and pick from any list of templates; the person's own come first. */
export function TemplateGallery<T extends TemplateDefinition>({
  templates,
  onPick,
  categories = [],
  savedIds,
  stars,
  onStar,
  recent = [],
  activeId,
  onCreate,
  createLabel = 'New template',
  onEdit,
  onDuplicate,
  onDelete,
  renderPreview,
  renderMeta,
  searchLabel = 'Search templates',
  searchPlaceholder = 'Search templates',
  searchFrom = 7,
  headingLevel = 3,
  className,
  gridClassName,
}: TemplateGalleryProps<T>) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const Heading = `h${headingLevel}` as const;

  const filters = useMemo(() => {
    const known = new Set(templates.map((template) => template.id));
    const list: { id: Filter; label: string; count: number }[] = [
      { id: 'all', label: 'All', count: templates.length },
    ];
    const add = (id: Filter, label: string, count: number) => {
      if (count > 0) list.push({ id, label, count });
    };
    add('yours', 'Yours', templates.filter((template) => savedIds?.has(template.id)).length);
    add('starred', 'Starred', templates.filter((template) => stars?.has(template.id)).length);
    add('recent', 'Recent', recent.filter((id) => known.has(id)).length);
    for (const category of categories) {
      add(
        `category:${category.id}`,
        category.label,
        templates.filter((template) => template.category === category.id).length,
      );
    }
    return list;
  }, [categories, recent, savedIds, stars, templates]);
  // A chip that empties, such as the last star removed, falls back to everything.
  const active = filters.some((item) => item.id === filter) ? filter : 'all';

  const visible = useMemo(() => {
    let pool: readonly T[] = templates;
    if (active === 'yours') pool = templates.filter((item) => savedIds?.has(item.id));
    else if (active === 'starred') pool = templates.filter((item) => stars?.has(item.id));
    else if (active === 'recent') {
      const byId = new Map(templates.map((item) => [item.id, item]));
      pool = recent.flatMap((id) => byId.get(id) ?? []);
    } else if (active !== 'all') {
      const id = active.slice('category:'.length);
      pool = templates.filter((item) => item.category === id);
    }
    return searchTemplates(pool, query);
  }, [active, query, recent, savedIds, stars, templates]);

  const clear = () => {
    setQuery('');
    setFilter('all');
  };
  const showSearch = templates.length >= searchFrom;

  return (
    <div className={cn('@container flex min-w-0 flex-col gap-3', className)}>
      {showSearch || filters.length > 2 || onCreate ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {showSearch ? (
            <div className="relative min-w-48 flex-1 sm:max-w-xs">
              <SearchIcon
                aria-hidden="true"
                className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink3"
              />
              <input
                type="search"
                value={query}
                aria-label={searchLabel}
                placeholder={searchPlaceholder}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape' || !query) return;
                  // The first Escape clears the search; the next one closes the dialog around it.
                  event.stopPropagation();
                  setQuery('');
                }}
                className={cn(
                  INPUT_CLS,
                  'ps-8 pe-8 pointer-coarse:min-h-11 [&::-webkit-search-cancel-button]:hidden',
                )}
              />
              {query ? (
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                  className={cn(ICON_BTN, 'absolute end-0.5 top-1/2 -translate-y-1/2')}
                >
                  <XIcon aria-hidden="true" className="size-3.5" />
                </button>
              ) : null}
            </div>
          ) : null}
          {filters.length > 2 ? (
            <div
              role="group"
              aria-label="Filter templates"
              className="flex min-w-0 flex-wrap items-center gap-1.5"
            >
              {filters.map((item) => (
                <FilterChip
                  key={item.id}
                  label={item.label}
                  count={item.count}
                  selected={active === item.id}
                  onSelect={() => setFilter(item.id)}
                />
              ))}
            </div>
          ) : null}
          {onCreate ? (
            <Btn
              className="ms-auto"
              icon={<PlusIcon aria-hidden="true" className="size-3.5" />}
              onClick={onCreate}
            >
              {createLabel}
            </Btn>
          ) : null}
        </div>
      ) : null}
      <span className="sr-only" role="status">
        {query ? `${visible.length} ${visible.length === 1 ? 'template' : 'templates'} found` : ''}
      </span>
      {visible.length === 0 ? (
        <div
          className={cn(
            RADIUS_SHELL,
            'flex flex-col items-center gap-2 border border-dashed border-edge px-4 py-8 text-center',
          )}
        >
          <p className="m-0 text-[13px] text-ink2">No templates match.</p>
          <Btn onClick={clear}>Show all templates</Btn>
        </div>
      ) : (
        <ul
          className={cn(
            'm-0 grid list-none grid-cols-1 gap-2.5 p-0 @md:grid-cols-2 @3xl:grid-cols-3',
            gridClassName,
          )}
        >
          {visible.map((template) => {
            const own = savedIds?.has(template.id) ?? false;
            const starred = stars?.has(template.id) ?? false;
            const selected = template.id === activeId;
            const about = template.when ?? template.description;
            const meta = renderMeta?.(template);
            const editable = own && Boolean(onEdit || onDelete);
            const duplicate = onDuplicate ? (
              <button
                tabIndex={0}
                type="button"
                aria-label={own ? `Duplicate ${template.title}` : `Make ${template.title} yours`}
                title={own ? 'Duplicate' : 'Make it yours'}
                onClick={() => onDuplicate(template)}
                className={ICON_BTN}
              >
                <CopyIcon aria-hidden="true" className="size-3.5" />
              </button>
            ) : null;
            return (
              <li
                key={template.id}
                className={cn(
                  RADIUS_SHELL,
                  'group relative flex min-w-0 flex-col border bg-panel transition-colors motion-reduce:transition-none',
                  selected
                    ? 'border-accent ring-1 ring-accent/50'
                    : 'border-edge hover:border-border-control-hover',
                )}
              >
                <button
                  tabIndex={0}
                  type="button"
                  aria-label={template.title}
                  aria-current={selected || undefined}
                  onClick={() => onPick(template)}
                  className={cn(
                    focusRing,
                    RADIUS_SHELL,
                    'flex min-h-28 flex-1 cursor-pointer flex-col gap-1.5 p-3 text-start',
                  )}
                >
                  <Heading
                    className={cn(
                      'm-0 text-[13px] font-semibold leading-snug text-ink',
                      duplicate && !editable
                        ? 'pe-14 pointer-coarse:pe-20'
                        : 'pe-7 pointer-coarse:pe-10',
                    )}
                  >
                    {template.title}
                  </Heading>
                  {about ? (
                    <p className="m-0 line-clamp-2 text-[12px] leading-snug text-ink2">{about}</p>
                  ) : null}
                  <div className="mt-0.5 min-w-0">
                    {renderPreview ? (
                      renderPreview(template)
                    ) : (
                      <TemplateExcerpt payload={template.payload} />
                    )}
                  </div>
                  {(own && !editable) || meta ? (
                    <p className="m-0 mt-auto flex flex-wrap items-center gap-x-2 pt-1 text-[12px] text-ink3">
                      {own && !editable ? (
                        <span className="font-medium text-ink2">Yours</span>
                      ) : null}
                      {meta}
                    </p>
                  ) : null}
                </button>
                <div className="absolute end-1.5 top-1.5 flex">
                  {editable ? null : duplicate}
                  {onStar ? (
                    <button
                      tabIndex={0}
                      type="button"
                      aria-pressed={starred}
                      aria-label={`Star ${template.title}`}
                      title={starred ? 'Remove star' : 'Star'}
                      onClick={() => onStar(template, !starred)}
                      className={cn(ICON_BTN, starred && 'text-warn')}
                    >
                      <StarIcon
                        aria-hidden="true"
                        className={cn('size-3.5', starred && 'fill-current')}
                      />
                    </button>
                  ) : null}
                </div>
                {editable ? (
                  <div className="flex items-center gap-0.5 border-t border-edge py-1 ps-3 pe-1.5">
                    <span className="me-auto text-[12px] font-medium text-ink2">Yours</span>
                    {duplicate}
                    {onEdit ? (
                      <button
                        tabIndex={0}
                        type="button"
                        aria-label={`Edit ${template.title}`}
                        title="Edit"
                        onClick={() => onEdit(template)}
                        className={ICON_BTN}
                      >
                        <PencilIcon aria-hidden="true" className="size-3.5" />
                      </button>
                    ) : null}
                    {onDelete ? (
                      <button
                        tabIndex={0}
                        type="button"
                        aria-label={`Delete ${template.title}`}
                        title="Delete"
                        onClick={() => onDelete(template)}
                        className={cn(ICON_BTN, 'hover:text-bad')}
                      >
                        <Trash2Icon aria-hidden="true" className="size-3.5" />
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
  );
}
