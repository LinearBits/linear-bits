import type { useLiveCatalog } from '@/content/catalogStore';
import { searchClient } from '@/content/search/clientIndex';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { mergeSearchSections, type SearchHit, type SearchSection } from '@/lib/search';
import type { productModeForPathname } from '@/lib/navigation/productMode';
import type {
  commandToSearchDoc,
  CommandPaletteCommand,
} from '@/shell/workspace/commandPaletteModel';
import { hitKey } from './globalSearchMode';

type ProductMode = ReturnType<typeof productModeForPathname>;
type CatalogSnapshot = ReturnType<typeof useLiveCatalog>;
type SearchDoc = ReturnType<typeof commandToSearchDoc>;

export function scoreGlobalSearchSections({
  effectiveQuery,
  extra,
  extensionHits,
  commandById,
  productMode,
  recentIds,
  visibleServerHits,
  destinationAvailable,
  catalog,
  runtime,
}: {
  effectiveQuery: string;
  extra: SearchDoc[];
  extensionHits: SearchHit[];
  commandById: Map<string, CommandPaletteCommand>;
  productMode: ProductMode;
  recentIds: string[];
  visibleServerHits: SearchHit[];
  destinationAvailable: (hit: SearchHit) => boolean;
  catalog: CatalogSnapshot;
  runtime?: AppRuntime;
}): SearchSection[] {
  const trimmed = effectiveQuery;
  const attachRuns = (hits: SearchHit[]): SearchHit[] =>
    hits.map((hit) => {
      const command = commandById.get(hit.id);
      if (!command) return hit;
      return {
        ...hit,
        run: command.run,
        title: command.label,
        ...(command.hint
          ? { subtitle: command.hint }
          : hit.subtitle
            ? { subtitle: hit.subtitle }
            : {}),
      };
    });

  if (!trimmed) {
    const actionHits = attachRuns(
      searchClient('', {
        kinds: productMode === 'learn' ? ['action', 'panel', 'effect'] : ['action'],
        extra,
        limit: 30,
        recentIds,
      }),
    );
    const recentHits: SearchHit[] = [];
    for (const id of recentIds) {
      const cmd = commandById.get(id);
      if (cmd) {
        recentHits.push({
          kind: 'action',
          id: cmd.id,
          title: cmd.label,
          ...(cmd.hint ? { subtitle: cmd.hint } : {}),
          score: 100,
          run: cmd.run,
        });
        continue;
      }
      // Recent problem opens stored as open:<itemId>
      if (productMode === 'learn' && id.startsWith('open:')) {
        const itemId = id.slice(5);
        const item = catalog.getItem(itemId);
        if (item) {
          recentHits.push({
            kind: 'problem',
            id: item.id,
            title: item.title,
            subtitle: item.difficulty ?? 'problem',
            score: 100,
          });
        }
      }
    }
    // A recent command also scores into its own Action/Panel/Effect section,
    // so it rendered twice — and because `hitIndexByKey` is keyed on
    // `kind:id`, the duplicate collapsed two rows onto one index and
    // arrow-key selection skipped or stuck.
    // `destinationAvailable` here too, for symmetry with the query branch
    // below. Today every kind this branch can build — `action` from a stored
    // command id, `problem` from an `open:` id — is ungated, so the filter is
    // inert; it is here so a future recents source that stores a gated kind
    // cannot enter through the no-typing list. Dedupe reads the FILTERED
    // recents: keying it off the unfiltered list would let a withheld recent
    // suppress its still-visible Action-section twin.
    const visibleRecents = recentHits.filter(destinationAvailable);
    const recentKeys = new Set(visibleRecents.map(hitKey));
    return mergeSearchSections(
      actionHits.filter((hit) => !recentKeys.has(hitKey(hit)) && destinationAvailable(hit)),
      [],
      { query: '', recentHits: visibleRecents },
    );
  }

  // No 'glossary': the glossary only exists as a canvas panel, so a glossary
  // row had nowhere to open and Enter silently did nothing.
  const clientHits = searchClient(trimmed, {
    extra,
    limit: 40,
    recentIds,
    ...(runtime ? { runtime } : {}),
    kinds:
      productMode === 'learn'
        ? ['course', 'problem', 'category', 'action', 'panel', 'effect', 'skill', 'game']
        : ['action'],
  });
  // Attach run handlers for action/panel/effect hits.
  const withRuns = [...attachRuns(clientHits), ...extensionHits];
  return mergeSearchSections(
    withRuns.filter(destinationAvailable),
    visibleServerHits.filter(destinationAvailable),
    { query: trimmed },
  );
}
