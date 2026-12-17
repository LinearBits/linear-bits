import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { CircleX, Loader2, Search, X } from 'lucide-react';
import { KeyboardShortcut, LoadingLine } from '@linearbits/design/ui/ChromePolish';
import { SpotIllustration } from '@linearbits/design/ui/feedback';
import { SearchCategoryFilter, matchesSearchScope, type SearchScope } from './SearchCategoryFilter';
import './commandPalette.css';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useToast } from '@/shell/ToastProvider';
import { useLiveCatalog } from '@/content/catalogStore';
import { getBrowseItemsForCategory, trackForCategory } from '@/content/browse';
import type { TrackId } from '@/content/taxonomy';
import { searchClient } from '@/content/search/clientIndex';
import {
  flattenSearchSections,
  isUnifiedServerHit,
  mergeSearchSections,
  serverHitToSearchHit,
  type SearchHit,
  type SearchHitKind,
  type SearchSection,
} from '@/lib/search';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { searchServer } from '@/platform/api/searchApi';
import { isFeatureEnabled } from '@/lib/siteConfig';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { useJobsAccess } from '@/hooks/useJobsAccess';
// Plain data, no route table: the palette's own commands must ask for exactly
// the flags the destination route enforces, or the two drift and the palette
// advertises a page that answers "unavailable".
import { ROUTE_FLAG_GATES, type GatedRoute } from '@/lib/navigation/routeDefs';
import { armKeepPlansHash, writePlansHash } from '@/lib/navigation/plansRoute';
import { withPendingRecordingConfirmation } from '@/lib/navigation/pendingRecordingGuard';
import { requestResume } from '@/store/navigation/resumeHandoff';
import { catalogLockPresentation, useLockHold } from '@/surfaces/commerce/billing';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { ChromeKbd, chromeText } from '@/shell/chromeUi';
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
  parseCommandSelectionKey,
  resolveCommandSelection,
  type CommandPaletteCommand,
} from '@/shell/workspace/commandPaletteModel';
import {
  readCommandPaletteRecentIds,
  recordCommandPaletteRecentId,
} from '@/shell/workspace/commandPaletteHistory';
import { SearchHitOptionRow } from './SearchHitOptionRow';
import { useFeaturePlanAccess } from '@/surfaces/learning/learn/premium/featurePlanLock';
import { isImeComposing } from '@/lib/utils/keyboard';
import { countLabel } from '@/lib/utils/plural';
import { useExtensionSearch } from '@/shell/extensions';
import { usePlatformPaletteCommands } from '@/lib/search/platformModulePalette';
import { buildBuiltInPaletteCommands } from './builtInPaletteCommands';

const SERVER_DEBOUNCE_MS = 150;
const EMPTY_SERVER_HITS: SearchHit[] = [];
const EMPTY_SECTIONS: SearchSection[] = [];
/** Same quiet window as the server round-trip — the client index is the expensive one. */
export const CLIENT_SEARCH_DEBOUNCE_MS = SERVER_DEBOUNCE_MS;

/**
 * Where each hit kind lands, as a route name — so the row inherits that route's
 * WHOLE gate instead of a hand-copied flag.
 *
 * Exhaustive by type, not by `default: return true`. A permissive default is
 * how `canvas` slipped through: the search service really emits that kind
 * (`select 'canvas' … from public.canvases`), it renders in its own "Canvases"
 * section, and Enter runs `enterCanvas()` into /interview — the same disabled
 * route its `interview` sibling was already being withheld from. A
 * `Record<SearchHitKind, …>` makes the next new kind a compile error here.
 *
 * Inheriting the route's gate also fixes the weaker single-key reads this
 * replaces: /learn/plans enforces ['learn', 'plans'] and /interview enforces
 * ['interview', 'interview_canvas'], so `learn` off used to leave plan rows
 * advertised, and `interview_canvas` off left interview rows advertised.
 *
 * `null` means "no route of its own": action/panel/effect run in place and
 * declare their own `flags`; glossary and resume render no row at all
 * (`mergeSearchSections` has no section for `resume`, and glossary is never
 * queried — it only exists as a canvas panel).
 */
const HIT_KIND_ROUTE: Record<SearchHitKind, GatedRoute | null> = {
  course: 'course',
  problem: 'workspace',
  category: 'workspace',
  glossary: null,
  game: 'dojo',
  action: null,
  panel: null,
  effect: null,
  plan: 'plans',
  resume: 'jobs',
  interview: 'interview',
  canvas: 'interview',
  room: 'interview',
  skill: 'tech',
  article: 'articles',
  knowledge: null,
  ticket: null,
  booking: 'calendly',
  job_application: 'jobs',
  company: 'jobs',
  person: null,
  erp_customer: null,
  erp_order: null,
  erp_invoice: null,
  erp_product: null,
  erp_employee: null,
  erp_ticket: null,
  erp_document: null,
};

function hitKey(hit: SearchHit): string {
  return `${hit.kind}:${hit.id}`;
}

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
  const { palette, setPalette, theme, setTheme, themePreset } = useWorkspaceAppearance();
  const { dir, setPresent, setSettingsOpen } = useWorkspaceChrome();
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
        // Not `nav:dojo-duel`: /dojo/duel is the public duels page, no games wall.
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
  const destinationAvailable = useCallback(
    (hit: SearchHit): boolean => {
      const route = HIT_KIND_ROUTE[hit.kind];
      if (route === null) return true;
      const keys = ROUTE_FLAG_GATES[route].keys;
      if (settled) return gate(keys);
      return keys.every((key) => isFeatureEnabled(config, key, { configTrusted: false }));
    },
    [config, gate, settled],
  );

  const serverAudience = audienceKey;
  const canSearchAccount = serverAudience !== 'guest' && !authLoading;
  const query = q.trim();
  const [serverResult, setServerResult] = useState<{
    audience: string;
    query: string;
    hits: SearchHit[];
  } | null>(null);
  const [serverLoading, setServerLoading] = useState(false);
  const listboxId = useId();
  const titleId = useId();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestGen = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    initialFocusSelector: 'input[role="combobox"], input',
    ...(returnFocus ? { restoreFocusRef: returnFocus } : {}),
  });

  // Reset query when opened.
  useEffect(() => {
    if (open) {
      setQ('');
      setScopeFilter('all');
      setSel(0);
      setServerResult(null);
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
      dir,
      enterApplyKit,
      enterCanvas,
      enterCertifications,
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
      setMode,
      setPalette,
      setPresent,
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
    pushToast,
    setMode,
    setPalette,
    setPresent,
    setSettingsOpen,
    setTheme,
    theme,
    themePreset,
    workspaceExtras,
  ]);

  const { extensionCommands, extensionHits } = useExtensionSearch(open, debouncedQ);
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

  useEffect(() => {
    if (!open || !canSearchAccount || query.length < 2) {
      requestGen.current += 1;
      setServerResult(null);
      setServerLoading(false);
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    abortRef.current?.abort();
    setServerLoading(true);
    const gen = ++requestGen.current;
    debounceRef.current = setTimeout(() => {
      const controller = new AbortController();
      abortRef.current = controller;
      void searchServer(query, 20, controller.signal)
        .then((result) => {
          if (gen !== requestGen.current) return;
          if (!result.ok) {
            if (controller.signal.aborted) return;
            setServerResult(null);
            setServerLoading(false);
            return;
          }
          setServerResult({
            audience: serverAudience,
            query,
            hits: (result.data ?? []).filter(isUnifiedServerHit).map(serverHitToSearchHit),
          });
          setServerLoading(false);
        })
        .catch((err: unknown) => {
          if (gen !== requestGen.current) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setServerResult(null);
          setServerLoading(false);
        });
    }, SERVER_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, [open, query, canSearchAccount, serverAudience]);

  // Live snapshot, not the store proxy: the sections memo below reads catalog
  // items (recents, lock hints) and must recompute when the API catalog lands.
  const catalog = useLiveCatalog();
  const extra = useMemo(() => allCommands.map(commandToSearchDoc), [allCommands]);
  // Recents / default actions stay instant. A non-empty box uses the debounced
  // string, and the memo below keys on this value alone so mid-word keystrokes
  // reuse the last scored list instead of rescoring the same stale query.
  const effectiveQuery = query === '' ? '' : debouncedQ.trim();
  const querySettling = query !== effectiveQuery;
  const visibleServerHits =
    canSearchAccount &&
    serverResult?.audience === serverAudience &&
    serverResult.query === effectiveQuery
      ? serverResult.hits
      : EMPTY_SERVER_HITS;
  const scoredSections: SearchSection[] = useMemo(() => {
    if (!open) return EMPTY_SECTIONS;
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
          kinds: ['action', 'panel', 'effect'],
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
        if (id.startsWith('open:')) {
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
      kinds: ['course', 'problem', 'category', 'action', 'panel', 'effect', 'skill', 'game'],
    });
    // Attach run handlers for action/panel/effect hits.
    const withRuns = [...attachRuns(clientHits), ...extensionHits];
    return mergeSearchSections(
      withRuns.filter(destinationAvailable),
      visibleServerHits.filter(destinationAvailable),
      { query: trimmed },
    );
  }, [
    open,
    effectiveQuery,
    extra,
    extensionHits,
    commandById,
    recentIds,
    visibleServerHits,
    destinationAvailable,
    catalog,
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
      if (hit.run) {
        if ((hit.run as () => boolean | void)() === false) return;
        onClose();
        return;
      }
      let navigated: boolean | void = true;
      switch (hit.kind) {
        case 'course':
          navigated = (enterCourseMap as (id?: string | null) => boolean | void)(hit.id);
          break;
        case 'problem':
          navigated = (openProblem as (id: string) => boolean | void)(hit.id);
          break;
        case 'category': {
          // The category board is where every other surface lands; only fall
          // back to a problem when no track claims the category.
          const track = trackForCategory(hit.id);
          if (track) {
            navigated = (enterBrowse as (t: TrackId, c: string) => boolean | void)(
              track.id as TrackId,
              hit.id,
            );
          } else {
            const first = getBrowseItemsForCategory(hit.id, catalog)[0];
            if (first) navigated = (openProblem as (id: string) => boolean | void)(first.id);
          }
          break;
        }
        case 'skill':
          navigated = (enterTech as (id?: string) => boolean | void)(hit.id);
          break;
        case 'game':
          navigated = (enterDojo as (id?: string) => boolean | void)(hit.id);
          break;
        case 'plan':
          navigated = withPendingRecordingConfirmation(() => {
            armKeepPlansHash();
            writePlansHash(hit.id);
            enterPlans();
            return true;
          });
          break;
        case 'interview':
          navigated = withPendingRecordingConfirmation(() => {
            requestResume({
              id: hit.id,
              title: hit.title,
              brief: null,
              status: 'active',
              roomCode: null,
              guestLinkEnabled: false,
              canvasLocked: false,
              updatedAt: '',
            });
            enterCanvas();
            return true;
          });
          break;
        default:
          if (hit.href) {
            navigateToAppUrl(hit.href);
          }
          break;
      }
      if (navigated === false) return;
      onClose();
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
      className="command-palette-overlay fixed inset-0 z-[80] grid place-items-start justify-items-center overflow-y-auto overscroll-contain px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:pt-[10dvh]"
      onClick={onClose}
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
        <div className="command-palette__search flex shrink-0 items-center gap-2.5 border-b border-edge ps-4 pe-1.5 sm:pe-3">
          <span
            className={cn(
              'grid size-4 shrink-0 place-items-center',
              q.trim() ? 'text-ink' : 'text-ink3',
            )}
          >
            <Search className="h-4 w-4" aria-hidden />
          </span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
              setPendingEnter(null);
            }}
            onKeyDown={(e) => {
              if (isImeComposing(e)) return;
              if (e.key === 'Backspace' && q === '' && scopeFilter !== 'all') {
                e.preventDefault();
                chooseScope('all');
                return;
              }
              const selectionKey = parseCommandSelectionKey(e.key);
              if (selectionKey) {
                e.preventDefault();
                setSel((s) => resolveCommandSelection(s, visibleHits.length, selectionKey));
              } else if ((e.key === 'Home' || e.key === 'End') && visibleHits.length > 0) {
                e.preventDefault();
                setSel(e.key === 'Home' ? 0 : visibleHits.length - 1);
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (querySettling || (!activeHit && searchPending)) {
                  setPendingEnter({ audience: audienceKey, query });
                } else {
                  exec(activeHit);
                }
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder={
              jobsAccess
                ? 'Search courses, problems, jobs, docs, or commands…'
                : 'Search courses, problems, plans, or commands…'
            }
            className={cn(
              'command-palette__input w-full min-w-0 bg-transparent py-3.5 text-ink outline-none placeholder:text-ink3 selection:bg-accent/20',
              chromeText.base,
            )}
            role="combobox"
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-expanded="true"
            {...(activeOptionId ? { 'aria-activedescendant': activeOptionId } : {})}
            aria-label="Search"
          />
          {searchPending ? (
            <Loader2 className="size-3.5 shrink-0 text-ink2 motion-safe:animate-spin" aria-hidden />
          ) : null}
          <div className="flex shrink-0 items-center gap-1">
            {q.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setSel(0);
                  setPendingEnter(null);
                  inputRef.current?.focus();
                }}
                className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                aria-label="Clear search"
              >
                <CircleX className="size-5" aria-hidden />
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              aria-keyshortcuts="Escape"
              className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <X className="size-5 sm:hidden" aria-hidden />
              <ChromeKbd className="command-palette__esc hidden sm:inline-flex">esc</ChromeKbd>
            </button>
          </div>
        </div>
        <LoadingLine loading={searchPending} label="Searching" className="-mt-px" />
        <SearchCategoryFilter sections={sections} selected={scopeFilter} onSelect={chooseScope} />
        <div className="sr-only" aria-live="polite">
          {visibleHits.length > 0
            ? `${countLabel(visibleHits.length, 'result')} available`
            : searchPending
              ? 'Searching'
              : 'No matching results'}
        </div>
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
                  {q.trim()
                    ? indexFailed
                      ? 'The full catalog did not load. Close search and open it again, or refresh.'
                      : 'Try a problem name, a topic, or an action.'
                    : indexFailed
                      ? 'Open search again after the catalog loads, or try a page refresh.'
                      : 'Jump to problems, topics, plans, or run an action.'}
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
                      onMouseEnter={setSel}
                      onClick={exec}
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
      </div>
    </div>
  );
}
