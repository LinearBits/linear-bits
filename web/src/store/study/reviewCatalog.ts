import type { Catalog } from '@/content/catalog';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { memoizeByObject } from '@/lib/utils/pureMemo';
import type { SrsCard } from '@/store/persistence/srs';
import { mergeSrsCard } from '@/store/persistence/sync/mergeStrategies';

interface ReviewCatalogMemo {
  lastCards: Record<string, SrsCard> | null;
  lastCatalog: Catalog | null;
  lastCanonical: Record<string, SrsCard> | null;
  lastSchedulableInput: Record<string, SrsCard> | null;
  lastSchedulableCatalog: Catalog | null;
  lastSchedulable: Record<string, SrsCard> | null;
}

const REVIEW_CATALOG_TOKEN = createRuntimeToken<ReviewCatalogMemo>('store/study/reviewCatalog');

function memoOf(runtime: AppRuntime): ReviewCatalogMemo {
  return runtime.get(REVIEW_CATALOG_TOKEN, (rt) => {
    const memo: ReviewCatalogMemo = {
      lastCards: null,
      lastCatalog: null,
      lastCanonical: null,
      lastSchedulableInput: null,
      lastSchedulableCatalog: null,
      lastSchedulable: null,
    };
    rt.onAccountReset(() => {
      memo.lastCards = null;
      memo.lastCatalog = null;
      memo.lastCanonical = null;
      memo.lastSchedulableInput = null;
      memo.lastSchedulableCatalog = null;
      memo.lastSchedulable = null;
    });
    return memo;
  });
}

/** Drop deleted review ids and translate legacy plugin ids to current catalog item ids. */
export function canonicalSrsCards(
  cards: Record<string, SrsCard>,
  catalog: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): Record<string, SrsCard> {
  const memo = memoOf(runtime);
  if (memo.lastCanonical && cards === memo.lastCards && catalog === memo.lastCatalog) {
    return memo.lastCanonical;
  }
  const result = buildCanonicalSrsCards(cards, catalog);
  memo.lastCards = cards;
  memo.lastCatalog = catalog;
  memo.lastCanonical = result;
  return result;
}

/**
 * The cards a learner can actually be sent to.
 *
 * {@link canonicalSrsCards} keeps orphans on purpose — a card whose item left
 * the catalog holds review history that has to survive the item coming back.
 * That history must never be *scheduled*: counted as due, queued, forecast, or
 * opened. Everything answering "what is due" reads through here, or the badge
 * never reaches zero and the button under it opens a studio for an item that
 * does not exist.
 */
export function schedulableSrsCards(
  cards: Record<string, SrsCard>,
  catalog: Catalog,
  runtime: AppRuntime = currentAppRuntime(),
): Record<string, SrsCard> {
  const canonical = canonicalSrsCards(cards, catalog, runtime);
  if (runtime) {
    const memo = memoOf(runtime);
    if (
      memo.lastSchedulable &&
      canonical === memo.lastSchedulableInput &&
      catalog === memo.lastSchedulableCatalog
    ) {
      return memo.lastSchedulable;
    }
  }
  const out: Record<string, SrsCard> = {};
  // Canonicalization has already mapped legacy plugin ids onto item ids, so a
  // key the catalog cannot resolve names nothing that exists.
  for (const [id, card] of Object.entries(canonical)) {
    if (catalog.getItem(id)) out[id] = card;
  }
  if (runtime) {
    const memo = memoOf(runtime);
    memo.lastSchedulableInput = canonical;
    memo.lastSchedulableCatalog = catalog;
    memo.lastSchedulable = out;
  }
  return out;
}

const getPluginItems = memoizeByObject(
  (catalog: Catalog): Map<string, Catalog['items'][number]> => {
    const map = new Map<string, Catalog['items'][number]>();
    for (const item of catalog.items) {
      if (item.pluginId) map.set(item.pluginId, item);
    }
    return map;
  },
);

function buildCanonicalSrsCards(
  cards: Record<string, SrsCard>,
  catalog: Catalog,
): Record<string, SrsCard> {
  const pluginItems = getPluginItems(catalog);
  const canonical: Record<string, SrsCard> = {};

  for (const [savedId, card] of Object.entries(cards)) {
    // Retired Memory House loci: their rows came only from the removed
    // memory-attempt endpoint, and the server refuses to write them back.
    if (savedId.startsWith('memory-house:') || card.problemId.startsWith('memory-house:')) {
      continue;
    }
    const item = catalog.getItem(savedId) ?? pluginItems.get(savedId);
    if (!item) {
      // Keep orphaned cards when catalog churn removes an item — dropping them
      // erased review history and due dates until the item returned.
      const existing = canonical[savedId];
      canonical[savedId] = existing
        ? { ...mergeSrsCard(existing, card), problemId: savedId }
        : { ...card, problemId: savedId };
      continue;
    }
    const next = { ...card, problemId: item.id };
    const existing = canonical[item.id];
    canonical[item.id] = existing ? { ...mergeSrsCard(existing, next), problemId: item.id } : next;
  }
  return canonical;
}
