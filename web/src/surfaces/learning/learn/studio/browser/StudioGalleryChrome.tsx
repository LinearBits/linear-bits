import {
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { HistoryIcon, SearchIcon, XIcon } from 'lucide-react';
import { searchBrowse } from '@/content/browse';
import { canonicalItemId } from '@/content/catalog';
import { useLiveCatalog } from '@/content/catalogStore';
import {
  getContentTracks,
  getTrackById,
  type BrowseCategory,
  type TrackId,
} from '@/content/taxonomy';
import type { Item } from '@/content/types';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { useProblemTags } from '@/store/persistence/problemTags';
import { KindMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { taggedItemsMatching } from './studioGalleryModel';
import { LIBRARY_OVERLAY_SELECTOR } from '@/hooks/useLibraryKeyboard';
import { readRecentGalleryQueries, rememberGalleryQuery } from '@/store/study/studioGalleryPrefs';

export type LibraryActiveChip = { id: string; label: string; onClear: () => void };

export type TypeaheadHit =
  | { kind: 'topic'; id: string; title: string; detail: string }
  | { kind: 'problem'; id: string; title: string; detail: string }
  | { kind: 'recent'; id: string; title: string; detail: string };

const TYPEAHEAD_GROUP: Readonly<Record<TypeaheadHit['kind'], string>> = {
  topic: 'Topics',
  problem: 'Lessons & problems',
  recent: 'Recent searches',
};
/** This tab's recent searches, offered while the box is focused and empty. */
export function recentSearchHits(queries: readonly string[]): TypeaheadHit[] {
  return queries.map((query) => ({
    kind: 'recent',
    id: query,
    title: query,
    detail: 'Search again',
  }));
}

export function buildTypeaheadHits(
  query: string,
  results: ReturnType<typeof searchBrowse>,
  tagged: Item[],
): TypeaheadHit[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const hits: TypeaheadHit[] = [];
  for (const cat of results.categories.slice(0, 4)) {
    hits.push({ kind: 'topic', id: cat.id, title: cat.title, detail: cat.summary ?? 'Topic' });
  }
  const seen = new Set<string>();
  const problems = [...tagged, ...results.items];
  let problemCount = 0;
  for (const item of problems) {
    const id = canonicalItemId(item.id);
    if (seen.has(id)) continue;
    seen.add(id);
    hits.push({
      kind: 'problem',
      id: item.id,
      title: item.title,
      detail: item.summary ?? item.id,
    });
    problemCount += 1;
    if (problemCount >= 6) break;
  }
  return hits;
}

export function StudioGalleryChrome({
  query,
  onQueryChange,
  onClearQuery,
  placeholder,
  countLabel,
  chips,
  onClearAllChips,
  trailing,
  onOpenProblem,
  onPickTopic,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  onClearQuery: () => void;
  placeholder: string;
  countLabel?: string;
  chips?: readonly LibraryActiveChip[];
  /** Atomic clear-all handler (avoids chained chip clears re-applying stale state). */
  onClearAllChips?: (() => void) | undefined;
  trailing?: ReactNode;
  onOpenProblem: (id: string) => void;
  onPickTopic: (categoryId: string) => void;
}) {
  const catalog = useLiveCatalog();
  const visibleTags = useProblemTags();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const blurTimer = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [navigated, setNavigated] = useState(false);
  const chipsRef = useRef<HTMLDivElement>(null);
  // A chip that had keyboard focus when it was cleared: once it is gone, focus
  // moves to the chip now in its place (or the one before), else the search box.
  const clearedChip = useRef<{ id: string; index: number } | null>(null);
  const trimmed = query.trim();
  // Suggestions score the whole catalog, so they follow a deferred copy of the
  // query and never block the keystroke itself. Clearing the box is immediate.
  const deferredTrimmed = useDeferredValue(trimmed);
  const suggestFor = trimmed ? deferredTrimmed : '';
  const tagged = useMemo(
    () => (suggestFor ? taggedItemsMatching(visibleTags.items, suggestFor, catalog) : []),
    [catalog, visibleTags, suggestFor],
  );
  const results = useMemo(
    () =>
      suggestFor
        ? // Six problems survive the merge with `tagged` even when every tagged
          // item is also a search hit.
          searchBrowse(suggestFor, catalog, { itemLimit: 6 + tagged.length })
        : { categories: [] as BrowseCategory[], items: [] },
    [catalog, suggestFor, tagged.length],
  );
  const [recent, setRecent] = useState<string[]>(readRecentGalleryQueries);
  const hits = useMemo(
    () => (suggestFor ? buildTypeaheadHits(suggestFor, results, tagged) : recentSearchHits(recent)),
    [recent, results, tagged, suggestFor],
  );
  const typeaheadOpen = open && hits.length > 0;
  const activeOptionId = typeaheadOpen && navigated ? `${listId}-${active}` : undefined;

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (
        event.key !== '/' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (isEditableTarget(event.target)) return;
      if (event.target instanceof Element && event.target.closest('[role="dialog"]')) return;
      if (document.querySelector(LIBRARY_OVERLAY_SELECTOR)) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setActive(0);
    setNavigated(false);
  }, [trimmed]);

  useEffect(
    () => () => {
      if (blurTimer.current !== null) window.clearTimeout(blurTimer.current);
    },
    [],
  );

  useLayoutEffect(() => {
    const cleared = clearedChip.current;
    if (!cleared || chips?.some((chip) => chip.id === cleared.id)) return;
    clearedChip.current = null;
    const left = chipsRef.current?.querySelectorAll<HTMLElement>('.studio-gallery-chip') ?? [];
    (left[Math.min(cleared.index, left.length - 1)] ?? inputRef.current)?.focus();
  }, [chips]);

  const chooseHit = (hit: TypeaheadHit) => {
    if (hit.kind === 'recent') {
      onQueryChange(hit.title);
      setOpen(false);
      return;
    }
    if (hit.kind === 'problem') {
      onOpenProblem(hit.id);
      setOpen(false);
      return;
    }
    onPickTopic(hit.id);
    onClearQuery();
    setOpen(false);
  };

  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    // Keys that confirm an IME composition belong to the composition.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (typeaheadOpen) setOpen(false);
      else if (trimmed) onClearQuery();
      return;
    }
    if (event.key === 'Enter' && !(typeaheadOpen && navigated) && trimmed) {
      // A committed search: remember it and hand the keyboard to the results
      // once they have rendered (the table filters on a deferred query).
      event.preventDefault();
      setRecent(rememberGalleryQuery(trimmed));
      setOpen(false);
      const input = inputRef.current;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (document.activeElement !== input) return;
          input
            ?.closest('.studio-gallery-main')
            ?.querySelector<HTMLElement>('[data-library-row-link]')
            ?.focus();
        }),
      );
      return;
    }
    if (event.key === 'ArrowDown' && typeaheadOpen) {
      event.preventDefault();
      setNavigated(true);
      setActive((index) => (navigated ? Math.min(index + 1, hits.length - 1) : 0));
      return;
    }
    if (event.key === 'ArrowUp' && typeaheadOpen) {
      event.preventDefault();
      setNavigated(true);
      setActive((index) => (navigated ? Math.max(index - 1, 0) : hits.length - 1));
      return;
    }
    if (event.key === 'Enter' && typeaheadOpen && navigated && hits[active]) {
      event.preventDefault();
      chooseHit(hits[active]!);
    }
  };

  return (
    <div className="studio-gallery-chrome">
      <div className="studio-gallery-chrome__row">
        <div className="studio-gallery-search" {...tourAnchor(TOUR_ANCHORS.librarySearch)}>
          <SearchIcon className="studio-gallery-search__icon" aria-hidden />
          <input
            id="studio-gallery-search"
            name="library-search"
            ref={inputRef}
            type="search"
            role="combobox"
            data-studio-gallery-search
            value={query}
            onChange={(event) => {
              onQueryChange(event.target.value);
              setOpen(true);
            }}
            onFocus={() => {
              if (blurTimer.current !== null) window.clearTimeout(blurTimer.current);
              blurTimer.current = null;
              setRecent(readRecentGalleryQueries());
              setOpen(true);
            }}
            onBlur={() => {
              blurTimer.current = window.setTimeout(() => {
                blurTimer.current = null;
                setOpen(false);
              }, 120);
            }}
            onKeyDown={onSearchKey}
            placeholder={placeholder}
            aria-label="Search lessons, problems, and topics"
            aria-keyshortcuts="/"
            aria-expanded={typeaheadOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            {...(activeOptionId ? { 'aria-activedescendant': activeOptionId } : {})}
            className="studio-gallery-search__field"
          />
          {trimmed ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                onClearQuery();
                // This button unmounts with the query; keep the keyboard in the field.
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="studio-gallery-search__clear"
            >
              <XIcon className="size-5" aria-hidden />
            </button>
          ) : (
            <kbd className="studio-gallery-search__kbd" aria-hidden>
              /
            </kbd>
          )}
          {typeaheadOpen ? (
            <ul
              id={listId}
              role="listbox"
              className="studio-gallery-typeahead"
              data-testid="studio-gallery-typeahead"
            >
              {hits.map((hit, index) => (
                <li key={`${hit.kind}-${hit.id}`}>
                  {index === 0 || hits[index - 1]?.kind !== hit.kind ? (
                    <p className="studio-gallery-typeahead__group">{TYPEAHEAD_GROUP[hit.kind]}</p>
                  ) : null}
                  <button
                    tabIndex={0}
                    type="button"
                    role="option"
                    id={`${listId}-${index}`}
                    aria-selected={navigated && index === active}
                    className="studio-gallery-typeahead__hit"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => chooseHit(hit)}
                  >
                    <span className="studio-gallery-typeahead__title">
                      {hit.kind === 'recent' ? (
                        <HistoryIcon className="size-4 shrink-0" aria-hidden />
                      ) : (
                        <KindMark kind={catalog.getItem(hit.id)?.kind} />
                      )}
                      <span className="studio-gallery-typeahead__title-text">{hit.title}</span>
                    </span>
                    <span className="studio-gallery-typeahead__meta" title={hit.detail}>
                      {hit.detail}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="studio-gallery-meta">
          {countLabel ? <span role="status">{countLabel}</span> : null}
          {trailing}
        </div>
      </div>
      {chips && chips.length > 0 ? (
        <div
          ref={chipsRef}
          className="studio-gallery-chips flex flex-wrap items-center gap-1"
          aria-label="Active filters"
        >
          <span className="rounded-full border border-edge/70 bg-panel2/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-ink3">
            {chips.length} active
          </span>
          {chips.map((chip, index) => (
            <button
              tabIndex={0}
              key={chip.id}
              type="button"
              className="studio-gallery-chip"
              onClick={(event) => {
                if (event.currentTarget === document.activeElement) {
                  clearedChip.current = { id: chip.id, index };
                }
                chip.onClear();
              }}
              aria-label={`Remove ${chip.label} filter`}
            >
              {chip.label}
              <XIcon className="h-3 w-3" aria-hidden />
            </button>
          ))}
          {chips.length >= 2 ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                if (onClearAllChips) {
                  onClearAllChips();
                } else {
                  for (const chip of chips) chip.onClear();
                }
                inputRef.current?.focus();
              }}
              className="rounded-full px-2 py-0.5 text-[11px] font-medium text-accent transition-colors hover:bg-panel2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
            >
              Clear all
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function trackIdForTopic(categoryId: string, fallback: TrackId | null): TrackId | null {
  const owner = getContentTracks().find((track) => track.categoryIds.includes(categoryId));
  return (owner?.id ?? getTrackById(categoryId)?.id ?? fallback) as TrackId | null;
}
