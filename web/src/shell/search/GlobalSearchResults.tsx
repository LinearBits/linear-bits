import { KeyboardShortcut } from '@linearbits/design/ui/ChromePolish';
import { SpotIllustration } from '@linearbits/design/ui/feedback';
import type { ActiveProductMode } from '@/lib/navigation/productMode';
import type { SearchHit, SearchSection } from '@/lib/search';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { chromeText } from '@/shell/chromeUi';
import type { useLiveCatalog } from '@/content/catalogStore';
import { catalogLockPresentation } from '@/surfaces/commerce/billing';
import { SearchHitOptionRow } from './SearchHitOptionRow';
import { hitKey, searchEmptyHintForMode } from './globalSearchMode';

type LiveCatalog = ReturnType<typeof useLiveCatalog>;
type LockVerdict = Parameters<typeof catalogLockPresentation>[1];
type LockHold = Parameters<typeof catalogLockPresentation>[2];

export function GlobalSearchResults({
  listboxId,
  visibleHits,
  filteredSections,
  hitIndexByKey,
  clampedSel,
  optionId,
  searchPending,
  query,
  rawQuery,
  effectiveQuery,
  indexFailed,
  productMode,
  catalog,
  theme,
  lockVerdictFor,
  lockHold,
  planLockedHit,
  onSelect,
  onExec,
}: {
  listboxId: string;
  visibleHits: SearchHit[];
  filteredSections: SearchSection[];
  hitIndexByKey: Map<string, number>;
  clampedSel: number;
  optionId: (index: number) => string;
  searchPending: boolean;
  query: string;
  rawQuery: string;
  effectiveQuery: string;
  indexFailed: boolean;
  productMode: ActiveProductMode;
  catalog: LiveCatalog;
  theme: 'light' | 'dark';
  lockVerdictFor: (id: string) => LockVerdict;
  lockHold: LockHold;
  planLockedHit: (hit: SearchHit) => boolean;
  onSelect: (index: number) => void;
  onExec: (hit: SearchHit) => void;
}) {
  return (
    <>
      <div
        id={listboxId}
        className="command-palette__list ws-scroll max-h-[65dvh] min-h-0 overflow-auto overscroll-contain p-1.5 sm:max-h-[55dvh]"
        role="listbox"
        aria-busy={searchPending}
        aria-label="Search results"
      >
        {visibleHits.length === 0 ? (
          <div
            className={cn(
              'command-palette__empty flex flex-col items-center px-4 py-6 text-center text-ink3',
              chromeText.base,
            )}
          >
            <SpotIllustration
              name={indexFailed ? 'error-state' : 'empty-search'}
              size="md"
              className="mb-2"
            />
            <p className="font-medium text-ink2">
              {searchPending
                ? 'Searching…'
                : query
                  ? 'No matching results'
                  : indexFailed
                    ? 'Search index failed to load'
                    : 'Start typing to search'}
            </p>
            {!searchPending && (
              <p className={cn('mt-1 max-w-[18rem] text-ink3', chromeText.sm)}>
                {rawQuery.trim()
                  ? indexFailed
                    ? 'The full catalog did not load. Close search and open it again, or refresh.'
                    : searchEmptyHintForMode(productMode, true)
                  : indexFailed
                    ? 'Open search again after the catalog loads, or try a page refresh.'
                    : searchEmptyHintForMode(productMode, false)}
              </p>
            )}
          </div>
        ) : (
          filteredSections.map((section) => (
            <div
              key={section.id}
              className="command-palette__section"
              role="group"
              aria-label={section.label}
            >
              <div className="command-palette__section-label flex items-center justify-between px-2.5 pb-1 pt-2 font-mono text-2xs font-medium uppercase tracking-[0.08em] text-ink3">
                <span>{section.label}</span>
                <span className="tabular-nums text-ink3/80">{section.hits.length}</span>
              </div>
              {section.hits.map((hit) => {
                const index = hitIndexByKey.get(hitKey(hit));
                if (index == null) return null;
                const active = index === clampedSel;
                const item = catalog.getItem(hit.id);
                const lock =
                  hit.kind === 'problem'
                    ? catalogLockPresentation(item, lockVerdictFor(hit.id), lockHold)
                    : null;
                return (
                  <SearchHitOptionRow
                    key={hitKey(hit)}
                    hit={hit}
                    query={effectiveQuery}
                    index={index}
                    active={active}
                    optionId={optionId(index)}
                    theme={theme}
                    catalogItemKind={item?.kind}
                    catalogItem={item}
                    lock={lock}
                    planLocked={planLockedHit(hit)}
                    onMouseEnter={onSelect}
                    onClick={onExec}
                  />
                );
              })}
            </div>
          ))
        )}
      </div>
      <footer
        className={cn(
          'command-palette__footer hidden shrink-0 flex-wrap items-center justify-between gap-3 border-t border-edge bg-surface-75 px-3.5 py-2 text-ink2 sm:flex',
          chromeText['2xs'],
        )}
        aria-hidden="true"
      >
        <span className="flex items-center gap-1.5">
          <KeyboardShortcut keys={['ArrowUp', 'ArrowDown']} variant="keycaps" />
          <span>navigate</span>
          {visibleHits.length > 0 ? (
            <span className="ml-1.5 text-ink3/80">
              · {countLabel(visibleHits.length, 'result')}
            </span>
          ) : null}
        </span>
        <span className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <KeyboardShortcut keys={['Enter']} variant="keycaps" />
            open
          </span>
          <span className="inline-flex items-center gap-1">
            <KeyboardShortcut keys={['Esc']} variant="keycaps" />
            close
          </span>
        </span>
      </footer>
    </>
  );
}
