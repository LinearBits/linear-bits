/**
 * "Similar problems" — the per-problem related-question list.
 *
 * The index itself is built offline by scripts/build-similar-problems.mts from
 * signal the catalog already carries (pattern string, pattern cards, tags,
 * title/summary vocabulary, Memory Hub family, curriculum position, code-echo
 * clusters, solution data structures). This module is the read side: it resolves
 * the generated plugin ids against the live catalog and drops anything the
 * current catalog does not contain, so a trimmed or API-served catalog can never
 * produce a dead link.
 *
 * The generated map is loaded on first use so Similar / memory-room chunks do
 * not pay ~131KB at boot. Curriculum-adjacent fallback still works before the
 * chunk lands. When a trimmed live catalog excludes the generated targets,
 * adjacent public problems fill the remaining rows.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { getCatalogGeneration, getLiveCatalog } from './catalogStore';
import { GENERATED_SIMILAR_KIN_IDS } from './_generated/similarKin';
import type { Difficulty, Item } from './types';

type GeneratedNeighbour = {
  id: string;
  relation: SimilarRelation;
};

/** Which signal contributed most to a match. Vocabulary owned by the generator. */
export const SIMILAR_RELATIONS = ['pattern', 'technique', 'family', 'echo', 'curriculum'] as const;

export type SimilarRelation = (typeof SIMILAR_RELATIONS)[number];

/** Short, learner-facing reason shown next to each row. */
const RELATION_LABEL: Readonly<Record<SimilarRelation, string>> = {
  pattern: 'Same pattern',
  technique: 'Same technique',
  family: 'Same family',
  echo: 'Shared code shape',
  curriculum: 'Nearby in the path',
};

export interface SimilarProblem {
  /** Catalog item id — safe to pass to `openProblem`. */
  itemId: string;
  title: string;
  difficulty?: Difficulty;
  relation: SimilarRelation;
  relationLabel: string;
  /** Paywall state, carried so a row can say so before the click. */
  locked?: boolean;
  unlock?: Item['unlock'];
}

export function similarRelationLabel(relation: SimilarRelation): string {
  return RELATION_LABEL[relation];
}

// Keyed by a Map so a problem id that collides with an Object prototype member
// ("constructor", "toString") resolves to nothing rather than to a function.
interface SimilarProblemsState {
  neighboursById: Map<string, readonly GeneratedNeighbour[]> | null;
  loadPromise: Promise<boolean> | null;
  loadFailureReported: boolean;
  readonly readyListeners: Set<() => void>;
  indexGeneration: number;
  itemsByPluginId: Map<string, Item>;
}

const SIMILAR_PROBLEMS_TOKEN = createRuntimeToken<SimilarProblemsState>('content/similarProblems');

function similarStateFor(runtime: AppRuntime): SimilarProblemsState {
  return runtime.get(SIMILAR_PROBLEMS_TOKEN, () => ({
    neighboursById: null,
    loadPromise: null,
    loadFailureReported: false,
    readyListeners: new Set(),
    indexGeneration: -1,
    itemsByPluginId: new Map(),
  }));
}

function similarProblemsIndexReady(runtime: AppRuntime): boolean {
  return similarStateFor(runtime).neighboursById != null;
}

function subscribeIndexReady(runtime: AppRuntime, listener: () => void): () => void {
  const { readyListeners } = similarStateFor(runtime);
  readyListeners.add(listener);
  return () => readyListeners.delete(listener);
}

/**
 * Load the generated kinship map once per runtime. Safe to call from tests and hooks.
 * Resolves `true` once the map is loaded and `false` when the chunk failed, so a
 * caller can tell "no similar problems" from "could not look"; a failure is not
 * remembered, so the next call retries.
 */
export function ensureSimilarProblemsIndex(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<boolean> {
  const state = similarStateFor(runtime);
  if (state.neighboursById) return Promise.resolve(true);
  if (!state.loadPromise) {
    state.loadPromise = import('./_generated/similarProblems')
      .then((module) => {
        state.neighboursById = new Map(Object.entries(module.GENERATED_SIMILAR_PROBLEMS));
        // A retry can be started by any caller, so every mounted hook hears when it lands.
        for (const listener of state.readyListeners) listener();
        return true;
      })
      .catch((error: unknown) => {
        // Drop the memo so a later call retries a failed chunk load.
        state.loadPromise = null;
        // Resolving hides the failure from the unhandled-rejection beacon, so report it here.
        // Once per tab: every navigation retries, and each retry would spend the reporter's budget.
        if (!state.loadFailureReported) {
          state.loadFailureReported = true;
          reportCrash(error, { where: 'similar-problems-chunk' });
        }
        return false;
      });
  }
  return state.loadPromise;
}

const kinIds = new Set(GENERATED_SIMILAR_KIN_IDS);

/**
 * Whether the generated map gives this problem a neighbour beyond the
 * curriculum pager, answered from a small static list so a problem page can
 * decide on its Similar trigger without loading the map itself.
 */
export function hasGeneratedSimilarKin(item: {
  id: string;
  pluginId?: string | undefined;
}): boolean {
  return (item.pluginId != null && kinIds.has(item.pluginId)) || kinIds.has(item.id);
}

/**
 * pluginId → Item, rebuilt only when the catalog is swapped (static boot →
 * API catalog). Recomputing per render would be O(items) on every keystroke in
 * a studio that re-renders a lot.
 */
function buildPluginIndex(runtime: AppRuntime = currentAppRuntime()): Map<string, Item> {
  const map = new Map<string, Item>();
  for (const item of getLiveCatalog(runtime).items) {
    if (item.pluginId && !map.has(item.pluginId)) {
      map.set(item.pluginId, item);
    }
  }
  return map;
}

function pluginIndex(runtime: AppRuntime = currentAppRuntime()): Map<string, Item> {
  const state = similarStateFor(runtime);
  const generation = getCatalogGeneration(runtime);
  if (generation !== state.indexGeneration) {
    state.indexGeneration = generation;
    state.itemsByPluginId = buildPluginIndex(runtime);
  }
  return state.itemsByPluginId;
}

function resolveItem(
  pluginId: string,
  runtime: AppRuntime = currentAppRuntime(),
): Item | undefined {
  return pluginIndex(runtime).get(pluginId) ?? getLiveCatalog(runtime).getItem(pluginId);
}

/**
 * Neighbours of a problem, already resolved to catalog items.
 *
 * Accepts either a catalog item id or a plugin id — the generated index is keyed
 * by plugin id, but callers on the problem surface hold an `Item` whose id may
 * differ (merged/aliased imports).
 *
 * Before the generated chunk loads this still returns curriculum-adjacent
 * neighbours (and kicks off the load). Call {@link useSimilarProblems} from
 * React so the list refreshes when the map arrives.
 */
export function similarProblemsFor(
  item: { id: string; pluginId?: string | undefined },
  limit = 4,
  runtime: AppRuntime = currentAppRuntime(),
): SimilarProblem[] {
  const liveCatalog = getLiveCatalog(runtime);
  const neighboursById = similarStateFor(runtime).neighboursById;
  if (!neighboursById) {
    void ensureSimilarProblemsIndex(runtime);
  }
  const entries =
    (item.pluginId ? neighboursById?.get(item.pluginId) : undefined) ??
    neighboursById?.get(item.id);
  const source =
    liveCatalog.getItem(item.id) ??
    (item.pluginId ? resolveItem(item.pluginId, runtime) : undefined);
  const sourceId = source?.id ?? item.id;
  const out: SimilarProblem[] = [];

  const append = (target: Item | undefined, relation: SimilarRelation) => {
    if (out.length >= limit) return;
    // A neighbour absent from the live catalog is skipped rather than rendered
    // dead: the API catalog can ship a subset of the bundled plugin corpus.
    if (!target || target.id === sourceId) return;
    if (out.some((existing) => existing.itemId === target.id)) return;
    out.push({
      itemId: target.id,
      title: target.title,
      ...(target.difficulty ? { difficulty: target.difficulty } : {}),
      relation,
      relationLabel: RELATION_LABEL[relation],
      ...(target.locked
        ? { locked: true, ...(target.unlock ? { unlock: target.unlock } : {}) }
        : {}),
    });
  };

  for (const entry of entries ?? []) {
    if (out.length >= limit) break;
    append(resolveItem(entry.id, runtime), entry.relation);
  }

  if (source && out.length < limit) {
    const adjacent = liveCatalog.adjacent(source.id);
    append(adjacent.prev, 'curriculum');
    append(adjacent.next, 'curriculum');
  }

  return out;
}

/**
 * Same list as {@link similarProblemsFor}, refreshed when the generated map
 * lands (including a retry after a failed chunk load) so the first paint is not
 * stuck empty.
 */
export function useSimilarProblems(
  item: { id: string; pluginId?: string | undefined },
  limit = 4,
): SimilarProblem[] {
  const runtime = useAppRuntime();
  const ready = useSyncExternalStore(
    (listener) => subscribeIndexReady(runtime, listener),
    () => similarProblemsIndexReady(runtime),
    () => similarProblemsIndexReady(runtime),
  );
  const generation = getCatalogGeneration(runtime);

  return useMemo(
    () => similarProblemsFor(item, limit, runtime),
    // item identity + generation + ready: the map and catalog both change the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass a fresh item object.
    [item.id, item.pluginId, limit, generation, ready, runtime],
  );
}
