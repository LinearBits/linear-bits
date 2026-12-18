import { useEffect, useRef, useState } from 'react';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import {
  parseStudioGalleryProblemId,
  subscribeStudioGalleryHash,
} from '@/lib/navigation/studioGalleryRoute';
import { flagshipSheetById } from '@/content/flagshipSheets';
import { isProOnlyProblem } from '@/content/catalogLock';
import { getCategoryById, getTrackById, type TrackId } from '@/content/taxonomy';
import type { Item } from '@/content/types';
import type { StudyList } from '@/store/persistence/studyLists';
import type { LearningItemState } from '@/store/study';
import {
  libraryGameStage,
  type LibraryGameProgress,
  type LibraryGameStage,
} from '@/store/study/libraryGames';
import {
  GALLERY_KIND_FACETS,
  GALLERY_STATUS_FACETS,
  galleryCompanyLabel,
  galleryGameLabel,
  type GalleryFacets,
} from '@/store/study/studioGalleryFacets';
import {
  libraryViewForScope,
  readGalleryBlindMode,
  readGalleryViewMode,
  readLibraryViewState,
  type GalleryViewMode,
  type LibraryViewState,
} from '@/store/study/studioGalleryPrefs';
import type { LibraryActiveChip } from './StudioGalleryChrome';

export function useStudioGalleryProblemId(): string | undefined {
  const [problemId, setProblemId] = useState(() =>
    typeof location === 'undefined'
      ? undefined
      : parseStudioGalleryProblemId(location.hash, location.pathname),
  );
  useEffect(() => subscribeStudioGalleryHash(setProblemId), []);
  return problemId;
}

export function restoreLibraryViewWithUrl(scope: string): {
  view: LibraryViewState;
  returning: boolean;
} {
  const saved = readLibraryViewState();
  const view = libraryViewForScope(saved, scope);
  if (typeof location !== 'undefined' && location.search) {
    const sp = new URLSearchParams(location.search);
    const urlSheet = sp.get('sheet');
    const urlList = sp.get('list');
    const urlCompany = sp.get('company');
    const urlPattern = sp.get('pattern');
    const urlDiff = sp.get('diff');
    const urlAccess = sp.get('access');
    const urlStatus = sp.get('status');
    const urlQ = sp.get('q');
    if (
      urlSheet ||
      urlList ||
      urlCompany ||
      urlPattern ||
      urlDiff ||
      urlAccess ||
      urlStatus ||
      urlQ
    ) {
      return {
        returning: false,
        view: {
          ...view,
          query: urlQ ?? view.query,
          facets: {
            ...view.facets,
            ...(urlSheet ? { sheet: urlSheet } : {}),
            ...(urlList ? { listId: urlList } : {}),
            ...(urlCompany ? { company: urlCompany } : {}),
            ...(urlPattern ? { pattern: urlPattern } : {}),
            ...(urlDiff === 'Easy' || urlDiff === 'Medium' || urlDiff === 'Hard'
              ? { difficulty: urlDiff }
              : {}),
            ...(urlAccess === 'free' || urlAccess === 'pro' ? { access: urlAccess } : {}),
            ...(urlStatus === 'todo' || urlStatus === 'attempted' || urlStatus === 'solved'
              ? { status: urlStatus }
              : {}),
          },
        },
      };
    }
  }
  return { view, returning: view === saved };
}

export function readInitialLibraryViewMode(): GalleryViewMode {
  if (
    typeof location !== 'undefined' &&
    new URLSearchParams(location.search).get('view') === 'grouped'
  ) {
    return 'grouped';
  }
  return readGalleryViewMode();
}

export function readInitialLibraryBlindMode(): boolean {
  if (
    typeof location !== 'undefined' &&
    new URLSearchParams(location.search).get('blind') === '1'
  ) {
    return true;
  }
  return readGalleryBlindMode();
}

export function useLibraryUrlSync(
  facets: GalleryFacets,
  viewMode: GalleryViewMode,
  blindMode: boolean,
  deferredQuery: string,
): void {
  const urlSyncReady = useRef(false);
  useEffect(() => {
    if (typeof location === 'undefined') return;
    if (!urlSyncReady.current) {
      urlSyncReady.current = true;
      return;
    }
    const sp = new URLSearchParams(location.search);
    const setOrDel = (k: string, v: string | null | undefined) => {
      if (v) sp.set(k, v);
      else sp.delete(k);
    };
    setOrDel('sheet', facets.sheet);
    setOrDel('list', facets.listId);
    setOrDel('company', facets.company);
    setOrDel('pattern', facets.pattern);
    setOrDel('diff', facets.difficulty);
    setOrDel('status', facets.status !== 'all' ? facets.status : null);
    setOrDel('access', facets.access && facets.access !== 'all' ? facets.access : null);
    setOrDel('view', viewMode === 'grouped' ? 'grouped' : null);
    setOrDel('blind', blindMode ? '1' : null);
    setOrDel('q', deferredQuery.trim() || null);
    const nextSearch = sp.toString() ? `?${sp.toString()}` : '';
    if (nextSearch !== location.search) {
      replaceAppUrl(`${location.pathname}${nextSearch}${location.hash}`);
    }
  }, [blindMode, deferredQuery, facets, viewMode]);
}

export function buildLibraryActiveChips({
  facets,
  activeFacets,
  activeStudyList,
  query,
  activeTrackId,
  activeCategoryId,
  setFacets,
  setQuery,
  enterBrowse,
}: {
  facets: GalleryFacets;
  activeFacets: GalleryFacets;
  activeStudyList: StudyList | null;
  query: string;
  activeTrackId: TrackId | null;
  activeCategoryId: string | null;
  setFacets: (updater: (current: GalleryFacets) => GalleryFacets) => void;
  setQuery: (next: string) => void;
  enterBrowse: (trackId?: TrackId | null, categoryId?: string | null) => void;
}): LibraryActiveChip[] {
  const chips: LibraryActiveChip[] = [];
  if (facets.status !== 'all') {
    chips.push({
      id: 'status',
      label:
        GALLERY_STATUS_FACETS.find((entry) => entry.id === facets.status)?.label ?? facets.status,
      onClear: () => setFacets((current) => ({ ...current, status: 'all' })),
    });
  }
  if (facets.difficulty) {
    chips.push({
      id: 'difficulty',
      label: facets.difficulty,
      onClear: () => setFacets((current) => ({ ...current, difficulty: null })),
    });
  }
  if (activeFacets.game !== 'all') {
    chips.push({
      id: 'game',
      label: `Game: ${galleryGameLabel(activeFacets.game)}`,
      onClear: () => setFacets((current) => ({ ...current, game: 'all' })),
    });
  }
  if (facets.company) {
    chips.push({
      id: 'company',
      label: galleryCompanyLabel(facets.company),
      onClear: () => setFacets((current) => ({ ...current, company: null })),
    });
  }
  if (facets.pattern) {
    chips.push({
      id: 'pattern',
      label: `Pattern: ${facets.pattern}`,
      onClear: () => setFacets((current) => ({ ...current, pattern: null })),
    });
  }
  if (facets.sheet) {
    chips.push({
      id: 'sheet',
      label: flagshipSheetById(facets.sheet)?.label ?? facets.sheet,
      onClear: () => setFacets((current) => ({ ...current, sheet: null })),
    });
  }
  if (activeStudyList) {
    chips.push({
      id: 'list',
      label: `List: ${activeStudyList.title}`,
      onClear: () => setFacets((current) => ({ ...current, listId: null })),
    });
  }
  if (facets.access === 'free' || facets.access === 'pro') {
    chips.push({
      id: 'access',
      label: facets.access === 'free' ? 'Free to practice' : 'Pro problems',
      onClear: () => setFacets((current) => ({ ...current, access: 'all' })),
    });
  }
  if (facets.tag) {
    chips.push({
      id: 'tag',
      label: `#${facets.tag}`,
      onClear: () => setFacets((current) => ({ ...current, tag: null })),
    });
  }
  if (facets.kind !== 'problem') {
    chips.push({
      id: 'kind',
      label:
        facets.kind === 'all'
          ? 'All types'
          : (GALLERY_KIND_FACETS.find((entry) => entry.id === facets.kind)?.label ?? facets.kind),
      onClear: () => setFacets((current) => ({ ...current, kind: 'problem' })),
    });
  }
  if (activeFacets.saved) {
    chips.push({
      id: 'saved',
      label: 'Saved',
      onClear: () => setFacets((current) => ({ ...current, saved: false })),
    });
  }
  if (query.trim()) {
    chips.push({ id: 'query', label: `“${query.trim()}”`, onClear: () => setQuery('') });
  }
  if (activeTrackId) {
    chips.push({
      id: 'course',
      label: getTrackById(activeTrackId)?.title ?? activeTrackId,
      onClear: () => enterBrowse(),
    });
  }
  if (activeCategoryId) {
    chips.push({
      id: 'topic',
      label: getCategoryById(activeCategoryId)?.title ?? activeCategoryId,
      onClear: () => enterBrowse(activeTrackId, null),
    });
  }
  return chips;
}

export function buildLibraryMarks({
  allItems,
  learningStateFor,
  gameProgressFor,
  savedIds,
  activeStudyList,
  activeTag,
  learnerTagsByItem,
}: {
  allItems: readonly Item[];
  learningStateFor: (item: Item) => LearningItemState;
  gameProgressFor: (item: Item) => LibraryGameProgress | null;
  savedIds: readonly string[];
  activeStudyList: StudyList | null;
  activeTag: string | null | undefined;
  learnerTagsByItem: Readonly<Record<string, readonly string[]>>;
}) {
  const attemptedIds = new Set<string>();
  const solvedIds = new Set<string>();
  const freeIds = new Set<string>();
  const gameStages = new Map<string, LibraryGameStage>();
  for (const item of allItems) {
    const state = learningStateFor(item);
    if (state.completed || state.mastered) solvedIds.add(item.id);
    else if (state.attempted || state.status === 'in-progress') attemptedIds.add(item.id);
    if (!isProOnlyProblem(item)) freeIds.add(item.id);
    const progress = gameProgressFor(item);
    if (progress && progress.total > 0) gameStages.set(item.id, libraryGameStage(progress));
  }
  const listItemIds = activeStudyList ? new Set(activeStudyList.itemIds) : undefined;
  const tagItemIds = activeTag
    ? new Set(
        Object.entries(learnerTagsByItem)
          .filter(([, tags]) => tags.includes(activeTag))
          .map(([id]) => id),
      )
    : undefined;
  return {
    attemptedIds,
    solvedIds,
    savedIds: new Set(savedIds),
    freeIds,
    ...(listItemIds ? { listItemIds } : {}),
    ...(tagItemIds ? { tagItemIds } : {}),
    gameStages,
  };
}
