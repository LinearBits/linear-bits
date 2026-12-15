import { useCallback } from 'react';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { getLiveCatalog } from '@/content/catalogStore';
import {
  readGalleryPagerSession,
  recordGalleryPagerSession,
  type GalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { useWorkspaceNavigation } from '@/store/workspace';
import { usePlan } from './PlanContext';

/**
 * A Practice set as the pager's scope.
 *
 * Opening a problem from a plan — its table, the tray, Start run, Shuffle —
 * records the set as the active pager session, so the studio pager, the
 * sidebar list, ←/→ and the memory-room and replay dialogs step through that
 * set and nothing else. The same session slot the Library uses, so whichever
 * list the learner opened from last owns paging.
 */
export interface PracticeScopeInput {
  planId: string;
  title: string;
  itemIds: readonly string[];
  shuffled?: boolean | undefined;
  todoOnly?: boolean | undefined;
}

/**
 * Plan ids as catalog ids, in order, once each. Plans can hold legacy aliases
 * while `openProblem` lands on the catalog id, and every "is the open problem
 * in this set" check compares against the open id.
 */
function canonicalPracticeIds(ids: readonly string[]): string[] {
  const catalog = getLiveCatalog();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    const canonical = catalog.getItem(id)?.id ?? canonicalItemId(id);
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    out.push(canonical);
  }
  return out;
}

export function recordPracticePagerScope(input: PracticeScopeInput): void {
  recordGalleryPagerSession({
    source: 'practice',
    planId: input.planId,
    itemIds: canonicalPracticeIds(input.itemIds),
    filterDescription: input.title,
    scope: null,
    shuffled: input.shuffled,
    todoOnly: input.todoOnly,
  });
}

/** The active practice session, when it belongs to `planId`. */
export function practiceSessionFor(
  planId: string | null | undefined,
  session: GalleryPagerSession | null = readGalleryPagerSession(),
): GalleryPagerSession | null {
  if (!planId || session?.source !== 'practice' || session.planId !== planId) return null;
  return session;
}

function sameMembers(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

/**
 * Re-record a plan's scope while keeping the learner's choices: a shuffled pass
 * keeps its order as long as the membership is the same set, and "Skip done"
 * stays on. Otherwise the plan's current order wins — a reordered plan walks
 * in its new order, an edited one starts over.
 */
export function refreshPracticePagerScope(input: PracticeScopeInput): void {
  const current = practiceSessionFor(input.planId);
  const itemIds = canonicalPracticeIds(input.itemIds);
  const keepShuffle =
    current?.shuffled === true && input.shuffled !== false && sameMembers(current.itemIds, itemIds);
  recordPracticePagerScope({
    ...input,
    itemIds: keepShuffle ? current.itemIds : itemIds,
    shuffled: keepShuffle ? true : input.shuffled,
    todoOnly: input.todoOnly ?? current?.todoOnly,
  });
}

/** Fisher–Yates over a copy; `random` is injectable so tests can pin it. */
export function shufflePracticeOrder(
  ids: readonly string[],
  random: () => number = Math.random,
): string[] {
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const held = out[i]!;
    out[i] = out[j]!;
    out[j] = held;
  }
  return out;
}

/** Toggle "To do only" on the active practice session. */
export function setPracticeTodoOnly(todoOnly: boolean): void {
  const session = readGalleryPagerSession();
  if (session?.source !== 'practice' || !session.planId) return;
  recordPracticePagerScope({
    planId: session.planId,
    title: session.filterDescription ?? '',
    itemIds: session.itemIds,
    shuffled: session.shuffled,
    todoOnly,
  });
}

/**
 * Shuffle the active practice session, or put it back in `planOrder`. The
 * open problem stays where it is in the plan; only the walk around it moves.
 */
export function setPracticeShuffled(
  shuffled: boolean,
  planOrder: readonly string[],
  random?: () => number,
): void {
  const session = readGalleryPagerSession();
  if (session?.source !== 'practice' || !session.planId) return;
  // A set whose members all left the plan has no plan order to return to.
  const order = planOrder.length > 0 ? planOrder : session.itemIds;
  recordPracticePagerScope({
    planId: session.planId,
    title: session.filterDescription ?? '',
    itemIds: shuffled ? shufflePracticeOrder(order, random) : order,
    shuffled,
    todoOnly: session.todoOnly,
  });
}

/**
 * Open a problem as part of the loaded plan: record the set as the pager's
 * scope, then open. Every Practice surface opens through this so no entry
 * point drops the learner back into whole-catalog paging.
 */
export function usePracticeProblemOpener(): (itemId: string, options?: { stage?: string }) => void {
  const { activePlan, itemIds } = usePlan();
  const { openProblem } = useWorkspaceNavigation();
  return useCallback(
    (itemId: string, options?: { stage?: string }) => {
      if (activePlan && itemIds.includes(itemId)) {
        refreshPracticePagerScope({ planId: activePlan.id, title: activePlan.title, itemIds });
      }
      if (options) openProblem(itemId, options);
      else openProblem(itemId);
    },
    [activePlan, itemIds, openProblem],
  );
}
