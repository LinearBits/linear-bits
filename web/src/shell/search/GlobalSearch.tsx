import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LoadingLine } from '@linearbits/design/ui/ChromePolish';
import { queryClient } from '@/platform/api/query/queryClient';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { SearchCategoryFilter, matchesSearchScope, type SearchScope } from './SearchCategoryFilter';
import './commandPalette.css';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useToast } from '@/shell/ToastProvider';
import { useLiveCatalog } from '@/content/catalogStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  flattenSearchSections,
  isUnifiedServerHit,
  serverHitToSearchHit,
  type SearchHit,
  type SearchSection,
} from '@/lib/search';
import { useBackdropDismiss } from '@/lib/utils/useBackdropDismiss';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { searchServer } from '@/platform/api/searchApi';
import { isFeatureEnabled } from '@/lib/siteConfig';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { useJobsAccess } from '@/hooks/useJobsAccess';
// Plain data, no route table: the palette's own commands must ask for exactly
// the flags the destination route enforces, or the two drift and the palette
// advertises a page that answers "unavailable".
import { ROUTE_FLAG_GATES } from '@/lib/navigation/routeDefs';
import { useLockHold } from '@/surfaces/commerce/billing';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  useWorkspaceAppearance,
  useWorkspaceCanvasAdd,
  useWorkspaceCanvasInterview,
  useWorkspaceChrome,
  useWorkspaceNavigation,
} from '@/store/workspace';
// Leaf modules, not the workspace barrel: that barrel reaches ModeRouter, which
// statically mounts the learning studio into this lazily loaded dialog chunk.
import {
  commandToSearchDoc,
  type CommandPaletteCommand,
} from '@/shell/workspace/commandPaletteModel';
import {
  readCommandPaletteRecentIds,
  recordCommandPaletteRecentId,
} from '@/shell/workspace/commandPaletteHistory';
import { useFeaturePlanAccess } from '@/surfaces/learning/learn/premium/featurePlanLock';
import { productModeForPathname } from '@/lib/navigation/productMode';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { countLabel } from '@/lib/utils/plural';
import { useExtensionSearch } from '@/shell/extensions';
import { usePlatformPaletteCommands } from '@/lib/search/platformModulePalette';
import { buildBuiltInPaletteCommands } from './builtInPaletteCommands';
import { executeSearchHit } from './globalSearchExec';
import { GlobalSearchInput } from './GlobalSearchInput';
import { GlobalSearchResults } from './GlobalSearchResults';
import { scoreGlobalSearchSections } from './globalSearchScoring';
import { HIT_KIND_ROUTE, hitKey, isSearchHitAllowedInMode } from './globalSearchMode';

const SERVER_DEBOUNCE_MS = 150;
const EMPTY_SERVER_HITS: SearchHit[] = [];
const EMPTY_SECTIONS: SearchSection[] = [];
/** Same quiet window as the server round-trip — the client index is the expensive one. */
export const CLIENT_SEARCH_DEBOUNCE_MS = SERVER_DEBOUNCE_MS;

export function GlobalSearchDialog({
  open,
  onClose,
  returnFocus,
  workspaceExtras = true,
  indexFailed = false,
  indexLoading = false,
  audienceKey = 'public',
  authLoading = false,
}: {
  open: boolean;
  returnFocus?: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Include workspace-only actions/panels when workspace context is available. */
  workspaceExtras?: boolean;
  /** Catalog/search warm failed — distinguish from an empty match list. */
  indexFailed?: boolean;
  indexLoading?: boolean;
  audienceKey?: string;
  authLoading?: boolean;
}) {
  const {
    activeItemId,
    canvasVariant,
    enterBrowse,
    enterCanvas,
    enterCertifications,
    enterCourseMap,
    enterDojo,
    enterApplyKit,
    enterJobSearch,
    enterJobs,
    enterJobsPipeline,
    enterJobsPreferences,
    enterPlans,
    enterResume,
    enterScratch,
    enterTech,
    mode,
    navigateToAppUrl,
    openProblem,
    problemFocused,
    setMode,
  } = useWorkspaceNavigation();
  const { contrast, palette, setContrast, setPalette, theme, setTheme, themePreset } =
    useWorkspaceAppearance();
  const { dir, openSettings, setPresent, setSettingsOpen } = useWorkspaceChrome();
  const canvasAdd = useWorkspaceCanvasAdd();
  const canvasInterview = useWorkspaceCanvasInterview();
  const { push: pushToast } = useToast();
  const lockVerdictFor = useCatalogItemVerdict();
  // Results that open a plan-held page wear the same small lock as the nav.
  const plansLocked = useFeaturePlanAccess('plans').locked;
  const canvasLocked = useFeaturePlanAccess('canvas').locked;
  // Jobs is open to admins only until `jobs_customers` opens it to members.
  const jobsAccess = useJobsAccess();
  const gamesLocked = useFeaturePlanAccess('games').locked;
  const planLockedHit = (hit: SearchHit): boolean => {
    switch (hit.kind) {
      case 'plan':
        return plansLocked;
      case 'interview':
      case 'canvas':
        return canvasLocked;
      case 'game':
        return gamesLocked;
      case 'action':
        if (hit.id === 'nav:plans') return plansLocked;
        if (hit.id === 'nav:canvas') return canvasLocked;
        // Not `nav:dojo-duel`: /learn/dojo/duel is playable outside the games wall.
        if (hit.id === 'nav:dojo') return gamesLocked;
        return false;
      default:
        return false;
    }
  };
  const lockHold = useLockHold();

  const [q, setQ] = useState('');
  const [scopeFilter, setScopeFilter] = useState<SearchScope>('all');
  // Live `q` drives the input and empty-query recents. The catalog scan waits
  // for this so each keystroke does not rescore the whole index.
  const debouncedQ = useDebouncedValue(q, CLIENT_SEARCH_DEBOUNCE_MS);
  const [sel, setSel] = useState(0);
  const [recentIds, setRecentIds] = useState(() => readCommandPaletteRecentIds());
  // The palette's OWN commands are stamped `kind: 'action'`, which
  // `HIT_KIND_ROUTE` deliberately leaves ungated — they carry their own `flags`
  // and are filtered where the command array is built, below.
  const gate = useFeatureGate();
  const { config, settled } = useSiteConfig();
  /**
   * Can this row's destination be opened right now?
   *
   * Once the config has settled this is exactly the route's own gate. BEFORE it
   * settles it is not: `useFeatureGate` holds every non-empty gate closed while
   * waiting, and routing all hit kinds through the route table therefore emptied
   * the palette on every cold open — the problem/course/category index is
   * bundled (`clientIndex.ts` touches no network) and gates on `learn`, a
   * `failureMode: 'open'` flag, so nothing about those rows actually depends on
   * the server answer.
   *
   * The pre-settle branch is the same "no answer yet" evaluation the flags
   * already define for a settled-but-untrusted config: `configTrusted: false`
   * keeps fail-OPEN destinations (learn, plans, interview) visible and still
   * withholds fail-CLOSED ones (billing/Store, and anything depending on them),
   * so the palette never advertises a surface that fails closed during an
   * outage. Sibling of the empty-gate rule in `useFeatureGate`: with nothing
   * trustworthy to wait on, be permissive rather than blank.
   *
   * This does NOT reopen the defect the route table closed. A gated destination
   * whose flag an operator actually switched off is withheld the moment the
   * config settles, and a stored `false` already in hand is honoured before
   * settle too — `isFeatureEnabled` reads the config it is given.
   */
  const pathname = useAppPathname();
  const appSearch = useAppSearch();
  const productMode = productModeForPathname(pathname, appSearch);

  const destinationAvailable = useCallback(
    (hit: SearchHit): boolean => {
      if (!isSearchHitAllowedInMode(hit, productMode)) return false;
      const route = HIT_KIND_ROUTE[hit.kind];
      if (route === null) return true;
      const keys = ROUTE_FLAG_GATES[route].keys;
      if (settled) return gate(keys);
      return keys.every((key) => isFeatureEnabled(config, key, { configTrusted: false }));
    },
    [config, gate, productMode, settled],
  );

  const serverAudience = audienceKey;
  const canSearchAccount = serverAudience !== 'guest' && !authLoading;
  const query = q.trim();
  const serverQuery = debouncedQ.trim();
  const canQueryServer = open && canSearchAccount && query.length >= 2 && serverQuery.length >= 2;
  const serverSearchQuery = useQuery<SearchHit[]>(
    {
      queryKey: ['search', 'server', serverAudience, productMode, serverQuery],
      queryFn: ({ signal }) =>
        searchServer(serverQuery, 20, signal, { scope: productMode }).then((result) => {
          // An empty list here read as "No matching results" for work that exists.
          if (!result.ok) throw new Error(result.error);
          const hits = (result.data ?? []).filter(isUnifiedServerHit).map(serverHitToSearchHit);
          return hits.length > 0 ? hits : EMPTY_SERVER_HITS;
        }),
      enabled: canQueryServer,
      staleTime: 0,
      gcTime: 0,
    },
    queryClient,
  );
  const serverLoading =
    open &&
    canSearchAccount &&
    query.length >= 2 &&
    (query !== serverQuery || serverSearchQuery.isFetching);
  const accountSearchFailed = canQueryServer && !serverLoading && serverSearchQuery.isError;
  const listboxId = useId();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    initialFocusSelector: 'input[role="combobox"], input',
    ...(returnFocus ? { restoreFocusRef: returnFocus } : {}),
  });

  const backdrop = useBackdropDismiss<HTMLDivElement>(onClose);

  // Reset query when opened.
  useEffect(() => {
    if (open) {
      setQ('');
      setScopeFilter('all');
      setSel(0);
      setRecentIds(readCommandPaletteRecentIds());
    }
  }, [open]);

  // Closed but mounted (after the first open), the dialog renders null — so
  // nothing below is worth rebuilding on every route/theme change until it opens.
  const workspaceCommands = useMemo<CommandPaletteCommand[]>(() => {
    if (!workspaceExtras || !open) return [];
    return buildBuiltInPaletteCommands({
      activeItemId,
      canvasAdd,
      canvasInterview,
      canvasVariant,
      contrast,
      dir,
      enterApplyKit,
      enterCanvas,
      enterCertifications,
      productMode,
      enterDojo,
      enterJobSearch,
      enterJobs,
      enterJobsPipeline,
      enterJobsPreferences,
      enterPlans,
      enterResume,
      enterScratch,
      gate,
      jobsAccess,
      mode,
      navigateToAppUrl,
      palette,
      problemFocused,
      pushToast,
      setContrast,
      setMode,
      setPalette,
      setPresent,
      openSettings,
      setSettingsOpen,
      setTheme,
      theme,
      themePreset,
    });
  }, [
    activeItemId,
    canvasAdd,
    canvasInterview,
    canvasVariant,
    contrast,
    dir,
    enterCanvas,
    enterCertifications,
    enterDojo,
    enterApplyKit,
    enterJobSearch,
    enterJobs,
    enterJobsPipeline,
    enterJobsPreferences,
    enterPlans,
    enterResume,
    enterScratch,
    gate,
    jobsAccess,
    mode,
    navigateToAppUrl,
    open,
    palette,
    problemFocused,
    productMode,
    pushToast,
    setContrast,
    setMode,
    setPalette,
    setPresent,
    openSettings,
    setSettingsOpen,
    setTheme,
    theme,
    themePreset,
    workspaceExtras,
  ]);

  const { extensionCommands, extensionHits } = useExtensionSearch(
    open,
    debouncedQ,
    undefined,
    productMode,
  );
  const platformModuleCommands = usePlatformPaletteCommands();
  const allCommands = useMemo<CommandPaletteCommand[]>(
    () => [
      ...workspaceCommands,
      ...extensionCommands,
      ...platformModuleCommands.map((cmd) => ({
        id: cmd.id,
        label: cmd.label,
        ...(cmd.hint ? { hint: cmd.hint } : {}),
        ...(cmd.keywords ? { keywords: [...cmd.keywords] } : {}),
        run: cmd.run,
      })),
    ],
    [workspaceCommands, extensionCommands, platformModuleCommands],
  );

  const commandById = useMemo(() => {
    const map = new Map<string, CommandPaletteCommand>();
    for (const c of allCommands) map.set(c.id, c);
    return map;
  }, [allCommands]);

  // Live snapshot, not the store proxy: the sections memo below reads catalog
  // items (recents, lock hints) and must recompute when the API catalog lands.
  const catalog = useLiveCatalog();
  const runtime = useAppRuntime();
  const extra = useMemo(() => allCommands.map(commandToSearchDoc), [allCommands]);
  // Recents / default actions stay instant. A non-empty box uses the debounced
  // string, and the memo below keys on this value alone so mid-word keystrokes
  // reuse the last scored list instead of rescoring the same stale query.
  const effectiveQuery = query === '' ? '' : serverQuery;
  const querySettling = query !== effectiveQuery;
  const visibleServerHits =
    canQueryServer && serverSearchQuery.data ? serverSearchQuery.data : EMPTY_SERVER_HITS;
  const scoredSections: SearchSection[] = useMemo(() => {
    if (!open) return EMPTY_SECTIONS;
    return scoreGlobalSearchSections({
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
    });
  }, [
    open,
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
  ]);
  const sections = querySettling ? EMPTY_SECTIONS : scoredSections;
  const searchPending = querySettling || serverLoading || indexLoading;

  const filteredSections = useMemo(() => {
    if (scopeFilter === 'all') return sections;
    return sections
      .map((section) => ({
        ...section,
        hits: section.hits.filter((hit) => matchesSearchScope(scopeFilter, hit.kind)),
      }))
      .filter((section) => section.hits.length > 0);
  }, [sections, scopeFilter]);

  const visibleHits = useMemo(() => flattenSearchSections(filteredSections), [filteredSections]);
  const hitIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    for (let index = 0; index < visibleHits.length; index++) {
      const hit = visibleHits[index];
      if (hit) map.set(hitKey(hit), index);
    }
    return map;
  }, [visibleHits]);
  const clampedSel = visibleHits.length ? Math.max(0, Math.min(sel, visibleHits.length - 1)) : 0;
  const activeHit = visibleHits[clampedSel];
  const optionId = (index: number) => `${listboxId}-option-${index}`;
  const activeOptionId = activeHit ? optionId(clampedSel) : null;

  // Enter pressed while the current query was still loading.
  const [pendingEnter, setPendingEnter] = useState<{ audience: string; query: string } | null>(
    null,
  );
  function chooseScope(scope: SearchScope) {
    setScopeFilter(scope);
    setPendingEnter(null);
    setSel(0);
    inputRef.current?.focus();
  }
  const exec = useCallback(
    (hit?: SearchHit) => {
      if (!hit) return;
      setRecentIds(
        recordCommandPaletteRecentId(hit.kind === 'problem' ? `open:${hit.id}` : hit.id),
      );
      executeSearchHit(hit, {
        catalog,
        enterBrowse: enterBrowse as (
          t: Parameters<typeof enterBrowse>[0],
          c: string,
        ) => boolean | void,
        enterCanvas: enterCanvas as () => boolean | void,
        enterCourseMap: enterCourseMap as (id?: string | null) => boolean | void,
        enterDojo: enterDojo as (id?: string) => boolean | void,
        enterPlans: enterPlans as () => boolean | void,
        enterTech: enterTech as (id?: string) => boolean | void,
        navigateToAppUrl,
        onClose,
        openProblem: openProblem as (id: string) => boolean | void,
        runtime,
      });
    },
    [
      catalog,
      enterBrowse,
      enterCanvas,
      enterCourseMap,
      enterDojo,
      enterPlans,
      enterTech,
      navigateToAppUrl,
      onClose,
      openProblem,
      runtime,
    ],
  );

  useEffect(() => {
    if (!pendingEnter) return;
    if (!open || pendingEnter.audience !== audienceKey || pendingEnter.query !== q.trim()) {
      setPendingEnter(null);
      return;
    }
    if (querySettling || (!activeHit && searchPending)) return;
    setPendingEnter(null);
    exec(activeHit);
  }, [activeHit, audienceKey, exec, open, pendingEnter, q, querySettling, searchPending]);

  useEffect(() => {
    if (!activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeOptionId]);

  if (!open) return null;

  return (
    <div
      className="command-palette-overlay fixed inset-0 z-[var(--z-modal,100)] grid place-items-start justify-items-center overflow-y-auto overscroll-contain px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:pt-[10dvh]"
      {...backdrop}
      role="dialog"
      aria-labelledby={titleId}
      aria-modal="true"
    >
      <div
        ref={panelRef}
        className="command-palette command-palette--enter relative flex max-h-[calc(90dvh-0.75rem)] min-h-0 w-[min(38rem,100%)] min-w-0 flex-col overflow-hidden rounded-xl border border-edge bg-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="sr-only">
          Search workspace
        </h2>
        <GlobalSearchInput
          inputRef={inputRef}
          q={q}
          scopeFilter={scopeFilter}
          productMode={productMode}
          listboxId={listboxId}
          activeOptionId={activeOptionId}
          searchPending={searchPending}
          visibleCount={visibleHits.length}
          onChangeQuery={(value) => {
            setQ(value);
            setSel(0);
            setPendingEnter(null);
          }}
          onClearQuery={() => {
            setQ('');
            setSel(0);
            setPendingEnter(null);
            inputRef.current?.focus();
          }}
          onChooseScope={chooseScope}
          onMoveSelection={setSel}
          onSubmit={() => {
            if (querySettling || (!activeHit && searchPending)) {
              setPendingEnter({ audience: audienceKey, query });
            } else {
              exec(activeHit);
            }
          }}
          onClose={onClose}
        />
        <LoadingLine loading={searchPending} label="Searching" className="-mt-px" />
        <SearchCategoryFilter sections={sections} selected={scopeFilter} onSelect={chooseScope} />
        <div className="sr-only" aria-live="polite">
          {visibleHits.length > 0
            ? `${countLabel(visibleHits.length, 'result')} available`
            : searchPending
              ? 'Searching'
              : query
                ? 'No matching results'
                : ''}
        </div>
        {accountSearchFailed ? (
          <p
            role="status"
            className={cn(
              'flex items-center justify-between gap-2 border-b border-edge px-3 py-1.5 text-ink3',
              chromeText.sm,
            )}
          >
            <span>We could not search your saved work.</span>
            <button
              tabIndex={0}
              type="button"
              onClick={() => void serverSearchQuery.refetch()}
              className="shrink-0 font-medium text-accent hover:underline"
            >
              Try again
            </button>
          </p>
        ) : null}
        <GlobalSearchResults
          listboxId={listboxId}
          visibleHits={visibleHits}
          filteredSections={filteredSections}
          hitIndexByKey={hitIndexByKey}
          clampedSel={clampedSel}
          optionId={optionId}
          searchPending={searchPending}
          query={query}
          rawQuery={q}
          effectiveQuery={effectiveQuery}
          indexFailed={indexFailed}
          productMode={productMode}
          catalog={catalog}
          theme={theme}
          lockVerdictFor={lockVerdictFor}
          lockHold={lockHold}
          planLockedHit={planLockedHit}
          onSelect={setSel}
          onExec={exec}
        />
      </div>
    </div>
  );
}
