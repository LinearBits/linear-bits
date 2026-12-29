import type { RefObject } from 'react';
import {
  ArrowUpDownIcon,
  LayoutGridIcon,
  ListIcon,
  Rows3Icon,
  SearchIcon,
  TagIcon,
  XIcon,
} from 'lucide-react';
import { seriesFor } from './catalog';
import { formatCount, showingOf } from './format';
import { categoryStyle } from './shared';

export type LandingViewMode = 'series' | 'grid' | 'index';
export type SortMode = 'series' | 'newest' | 'shortest' | 'rooms';
export type StatusFilter = 'all' | 'unread' | 'started' | 'read';

export type ArticlesLandingToolbarProps = Readonly<{
  searchRef: RefObject<HTMLInputElement | null>;
  queryText: string;
  onQueryChange: (value: string) => void;
  onSubmitSearch: () => void;
  hasHistory: boolean;
  statusFilter: StatusFilter;
  onStatusChange: (value: StatusFilter) => void;
  sort: SortMode;
  onSortChange: (value: SortMode) => void;
  viewMode: LandingViewMode;
  onViewModeChange: (value: LandingViewMode) => void;
  categories: readonly { id: string; count: number }[];
  topicCounts: Readonly<{ map: ReadonlyMap<string, number>; total: number }>;
  category: string | undefined;
  onCategoryChange: (value: string | undefined) => void;
  tags: readonly (readonly [string, number])[];
  tag: string | undefined;
  onTagChange: (value: string | undefined) => void;
  tagsOpen: boolean;
  onToggleTags: () => void;
  seriesId: string | undefined;
  onClearSeries: () => void;
  hasFilters: boolean;
  onClearFilters: () => void;
  matchedCount: number;
  totalCount: number;
  libraryCarryHref: string;
}>;

export function ArticlesLandingToolbar({
  searchRef,
  queryText,
  onQueryChange,
  onSubmitSearch,
  hasHistory,
  statusFilter,
  onStatusChange,
  sort,
  onSortChange,
  viewMode,
  onViewModeChange,
  categories,
  topicCounts,
  category,
  onCategoryChange,
  tags,
  tag,
  onTagChange,
  tagsOpen,
  onToggleTags,
  seriesId,
  onClearSeries,
  hasFilters,
  onClearFilters,
  matchedCount,
  totalCount,
  libraryCarryHref,
}: ArticlesLandingToolbarProps) {
  const trimmedQuery = queryText.trim();

  return (
    <div className="article-landing__toolbar">
      <div className="article-landing__toolbar-top">
        <div className="article-landing__search">
          <SearchIcon size={15} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            aria-label="Search articles"
            aria-keyshortcuts="/"
            placeholder="Search titles, questions, ideas, or tags"
            value={queryText}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === 'Enter') {
                event.preventDefault();
                onSubmitSearch();
                return;
              }
              if (event.key !== 'Escape' || !queryText) return;
              event.preventDefault();
              event.stopPropagation();
              onQueryChange('');
            }}
          />
          {queryText ? (
            <button
              tabIndex={0}
              type="button"
              className="article-landing__search-clear"
              aria-label="Clear search"
              onClick={() => {
                onQueryChange('');
                searchRef.current?.focus();
              }}
            >
              <XIcon size={14} aria-hidden="true" />
            </button>
          ) : (
            <kbd aria-hidden="true">/</kbd>
          )}
        </div>

        <div className="article-landing__controls">
          {hasHistory ? (
            <div className="article-landing__segment" role="group" aria-label="Reading status">
              {(
                [
                  ['all', 'All'],
                  ['unread', 'Unread'],
                  ['started', 'In progress'],
                  ['read', 'Read'],
                ] as const
              ).map(([value, label]) => (
                <button
                  tabIndex={0}
                  key={value}
                  type="button"
                  aria-pressed={statusFilter === value}
                  onClick={() => onStatusChange(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          <label className="article-landing__sort">
            <ArrowUpDownIcon size={13} aria-hidden="true" />
            <span className="sr-only">Sort articles</span>
            <select value={sort} onChange={(event) => onSortChange(event.target.value as SortMode)}>
              <option value="series">Series order</option>
              <option value="newest">Newest first</option>
              <option value="shortest">Shortest read</option>
              <option value="rooms">Most rooms</option>
            </select>
          </label>

          <div className="article-landing__segment" role="group" aria-label="Layout">
            <button
              tabIndex={0}
              type="button"
              aria-label="Series view"
              title="Series shelves"
              aria-pressed={viewMode === 'series'}
              onClick={() => onViewModeChange('series')}
            >
              <Rows3Icon size={15} aria-hidden="true" />
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-label="Grid view"
              title="Compact grid"
              aria-pressed={viewMode === 'grid'}
              onClick={() => onViewModeChange('grid')}
            >
              <LayoutGridIcon size={15} aria-hidden="true" />
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-label="Index view"
              title="Index table"
              aria-pressed={viewMode === 'index'}
              onClick={() => onViewModeChange('index')}
            >
              <ListIcon size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="article-landing__toolbar-bottom">
        <div className="article-landing__topics" role="group" aria-label="Filter by topic">
          <button
            tabIndex={0}
            type="button"
            className="article-landing__topic-pill"
            aria-pressed={!category}
            onClick={() => onCategoryChange(undefined)}
          >
            <span>All topics</span>
            <span className="article-landing__pill-count">{formatCount(topicCounts.total)}</span>
          </button>
          {categories.map((item) => {
            const count = topicCounts.map.get(item.id) ?? 0;
            const active = category === item.id;
            return (
              <button
                tabIndex={count === 0 && !active ? -1 : 0}
                key={item.id}
                type="button"
                className="article-landing__topic-pill"
                style={categoryStyle(item.id)}
                aria-pressed={active}
                disabled={count === 0 && !active}
                onClick={() => onCategoryChange(active ? undefined : item.id)}
              >
                <i className="article-landing__topic-dot" aria-hidden="true" />
                <span>{item.id}</span>
                <span className="article-landing__pill-count">{formatCount(count)}</span>
              </button>
            );
          })}
        </div>

        <div className="article-landing__toolbar-end">
          {tags.length > 0 ? (
            <button
              tabIndex={0}
              type="button"
              className="article-landing__tags-toggle"
              aria-expanded={tagsOpen}
              onClick={onToggleTags}
            >
              <TagIcon size={13} aria-hidden="true" />
              <span>{tag ? `#${tag}` : 'Tags'}</span>
            </button>
          ) : null}
          <span className="article-landing__result-count" aria-live="polite">
            {showingOf(matchedCount, totalCount, 'article')}
          </span>
        </div>
      </div>

      {tagsOpen ? (
        <div className="article-landing__tags-drawer" role="group" aria-label="Popular tags">
          {tags.map(([item, count]) => {
            const active = tag === item;
            return (
              <button
                tabIndex={0}
                key={item}
                type="button"
                className="article-landing__tag-pill"
                aria-pressed={active}
                onClick={() => onTagChange(active ? undefined : item)}
              >
                #{item}
                <span>{formatCount(count)}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {hasFilters ? (
        <div className="article-landing__active-bar" role="group" aria-label="Active filters">
          {seriesId ? (
            <button
              tabIndex={0}
              type="button"
              className="article-landing__active-chip"
              onClick={onClearSeries}
            >
              Series: {seriesFor(seriesId)?.title ?? seriesId}
              <XIcon size={12} aria-hidden="true" />
            </button>
          ) : null}
          {category ? (
            <button
              tabIndex={0}
              type="button"
              className="article-landing__active-chip"
              onClick={() => onCategoryChange(undefined)}
            >
              Topic: {category}
              <XIcon size={12} aria-hidden="true" />
            </button>
          ) : null}
          {tag ? (
            <button
              tabIndex={0}
              type="button"
              className="article-landing__active-chip"
              onClick={() => onTagChange(undefined)}
            >
              #{tag}
              <XIcon size={12} aria-hidden="true" />
            </button>
          ) : null}
          {statusFilter !== 'all' ? (
            <button
              tabIndex={0}
              type="button"
              className="article-landing__active-chip"
              onClick={() => onStatusChange('all')}
            >
              Status: {statusFilter}
              <XIcon size={12} aria-hidden="true" />
            </button>
          ) : null}
          {trimmedQuery ? (
            <button
              tabIndex={0}
              type="button"
              className="article-landing__active-chip"
              onClick={() => onQueryChange('')}
            >
              “{trimmedQuery}”
              <XIcon size={12} aria-hidden="true" />
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="article-landing__clear-btn"
            onClick={onClearFilters}
          >
            Clear filters
          </button>
          <a className="article-landing__open-lib" href={libraryCarryHref}>
            Open in full library
          </a>
        </div>
      ) : null}
    </div>
  );
}
