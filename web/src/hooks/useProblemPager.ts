import { useCallback, useEffect, useMemo } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import { useCatalog } from '@/content/catalogLive';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { isDojoDialogOpen } from '@/store/dojo/dojoDialogStore';
import { stepPlanRunTo } from '@/store/study/planRunSignal';
import { useWorkspaceNavigation } from '@/store/workspace';
import { courseReadingItems, pagerItemsForItem, usePagerScopeDeps } from '@/store/study/pagerItems';
import { carryCurrentStage } from '@/store/study/studioStageCarry';
import { recordBookTurn } from '@/store/study/bookTurnStore';
import { syncGallerySessionItemStep } from '@/store/study/galleryPagerSession';

export type PagerNeighbors = {
  prev?: Item;
  next?: Item;
  first?: Item;
  last?: Item;
  index?: number;
  total: number;
  kind: 'problem' | 'lesson' | 'curriculum';
};

function scopedBrowseNeighbors(items: readonly Item[], itemId: string): PagerNeighbors | null {
  const index = items.findIndex((item) => item.id === itemId);
  if (index < 0) return null;

  const item = items[index]!;
  return {
    ...(index > 0 ? { prev: items[index - 1], first: items[0] } : {}),
    ...(index < items.length - 1 ? { next: items[index + 1], last: items[items.length - 1] } : {}),
    index: index + 1,
    total: items.length,
    kind: item.pluginId ? 'problem' : 'lesson',
  };
}

/** Course-local reading order — matches LessonSurface micro-coding prev/next. */
function courseReadingNeighbors(catalog: Catalog, itemId: string): PagerNeighbors | null {
  const readings = courseReadingItems(catalog, itemId);
  return readings ? scopedBrowseNeighbors(readings, itemId) : null;
}

/** Resolve top-bar pager neighbors: problems first, then course lessons, then curriculum. */
export function resolveStudioPagerNeighbors(
  catalog: Catalog,
  itemId: string | undefined,
  browseItems?: readonly Item[],
): PagerNeighbors | null {
  if (!itemId) return null;
  const browseNeighbors = browseItems ? scopedBrowseNeighbors(browseItems, itemId) : null;
  if (browseNeighbors) return browseNeighbors;

  const problem = catalog.adjacent(itemId);
  if (problem.index != null && problem.total > 0) {
    const problems = catalog.items.filter((entry) => entry.pluginId);
    return {
      ...problem,
      ...(problem.index > 1 ? { first: problems[0] } : {}),
      ...(problem.index < problem.total ? { last: problems[problems.length - 1] } : {}),
      kind: 'problem',
    };
  }

  const courseReadings = courseReadingNeighbors(catalog, itemId);
  if (courseReadings) return courseReadings;

  const curriculum = catalog.curriculumAdjacent(itemId);
  if (curriculum.index == null || curriculum.total <= 0) return null;
  const required = catalog.requiredItems;
  return {
    ...curriculum,
    ...(curriculum.index > 1 ? { first: required[0] } : {}),
    ...(curriculum.index < curriculum.total ? { last: required[required.length - 1] } : {}),
    kind: 'curriculum',
  };
}

export function openAdjacent(
  item: { id: string } | undefined,
  openProblem: (id: string, options?: { stage?: string; returnToLibrary?: boolean }) => void,
  direction?: 'prev' | 'next',
  runtime: AppRuntime = currentAppRuntime(),
) {
  if (!item) return;
  if (direction) recordBookTurn(direction, item.id);
  carryCurrentStage(runtime);
  // A running plan moves its own step; its runner opens the problem (or the
  // lock wall), so the runner bar never drifts from what is on screen.
  if (stepPlanRunTo(item.id, runtime)) return;
  // Studio surfaces remount hard on item id. Navigation used to sit in
  // `startTransition`, but after sign-in the learning hydrate floods urgent
  // store updates and those transitions never commit — the click appears dead.
  syncGallerySessionItemStep(item.id);
  openProblem(item.id);
}

export type StudioPagerDirection = 'prev' | 'next';

/**
 * A modal over the page (quiz sheet, doodle explainer, Game Dojo) and widgets
 * that rove with ← / → keep those keys: paging then swapped the problem out from
 * under an open dialog, and a quiz answered nothing yet lost its run.
 */
const PAGER_MODAL_SELECTOR = '[aria-modal="true"]';
const PAGER_COMPOSITE_SELECTOR =
  '[role="tablist"], [role="radiogroup"], [role="menu"], [role="menubar"], [role="listbox"], [role="slider"], [role="grid"], [role="tree"], [data-pager-keys-off]';

/** A focused wide code block (or other x-scroller) keeps ← / → for scrolling. */
function inHorizontalScroller(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth - el.clientWidth < 1) continue;
    const { overflowX } = getComputedStyle(el);
    if (overflowX === 'auto' || overflowX === 'scroll') return true;
  }
  return false;
}

function pagerDirectionForKey(key: string): StudioPagerDirection | null {
  if (key === 'ArrowLeft' || key === '[') return 'prev';
  if (key === 'ArrowRight' || key === ']') return 'next';
  return null;
}

export function unitLabel(kind: PagerNeighbors['kind']): string {
  return kind === 'problem' ? 'problem' : 'lesson';
}

/** ←/→ (and [ / ]) catalog navigation — mount from shell chrome so it survives panel hide. */
export function useProblemPagerNavigation(): {
  navigate: (direction: StudioPagerDirection) => boolean;
} {
  const runtime = useAppRuntime();
  const { activeItemId, activeTrackId, activeCategoryId, openProblem } = useWorkspaceNavigation();
  const { catalog } = useCatalog();
  const scopeDeps = usePagerScopeDeps();
  const pager = useMemo(
    () =>
      resolveStudioPagerNeighbors(
        catalog,
        activeItemId,
        pagerItemsForItem(catalog, activeItemId, activeTrackId, activeCategoryId, runtime),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, activeItemId, activeTrackId, activeCategoryId, runtime, ...scopeDeps],
  );
  const prev = pager?.prev;
  const next = pager?.next;

  // During a plan run the same keys step the run (see `openAdjacent`), so the
  // memory room and replay dialogs page through the plan instead of going dead.
  const navigate = useCallback(
    (direction: StudioPagerDirection) => {
      const target = direction === 'prev' ? prev : next;
      if (!target) return false;
      openAdjacent(target, openProblem, direction, runtime);
      return true;
    },
    [prev, next, openProblem, runtime],
  );

  return { navigate };
}

/** ←/→ (and [ / ]) catalog navigation — mount from shell chrome so it survives panel hide. */
export function useProblemPagerKeys(): void {
  const runtime = useAppRuntime();
  const { navigate } = useProblemPagerNavigation();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (isEditableTarget(e.target)) return;
      const direction = pagerDirectionForKey(e.key);
      if (!direction) return;
      // A held key would page through the catalog one problem per repeat.
      if (e.repeat) return;
      if (e.target instanceof Element && e.target.closest(PAGER_COMPOSITE_SELECTOR)) return;
      if (e.key.startsWith('Arrow') && inHorizontalScroller(e.target)) return;
      if (isDojoDialogOpen(runtime) || document.querySelector(PAGER_MODAL_SELECTOR)) return;
      if (navigate(direction)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, runtime]);
}

/** How far through the catalog this folio sits — used by the hairline ribbon. */
export function pagerFillPercent(index: number, total: number): number {
  if (!Number.isFinite(index) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, (index / total) * 100));
}
