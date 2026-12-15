import { useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '@/content/types';
import { useLiveCatalog } from '@/content/catalogStore';
import { readCurrentPage, replaceAppUrl, subscribeAppUrl } from '@/lib/navigation/appRoute';
import { searchWithParams } from '@/lib/navigation/overlayRoute';
import { useBookmarks } from '@/store/persistence/bookmarks';
import { SCRATCH_PAD_ITEM_ID, useProblemNotes } from '@/store/persistence/notes';
import {
  collectTagCatalog,
  itemTagsOf,
  problemTagNeedle,
  useProblemTags,
} from '@/store/persistence/problemTags';

export interface MarkRow {
  readonly item: Item;
  readonly saved: boolean;
  readonly tags: readonly string[];
  readonly hasNote: boolean;
  readonly topic?: string;
  /** Higher = marked more recently (see the sort comment below). */
  readonly recency: number;
}

/** 'all' shows every tagged problem; '#<tag>' narrows to one tag. */
type MarkFilter = string;
type MarkSort = 'recent' | 'title';
type MarksView = { query: string; filter: MarkFilter; sort: MarkSort };

export interface ScratchMarks {
  /** Every catalog-resolved bookmark or tagged problem, unfiltered. */
  readonly rows: readonly MarkRow[];
  readonly query: string;
  readonly setQuery: (query: string) => void;
  readonly filter: MarkFilter;
  readonly setFilter: (filter: MarkFilter) => void;
  readonly sort: MarkSort;
  readonly setSort: (sort: MarkSort) => void;
  /** Bookmarks the live search keeps, sorted. */
  readonly bookmarkRows: readonly MarkRow[];
  /** Tagged problems the live search and the tag filter keep, sorted. */
  readonly tagRows: readonly MarkRow[];
  /** Tag chips with the rows clicking each would show; the active tag always stays. */
  readonly tagChips: readonly { readonly tag: string; readonly count: number }[];
  /** Resolvable bookmarks — what the Bookmarks view lists with no search. */
  readonly savedTotal: number;
  /** Distinct tags on resolvable problems — the chips the Tags view can show. */
  readonly tagTotal: number;
}

/** `?q=&tag=&sort=title` — the marks view a refresh or shared link restores. */
function readMarksUrl(search = typeof location === 'undefined' ? '' : location.search): MarksView {
  const params = new URLSearchParams(search);
  const tag = params.get('tag')?.trim();
  return {
    query: params.get('q') ?? '',
    filter: tag ? `#${tag}` : 'all',
    sort: params.get('sort') === 'title' ? 'title' : 'recent',
  };
}

function sameMarksView(a: MarksView, b: MarksView): boolean {
  return a.query === b.query && a.filter === b.filter && a.sort === b.sort;
}

export function markTitle(item: Item): string {
  return item.title ?? item.id;
}

function sortMarkRows(list: readonly MarkRow[], sort: MarkSort): MarkRow[] {
  const copy = [...list];
  if (sort === 'title') {
    copy.sort((a, b) => markTitle(a.item).localeCompare(markTitle(b.item)));
    return copy;
  }
  copy.sort((a, b) => b.recency - a.recency || markTitle(a.item).localeCompare(markTitle(b.item)));
  return copy;
}

function countTags(list: readonly MarkRow[]): Map<string, number> {
  const byTag = new Map<string, number>();
  for (const row of list) {
    for (const tag of row.tags) byTag.set(tag, (byTag.get(tag) ?? 0) + 1);
  }
  return byTag;
}

/**
 * Bookmarks and learner tags, resolved against the catalog, with the one search,
 * tag filter, and sort both views share. `syncUrl` keeps that view in the
 * address bar — only the Scratch page owns its URL; Quick Scratch sits over
 * whatever page is behind it.
 */
export function useScratchMarks(syncUrl: boolean): ScratchMarks {
  const catalog = useLiveCatalog();
  const { itemIds } = useBookmarks();
  const tagsData = useProblemTags();
  // Narrow on purpose: the scratch note autosaves per keystroke, and a
  // whole-store notes read re-rendered every view on each one.
  const notes = useProblemNotes();
  const [initial] = useState(() =>
    syncUrl ? readMarksUrl() : { query: '', filter: 'all', sort: 'recent' as MarkSort },
  );
  const [query, setQuery] = useState(initial.query);
  const [filter, setFilter] = useState<MarkFilter>(initial.filter);
  const [sort, setSort] = useState<MarkSort>(initial.sort);
  const observedUrl = useRef(initial);
  const pendingWrite = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!syncUrl) return;
    const readLocation = (newEntry: boolean) => {
      if (readCurrentPage() !== 'scratch') {
        window.clearTimeout(pendingWrite.current);
        return;
      }
      const next = readMarksUrl();
      if (!newEntry && sameMarksView(next, observedUrl.current)) return;
      window.clearTimeout(pendingWrite.current);
      observedUrl.current = next;
      setQuery(next.query);
      setFilter(next.filter);
      setSort(next.sort);
    };
    const onPopState = () => readLocation(true);
    const unsubscribe = subscribeAppUrl((write) => readLocation(write === 'push'));
    window.addEventListener('popstate', onPopState);
    readLocation(false);
    return () => {
      unsubscribe();
      window.removeEventListener('popstate', onPopState);
    };
  }, [syncUrl]);

  useEffect(() => {
    if (!syncUrl || readCurrentPage() !== 'scratch') return;
    const currentUrl = readMarksUrl();
    if (sameMarksView(currentUrl, { query, filter, sort })) return;
    // Typing replaces on a short delay so each keystroke is not an app-wide URL emit.
    const timer = window.setTimeout(() => {
      if (readCurrentPage() !== 'scratch' || !sameMarksView(currentUrl, readMarksUrl())) return;
      const search = searchWithParams(location.search, {
        q: query.trim() ? query : null,
        tag: filter.startsWith('#') ? filter.slice(1) : null,
        sort: sort === 'title' ? 'title' : null,
      });
      observedUrl.current = readMarksUrl(search);
      replaceAppUrl(`${location.pathname}${search}${location.hash}`);
    }, 250);
    pendingWrite.current = timer;
    return () => window.clearTimeout(timer);
  }, [syncUrl, query, filter, sort]);

  const tagCatalog = useMemo(() => collectTagCatalog(tagsData), [tagsData]);

  const rows = useMemo((): MarkRow[] => {
    const savedIndex = new Map(itemIds.map((id, index) => [id, index]));
    const ids = new Set(itemIds);
    for (const [itemId, itemTags] of Object.entries(tagsData.items)) {
      if (itemTags.length > 0) ids.add(itemId);
    }
    const list: MarkRow[] = [];
    for (const id of ids) {
      // A mark can outlive its catalog item; an unresolvable id cannot render a
      // row worth opening.
      const item = catalog.getItem(id);
      if (!item) continue;
      const topicTitle = catalog.breadcrumb(id).topic?.title;
      // "Recent" is approximate by design: bookmarks append on save (so a
      // higher index = a newer save, ranked above everything), and tagged-only
      // rows fall back to their note's timestamp. Never rendered as a date.
      const bookmarkAt = savedIndex.get(id);
      const noteAt = id === SCRATCH_PAD_ITEM_ID ? 0 : (notes[id]?.updatedAt ?? 0);
      list.push({
        item,
        saved: bookmarkAt !== undefined,
        tags: itemTagsOf(tagsData, id),
        // An archived note is hidden from the Notes view this badge jumps to.
        hasNote:
          (notes[id]?.body.trim().length ?? 0) > 0 &&
          notes[id]?.archivedAt === undefined &&
          id !== SCRATCH_PAD_ITEM_ID,
        ...(topicTitle ? { topic: topicTitle } : {}),
        recency: bookmarkAt !== undefined ? Number.MAX_SAFE_INTEGER / 2 + bookmarkAt : noteAt,
      });
    }
    return list.sort((a, b) => markTitle(a.item).localeCompare(markTitle(b.item)));
  }, [catalog, itemIds, tagsData, notes]);

  // Chips count the ROWS clicking them would show — after the catalog resolve
  // AND the live search — not the raw stores: a chip advertising more rows than
  // clicking it reveals reads as broken.
  const needle = query.trim().toLowerCase();
  const tagNeedle = problemTagNeedle(query);
  const queryRows = useMemo(
    () =>
      needle && tagNeedle
        ? rows.filter(
            (row) =>
              markTitle(row.item).toLowerCase().includes(needle) ||
              row.tags.some((tag) => tag.includes(tagNeedle)),
          )
        : rows,
    [rows, needle, tagNeedle],
  );
  const rowTagCounts = useMemo(() => countTags(queryRows), [queryRows]);
  const fullTagCounts = useMemo(() => countTags(rows), [rows]);

  // Untagging the last row of the active tag would leave an invisible stuck
  // filter (its chip stops rendering). A merely search-narrowed count of zero
  // keeps the filter — the active tag's chip stays visible below. A tag the
  // rows have not shown yet (tags or catalog still loading for a restored
  // `?tag=`) is kept until it has been seen and then gone.
  const seenFilterTag = useRef<string | null>(null);
  useEffect(() => {
    if (!filter.startsWith('#')) return;
    const present = (fullTagCounts.get(filter.slice(1)) ?? 0) > 0;
    if (present) seenFilterTag.current = filter;
    else if (seenFilterTag.current === filter) setFilter('all');
  }, [filter, fullTagCounts]);

  const bookmarkRows = useMemo(
    () =>
      sortMarkRows(
        queryRows.filter((row) => row.saved),
        sort,
      ),
    [queryRows, sort],
  );
  const tagRows = useMemo(() => {
    const tagged = queryRows.filter((row) =>
      filter.startsWith('#') ? row.tags.includes(filter.slice(1)) : row.tags.length > 0,
    );
    return sortMarkRows(tagged, sort);
  }, [queryRows, filter, sort]);
  const tagChips = useMemo(() => {
    const chips = tagCatalog
      .filter(({ tag }) => (rowTagCounts.get(tag) ?? 0) > 0 || filter === `#${tag}`)
      .map(({ tag }) => ({ tag, count: rowTagCounts.get(tag) ?? 0 }));
    // The active filter always has a chip to clear it, even for a tag that is
    // not (or not yet) in the learner's tags.
    const active = filter.startsWith('#') ? filter.slice(1) : null;
    if (active && !chips.some((chip) => chip.tag === active)) chips.push({ tag: active, count: 0 });
    return chips;
  }, [tagCatalog, rowTagCounts, filter]);
  const savedTotal = useMemo(() => rows.filter((row) => row.saved).length, [rows]);

  return useMemo(
    () => ({
      rows,
      query,
      setQuery,
      filter,
      setFilter,
      sort,
      setSort,
      bookmarkRows,
      tagRows,
      tagChips,
      savedTotal,
      tagTotal: fullTagCounts.size,
    }),
    [rows, query, filter, sort, bookmarkRows, tagRows, tagChips, savedTotal, fullTagCounts],
  );
}
