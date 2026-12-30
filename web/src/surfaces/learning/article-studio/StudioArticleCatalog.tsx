import { type MouseEvent, useEffect, useMemo, useRef } from 'react';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CheckCircle2Icon,
  ClockIcon,
  EyeOffIcon,
  SearchIcon,
  XIcon,
  ZapIcon,
} from 'lucide-react';
import type { StudioArticleSummaryRecord } from './articleStudioApi';
import { PrefSwitch } from './PrefSwitch';
import type { StudioCatalogCounts, StudioCatalogFilter } from './studioCatalog';
import { countOf, formatCount, showingOf } from './format';
import { focusWasLost, useSlashFocus, useViewerChoice, useViewerFlag } from './viewerHooks';
import { isImeComposing } from '@/lib/utils/keyboard';

const STATUS_FILTERS = [
  ['all', 'All'],
  ['staged', 'Current'],
  ['published', 'Published'],
  ['review', 'Review'],
  ['unpublished', 'Unpublished'],
] as const satisfies ReadonlyArray<readonly [StudioCatalogFilter, string]>;

const filterName = (filter: StudioCatalogFilter) =>
  STATUS_FILTERS.find(([id]) => id === filter)?.[1] ?? 'Archived';

const COMPACT_KEY = 'article-studio:studio-compact-list';
const ORDERS = ['current', 'title', 'updated', 'duration'] as const;

/** The studio's article catalog: status filters, search and one card per article. */
export function StudioArticleCatalog({
  articles,
  counts,
  filter,
  onFilterChange,
  query,
  onQueryChange,
  activeSlug,
  collapsed,
  onClose,
  onSelect,
  onToggleStaged,
  onToggleArchived,
}: {
  articles: readonly StudioArticleSummaryRecord[];
  counts: StudioCatalogCounts;
  filter: StudioCatalogFilter;
  onFilterChange: (next: StudioCatalogFilter) => void;
  query: string;
  onQueryChange: (next: string) => void;
  activeSlug: string | undefined;
  collapsed: boolean;
  onClose: () => void;
  onSelect: (slug: string) => void;
  onToggleStaged: (slug: string, event: MouseEvent) => void;
  onToggleArchived: (slug: string, archived: boolean, event: MouseEvent) => void;
}) {
  const [compact, setCompact] = useViewerFlag(COMPACT_KEY, false);
  const [order, setOrder] = useViewerChoice('article-studio:catalog-order', ORDERS, 'current');
  const ordered = useMemo(() => {
    if (order === 'current') return articles;
    const sorted = [...articles];
    if (order === 'title') return sorted.sort((a, b) => a.title.localeCompare(b.title));
    if (order === 'duration') return sorted.sort((a, b) => a.readMinutes - b.readMinutes);
    return sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [articles, order]);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useSlashFocus(searchRef, !collapsed);
  const q = query.trim();
  const narrowed = filter !== 'all' || q !== '';
  // A card that leaves this view (archived, restored, or out of Current) takes
  // focus with it: the card now in its place takes it, else the search box.
  const leavingIndex = useRef<number | null>(null);
  const holdPlace = (slug: string) => {
    leavingIndex.current = ordered.findIndex((article) => article.slug === slug);
  };
  useEffect(() => {
    const index = leavingIndex.current;
    leavingIndex.current = null;
    if (index === null || index < 0 || !focusWasLost()) return;
    const cards = listRef.current?.querySelectorAll<HTMLButtonElement>('.yt-card-select');
    const next = cards?.[Math.min(index, cards.length - 1)];
    (next ?? searchRef.current)?.focus();
  }, [ordered]);
  return (
    <section
      className={`yt-articles-list-pane ${collapsed ? 'is-collapsed' : ''}`}
      aria-label="Studio Articles Catalog"
    >
      <div className="yt-articles-list-head">
        <div className="yt-articles-head-top">
          <div>
            <h2>Articles</h2>
            <span>{countOf(counts.all, 'article')} · admin authored</span>
          </div>
          <button
            tabIndex={0}
            type="button"
            className="yt-icon-btn"
            onClick={onClose}
            aria-label="Close articles list"
          >
            <XIcon size={15} aria-hidden="true" />
          </button>
        </div>

        <div
          className="yt-articles-status-pills"
          role="group"
          aria-label="Filter articles by status"
        >
          {STATUS_FILTERS.map(([id, label]) => (
            <button
              tabIndex={0}
              key={id}
              type="button"
              aria-pressed={filter === id}
              className={`yt-status-filter-pill ${filter === id ? 'is-active' : ''}`}
              onClick={() => onFilterChange(id)}
              data-testid={`articles-filter-${id}`}
            >
              {label} ({formatCount(counts[id])})
            </button>
          ))}
          {counts.archived > 0 || filter === 'archived' ? (
            <button
              tabIndex={0}
              type="button"
              aria-pressed={filter === 'archived'}
              className={`yt-status-filter-pill ${filter === 'archived' ? 'is-active' : ''}`}
              onClick={() => onFilterChange(filter === 'archived' ? 'all' : 'archived')}
              data-testid="articles-filter-archived"
            >
              <ArchiveIcon size={11} aria-hidden="true" /> Archived ({formatCount(counts.archived)})
            </button>
          ) : null}
        </div>

        <label className="yt-search-field">
          <SearchIcon size={14} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            aria-keyshortcuts="/"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(event) => {
              if (isImeComposing(event)) return;
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                listRef.current?.querySelector<HTMLButtonElement>('.yt-card-select')?.focus();
              }
              if (event.key === 'Enter' && ordered.length === 1 && ordered[0]) {
                event.preventDefault();
                onSelect(ordered[0].slug);
              }
            }}
            placeholder="Search articles, rooms, tags..."
            aria-label="Search studio articles"
          />
          {query ? null : <kbd aria-hidden="true">/</kbd>}
        </label>
        <div className="yt-articles-list-view">
          <span className="tabular-nums" aria-live="polite">
            {showingOf(articles.length, counts[filter], 'article')}
          </span>
          <PrefSwitch checked={compact} onChange={setCompact} label="Compact list" />
        </div>
        <select
          className="yt-select"
          aria-label="Sort studio articles"
          value={order}
          onChange={(event) => {
            const selected = ORDERS.find((value) => value === event.target.value);
            if (selected) setOrder(selected);
          }}
        >
          <option value="current">Current story first</option>
          <option value="title">Title A–Z</option>
          <option value="updated">Recently updated</option>
          <option value="duration">Shortest read</option>
        </select>
      </div>

      <div
        ref={listRef}
        className="yt-articles-list-scroll"
        data-testid="yt-articles-list-scroll"
        data-compact={compact}
      >
        {articles.length === 0 ? (
          <div className="yt-catalog-empty" role="status">
            <p>{narrowed ? 'No articles match this view.' : 'No articles yet.'}</p>
            {narrowed ? (
              <p className="yt-catalog-empty-detail">
                {[q ? `No matches for “${q}”` : null, filter === 'all' ? null : filterName(filter)]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}
            {narrowed ? (
              <button
                tabIndex={0}
                type="button"
                className="yt-btn yt-btn-secondary yt-btn-sm"
                onClick={() => {
                  onQueryChange('');
                  onFilterChange('all');
                  searchRef.current?.focus();
                }}
              >
                Show every article
              </button>
            ) : null}
          </div>
        ) : null}
        {ordered.map((art, index) => {
          const isSelected = art.slug === activeSlug;
          return (
            <div
              key={art.slug}
              className={`yt-article-card ${isSelected ? 'is-active' : ''} ${art.isStaged ? 'is-staged' : ''}`}
              data-testid={`article-card-${art.slug}`}
            >
              <button
                tabIndex={0}
                type="button"
                className="yt-card-select"
                onClick={() => onSelect(art.slug)}
                onKeyDown={(event) => {
                  const next = {
                    ArrowDown: index + 1,
                    ArrowUp: index - 1,
                    Home: 0,
                    End: ordered.length - 1,
                  }[event.key];
                  if (next === undefined || event.altKey || event.metaKey || event.ctrlKey) return;
                  event.preventDefault();
                  if (next < 0) searchRef.current?.focus();
                  else {
                    const cards =
                      listRef.current?.querySelectorAll<HTMLButtonElement>('.yt-card-select');
                    cards?.[next]?.focus();
                  }
                }}
                aria-current={isSelected ? 'true' : undefined}
                aria-label={`Open article: ${art.title}`}
                data-testid={`article-open-${art.slug}`}
              >
                <span className="yt-article-card-top">
                  <span className="yt-article-cat">{art.category}</span>
                  {art.isStaged ? (
                    <span className="yt-staged-pill" title="In the Current story">
                      <ZapIcon size={10} aria-hidden="true" /> CURRENT
                    </span>
                  ) : null}
                  <span className={`yt-article-status-badge status-${art.status}`}>
                    {art.status === 'published' && (
                      <CheckCircle2Icon size={11} aria-hidden="true" />
                    )}
                    {art.status === 'review' && <ClockIcon size={11} aria-hidden="true" />}
                    {art.status === 'unpublished' && <EyeOffIcon size={11} aria-hidden="true" />}
                    {art.status}
                  </span>
                </span>
                <span className="yt-article-card-title">{art.title}</span>
                {compact ? null : <span className="yt-article-card-sub">{art.subtitle}</span>}
                {!compact && art.isStaged && art.stagedNote ? (
                  <span className="yt-card-staged-note">{art.stagedNote}</span>
                ) : null}
              </button>
              <div className="yt-article-card-meta">
                <span className="tabular-nums">{art.readMinutes} min read</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">v{art.activeVersionNumber}</span>
                <button
                  tabIndex={0}
                  type="button"
                  className={`yt-card-action-btn ${art.isStaged ? 'is-staged' : ''}`}
                  onClick={(e) => {
                    holdPlace(art.slug);
                    onToggleStaged(art.slug, e);
                  }}
                  title={art.isStaged ? 'Remove from Current story' : 'Add to Current story'}
                  aria-label={`Current story: ${art.title}`}
                  aria-pressed={Boolean(art.isStaged)}
                  data-testid={`card-stage-article-${art.slug}`}
                >
                  <ZapIcon size={11} aria-hidden="true" />
                  <span>{art.isStaged ? 'Current' : 'Add to current'}</span>
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="yt-card-action-btn"
                  onClick={(e) => {
                    holdPlace(art.slug);
                    onToggleArchived(art.slug, !art.isArchived, e);
                  }}
                  title={art.isArchived ? 'Restore from the archive' : 'Archive for reference'}
                  aria-label={`${art.isArchived ? 'Restore' : 'Archive'} ${art.title}`}
                  data-testid={`card-archive-article-${art.slug}`}
                >
                  {art.isArchived ? (
                    <ArchiveRestoreIcon size={11} aria-hidden="true" />
                  ) : (
                    <ArchiveIcon size={11} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
