import type { Catalog } from '@/content/catalog';
import type { SrsCard } from '@/store/persistence/srs';
import { mergeSrsCard } from '@/store/persistence/sync/mergeStrategies';

// One-entry memo: useReviewQueue + useDueCount both call with the same
// (cards, catalog) pair on every minute tick, and each call walked the whole
// catalog to rebuild the plugin-id map.
let lastCards: Record<string, SrsCard> | null = null;
let lastCatalog: Catalog | null = null;
let lastCanonical: Record<string, SrsCard> | null = null;

/** Drop deleted review ids and translate legacy plugin ids to current catalog item ids. */
export function canonicalSrsCards(
  cards: Record<string, SrsCard>,
  catalog: Catalog,
): Record<string, SrsCard> {
  if (lastCanonical && cards === lastCards && catalog === lastCatalog) return lastCanonical;
  const result = buildCanonicalSrsCards(cards, catalog);
  lastCards = cards;
  lastCatalog = catalog;
  lastCanonical = result;
  return result;
}

let lastSchedulableInput: Record<string, SrsCard> | null = null;
let lastSchedulableCatalog: Catalog | null = null;
let lastSchedulable: Record<string, SrsCard> | null = null;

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
): Record<string, SrsCard> {
  const canonical = canonicalSrsCards(cards, catalog);
  if (lastSchedulable && canonical === lastSchedulableInput && catalog === lastSchedulableCatalog) {
    return lastSchedulable;
  }
  const out: Record<string, SrsCard> = {};
  // Canonicalization has already mapped legacy plugin ids onto item ids, so a
  // key the catalog cannot resolve names nothing that exists.
  for (const [id, card] of Object.entries(canonical)) {
    if (catalog.getItem(id)) out[id] = card;
  }
  lastSchedulableInput = canonical;
  lastSchedulableCatalog = catalog;
  lastSchedulable = out;
  return out;
}

const pluginItemsCache = new WeakMap<Catalog, Map<string, Catalog['items'][number]>>();

function getPluginItems(catalog: Catalog): Map<string, Catalog['items'][number]> {
  let map = pluginItemsCache.get(catalog);
  if (!map) {
    map = new Map();
    for (const item of catalog.items) {
      if (item.pluginId) map.set(item.pluginId, item);
    }
    pluginItemsCache.set(catalog, map);
  }
  return map;
}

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
