import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { CheckIcon } from 'lucide-react';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import {
  createScratch,
  getColumnScratchIds,
  openInPane,
  updateScratch,
  useMultiScratchColumnIds,
  useMultiScratches,
  type ScratchExample,
  type ScratchItem,
} from '@/store/persistence/multiScratchStore';
import type { ScratchLang } from '@/store/persistence/scratchTemplates';
import { scratchViewId } from '@/store/persistence/scratchViews';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useOptionalWorkspaceAppearance } from '@/store/workspace/useWorkspace';
import { ensureLearnStudioCssLoaded } from '@/styles/ensureWorkspaceCss';
import { isQuickScratchOpen } from '@/store/learn/quickScratchStore';
import { ScratchNoteCard } from '../ScratchNoteCard';
import { DEFAULT_SCRATCH_NOTE_ID } from '../scratchNote';
import { ScratchLibraryView } from '../views/ScratchLibraryView';
import { useScratchMarks } from '../views/useScratchMarks';
import { ScratchCodeWorkspace } from './ScratchCodeWorkspace';
import { ScratchMarkdownWorkspace } from './ScratchMarkdownWorkspace';
import { ScratchMultiColumnStage } from './ScratchMultiColumnStage';
import { ScratchNavigator } from './ScratchNavigator';
import { ScratchWhiteboardWorkspace } from './ScratchWhiteboardWorkspace';
import { ScratchWorkspaceBar } from './ScratchWorkspaceBar';
import type { ScratchTab } from './scratchTabs';
import {
  ScratchWorkspaceProvider,
  type ScratchWorkspaceActions,
  type ScratchWorkspaceVariant,
} from './scratchWorkspaceContext';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import '../my-scratch-page.css';

// The marks buttons' popovers and the reused notes panel dress in hub chrome
// classes that only learn-studio.css defines; Quick Scratch opens over pages
// that never load it.
void ensureLearnStudioCssLoaded();

// Import Code (and the problem-statement index it matches against) loads on
// first open, not with every scratch workspace.
const ImportCodeModal = lazy(() =>
  import('../import/ImportCodeModal').then((module) => ({ default: module.ImportCodeModal })),
);

/** Below this width the navigator stops docking and slides over the panes. */
const COMPACT_BELOW_PX = 760;

function renderPad(scratch: ScratchItem, accountSyncReady: boolean): ReactNode {
  if (scratch.type === 'code') return <ScratchCodeWorkspace key={scratch.id} scratch={scratch} />;
  if (scratch.type === 'whiteboard') {
    return <ScratchWhiteboardWorkspace key={scratch.id} scratch={scratch} />;
  }
  if (scratch.id === DEFAULT_SCRATCH_NOTE_ID) {
    return <ScratchNoteCard accountSyncReady={accountSyncReady} />;
  }
  return <ScratchMarkdownWorkspace key={scratch.id} scratch={scratch} />;
}

/** What one pane shows: a pad's editor, or a library view. */
function renderScratchTab(tab: ScratchTab, accountSyncReady: boolean): ReactNode {
  return (
    <ErrorBoundary label={`Scratch:${tab.id}`} resetKey={tab.id}>
      {tab.kind === 'view' ? (
        <ScratchLibraryView view={tab.view} />
      ) : (
        renderPad(tab.scratch, accountSyncReady)
      )}
    </ErrorBoundary>
  );
}

function readNavDocked(variant: ScratchWorkspaceVariant): boolean {
  try {
    return safeLocalStorage()?.getItem(STORAGE_KEYS.SCRATCH_NAVIGATOR(variant)) !== 'closed';
  } catch {
    return true;
  }
}

function writeNavDocked(variant: ScratchWorkspaceVariant, docked: boolean): void {
  try {
    safeLocalStorage()?.setItem(
      STORAGE_KEYS.SCRATCH_NAVIGATOR(variant),
      docked ? 'open' : 'closed',
    );
  } catch {
    // A preference: losing it only re-docks the navigator next time.
  }
}

/** True once the workspace measures narrower than the docked layout needs. */
function useCompactWorkspace(ref: RefObject<HTMLElement | null>): boolean {
  const [compact, setCompact] = useState(false);
  // Measured before paint, so a phone never flashes the docked navigator.
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const measure = (width: number) => setCompact(width > 0 && width < COMPACT_BELOW_PX);
    measure(node.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) measure(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return compact;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
}

/** A modal on top of the workspace (Import Code, a popover) owns the keyboard. */
function insideAnotherModal(root: HTMLElement): boolean {
  const active = document.activeElement;
  const modal = active instanceof Element ? active.closest('[aria-modal="true"]') : null;
  return Boolean(modal && !modal.contains(root));
}

/** Panes other than the focused one are never searched, so `[hidden]` is all that hides one. */
function isShown(element: HTMLElement): boolean {
  return !element.closest('[hidden]');
}

/** The search of the view in the focused pane: a marks view, or the Problem notes search. */
const VIEW_SEARCH = '[data-scratch-search="view"], .learning-notes__search input';

interface ImportRequest {
  title: string;
  content: string;
  codeLang: ScratchLang;
  problemId?: string | undefined;
  problemTitle?: string | undefined;
  tags?: string[] | undefined;
  examples?: ScratchExample[] | undefined;
  replaceCurrent?: boolean | undefined;
}

/**
 * Import Code, offering "Replace Current" only over a code pad in the focused
 * pane, and opening anything new in that pane. Mounted only while open, so it
 * alone follows the scratch list.
 */
function ScratchImportDialog({
  pane,
  onClose,
  onToast,
  onCreated,
}: {
  pane: number;
  onClose: () => void;
  onToast: (message: string) => void;
  onCreated: (pane: number) => void;
}) {
  const scratches = useMultiScratches();
  const columnIds = useMultiScratchColumnIds();
  const focusedId = columnIds[Math.min(pane, columnIds.length - 1)];
  const focused = scratches.find((scratch) => scratch.id === focusedId);
  const target = focused?.type === 'code' ? focused : undefined;

  const onImport = (options: ImportRequest) => {
    const binding = {
      ...(options.problemId ? { problemId: options.problemId } : {}),
      ...(options.problemTitle ? { problemTitle: options.problemTitle } : {}),
      ...(options.tags ? { tags: options.tags } : {}),
      ...(options.examples?.length ? { examples: options.examples } : {}),
    };
    // Only a code pad can take imported code in place: written over a
    // whiteboard or a note, it replaced the drawing's JSON with source text.
    if (options.replaceCurrent && target) {
      updateScratch(target.id, {
        title: options.title,
        content: options.content,
        codeLang: options.codeLang,
        problemId: options.problemId,
        problemTitle: options.problemTitle,
        tags: options.tags ?? [],
        examples: options.examples?.length ? options.examples : undefined,
        lesson: undefined,
        snippet: undefined,
      });
      onToast(`Updated "${options.title}"`);
      return;
    }
    createScratch(
      {
        title: options.title,
        type: 'code',
        codeLang: options.codeLang,
        content: options.content,
        ...binding,
      },
      { pane },
    );
    onCreated(pane);
    onToast(`Imported "${options.title}" (Runnable)`);
  };

  return (
    <Suspense fallback={null}>
      <ImportCodeModal
        isOpen
        onClose={onClose}
        onImport={onImport}
        currentScratchTitle={target?.title}
      />
    </Suspense>
  );
}

/** Import Code failed to load: say so and close, not leave an error card in the workspace. */
function ScratchImportUnavailable({
  onClose,
  onToast,
}: {
  onClose: () => void;
  onToast: (message: string) => void;
}) {
  const handlers = useRef({ onClose, onToast });
  handlers.current = { onClose, onToast };
  useEffect(() => {
    handlers.current.onToast("Couldn't open Import Code. Check your connection and try again.");
    handlers.current.onClose();
  }, []);
  return null;
}

/**
 * The scratch workspace — one window for everything Scratch holds. The
 * navigator on the left lists the library (bookmarks, tags, problem notes,
 * memory rooms, comments) and every pad (notes, code, whiteboards); the panes
 * on the right show any of them, up to three side by side. The `/learn/scratch`
 * page and the Quick Scratch drawer mount this same component.
 */
export function ScratchWorkspace({
  variant,
  accountSyncReady,
  onOpenProblem,
  onOpenRoom,
  onBrowse,
  header,
}: {
  variant: ScratchWorkspaceVariant;
  accountSyncReady: boolean;
  onOpenProblem: (itemId: string) => void;
  onOpenRoom: (itemId: string) => void;
  onBrowse: () => void;
  /** Rendered above the workspace, inside its context (the page's masthead). */
  header?: ReactNode;
}) {
  const runtime = useAppRuntime();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLDivElement | null>(null);
  const navId = `scratch-nav-${useId().replace(/:/g, '')}`;
  // Code pads wear the Run studio's controls, sized by the density tokens; the
  // Scratch route and the drawer sit outside the workspace shell that hosts them.
  const density = useOptionalWorkspaceAppearance()?.density ?? 'compact';
  const compact = useCompactWorkspace(rootRef);
  const [navDocked, setNavDocked] = useState(() => readNavDocked(variant));
  const [overlayOpen, setOverlayOpen] = useState(false);
  const navOpen = compact ? overlayOpen : navDocked;

  useEffect(() => {
    if (!compact) setOverlayOpen(false);
  }, [compact]);

  // The sliding navigator is modal: the panes behind it are inert while it is
  // open, it takes focus when it opens, and it hands focus back to the bar's
  // switch when it closes, so a keyboard never lands on a hidden tab.
  const overlayWasOpen = useRef(false);
  useEffect(() => {
    const root = rootRef.current;
    mainRef.current?.toggleAttribute('inert', compact && overlayOpen);
    if (!root || !compact) {
      overlayWasOpen.current = false;
      return;
    }
    const shell = root.querySelector('.scratch-ws__nav-shell');
    if (overlayOpen) {
      shell?.querySelector<HTMLElement>('[data-nav-item][tabindex="0"]')?.focus();
    } else if (overlayWasOpen.current) {
      const active = document.activeElement;
      if (!active || active === document.body || shell?.contains(active)) {
        (
          root.querySelector<HTMLElement>('.scratch-ws__crumb--switch') ??
          root.querySelector<HTMLElement>('.scratch-ws__bar-btn')
        )?.focus();
      }
    }
    overlayWasOpen.current = overlayOpen;
  }, [compact, overlayOpen]);

  const toggleNav = useCallback(() => {
    if (compact) {
      setOverlayOpen((open) => !open);
      return;
    }
    setNavDocked((docked) => {
      writeNavDocked(variant, !docked);
      return !docked;
    });
  }, [compact, variant]);
  const closeOverlay = useCallback(() => setOverlayOpen(false), []);

  // Host navigation through a ref: the actions stay stable while a host
  // re-renders, so the memoized library views do not.
  const host = useRef({ onOpenProblem, onOpenRoom, onBrowse });
  host.current = { onOpenProblem, onOpenRoom, onBrowse };
  const openProblem = useCallback((itemId: string) => host.current.onOpenProblem(itemId), []);
  const openRoom = useCallback((itemId: string) => host.current.onOpenRoom(itemId), []);
  const browse = useCallback(() => host.current.onBrowse(), []);

  const marks = useScratchMarks(variant === 'page');
  const [notesQuery, setNotesQuery] = useState('');

  // The focused pane follows the TAB the learner works in, not an index: when
  // a pane before it closes, or its pad is deleted elsewhere, focus stays on
  // what they were looking at. A tab that left every pane keeps its index.
  const columnIds = useMultiScratchColumnIds();
  const [focusedTab, setFocusedTab] = useState<string | null>(null);
  const lastPaneRef = useRef(0);
  const tabPane = focusedTab === null ? -1 : columnIds.indexOf(focusedTab);
  const focusedPane =
    tabPane !== -1 ? tabPane : Math.max(0, Math.min(lastPaneRef.current, columnIds.length - 1));
  lastPaneRef.current = focusedPane;
  const focusedPaneRef = useRef(focusedPane);
  focusedPaneRef.current = focusedPane;
  const setFocusedPane = useCallback((pane: number) => {
    const columns = getColumnScratchIds();
    const index = Math.max(0, Math.min(pane, columns.length - 1));
    lastPaneRef.current = index;
    setFocusedTab(columns[index] ?? null);
  }, []);

  const openTab = useCallback(
    (id: string) => {
      const columns = getColumnScratchIds();
      const shownAt = columns.indexOf(id);
      if (shownAt !== -1) {
        setFocusedPane(shownAt);
        return;
      }
      const pane = Math.max(0, Math.min(focusedPaneRef.current, columns.length - 1));
      const shown = openInPane(pane, id);
      if (shown !== -1) setFocusedPane(shown);
    },
    [setFocusedPane],
  );

  const openTabToSide = useCallback(
    (id: string) => {
      const columns = getColumnScratchIds();
      const shownAt = columns.indexOf(id);
      if (shownAt !== -1) {
        setFocusedPane(shownAt);
        return;
      }
      const pane = Math.max(0, Math.min(focusedPaneRef.current, columns.length - 1));
      // A new pane while there is room; with three, the focused pane's neighbour.
      const target = columns.length < 3 ? columns.length : pane === 2 ? 1 : pane + 1;
      const shown = openInPane(target, id);
      if (shown !== -1) setFocusedPane(shown);
    },
    [setFocusedPane],
  );

  // A note badge sits on a bookmark or tag row: the notes open beside that
  // list rather than in its place.
  const jumpToNote = useCallback(
    (title: string) => {
      setNotesQuery(title);
      openTabToSide(scratchViewId('notes'));
    },
    [openTabToSide],
  );

  // Keyed so the same message twice is announced twice.
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );
  const showToast = useCallback((text: string) => {
    const id = Date.now();
    setToast({ id, text });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast((current) => (current?.id === id ? null : current));
    }, 2800);
  }, []);

  const [importOpen, setImportOpen] = useState(false);
  const openImport = useCallback(() => setImportOpen(true), []);

  // `/` finds the search of the view in the focused pane, or the navigator's
  // filter; ⌘I opens Import Code. The page yields both to an open drawer, and
  // both yield to anything modal on top of the workspace.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (variant === 'page' && isQuickScratchOpen(runtime)) return;
      if (isTypingTarget(event.target)) return;
      const root = rootRef.current;
      if (!root || insideAnotherModal(root)) return;
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const inPane = root
          .querySelector('[data-pane-focused="true"]')
          ?.querySelector<HTMLElement>(VIEW_SEARCH);
        const search = inPane && isShown(inPane) ? inPane : null;
        event.preventDefault();
        if (search) {
          search.focus();
          return;
        }
        const filter = root.querySelector<HTMLElement>('[data-scratch-search="nav"]');
        if (filter && isShown(filter)) {
          filter.focus();
          return;
        }
        if (compact) setOverlayOpen(true);
        else {
          setNavDocked(true);
          writeNavDocked(variant, true);
        }
        window.setTimeout(
          () => root.querySelector<HTMLElement>('[data-scratch-search="nav"]')?.focus(),
          0,
        );
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'i') {
        event.preventDefault();
        setImportOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant, compact, runtime]);

  const { needsSignIn, planUnresolved, savesToAccount } = usePersonalizationAccess();
  const syncHint = !accountSyncReady
    ? 'Your work stays on this device while account sync is unavailable.'
    : planUnresolved
      ? 'Bookmarks and tags sync to your account.'
      : savesToAccount
        ? 'Your pads, notes, bookmarks, and tags sync to your account.'
        : needsSignIn
          ? 'Your notes and pads are saved in this browser. Sign in to sync bookmarks and tags.'
          : 'Bookmarks and tags sync to your account; notes and pads are saved in this browser.';

  const actions = useMemo<ScratchWorkspaceActions>(
    () => ({
      variant,
      accountSyncReady,
      setNotesQuery,
      setFocusedPane,
      openTab,
      openTabToSide,
      openProblem,
      openRoom,
      browse,
      jumpToNote,
      showToast,
      openImport,
    }),
    [
      variant,
      accountSyncReady,
      setFocusedPane,
      openTab,
      openTabToSide,
      openProblem,
      openRoom,
      browse,
      jumpToNote,
      showToast,
      openImport,
    ],
  );

  const renderTab = useCallback(
    (tab: ScratchTab) => renderScratchTab(tab, accountSyncReady),
    [accountSyncReady],
  );

  return (
    <ScratchWorkspaceProvider
      actions={actions}
      marks={marks}
      focusedPane={focusedPane}
      notesQuery={notesQuery}
    >
      {header}
      <div
        ref={rootRef}
        className={`scratch-ws scratch-ws--${variant}`}
        data-density={density}
        data-compact={compact ? 'true' : undefined}
        data-nav={navOpen ? 'open' : 'closed'}
        data-testid="scratch-workspace"
      >
        <div
          className="scratch-ws__nav-shell"
          hidden={!navOpen}
          {...tourAnchor(TOUR_ANCHORS.scratchNavigator)}
          onKeyDown={(event) => {
            // A dialog opened from the navigator reaches here through React, not through the page.
            const inside = event.currentTarget.contains(event.target as Node);
            if (compact && inside && event.key === 'Escape') {
              event.stopPropagation();
              setOverlayOpen(false);
            }
          }}
        >
          <ScratchNavigator
            id={navId}
            syncHint={syncHint}
            compact={compact}
            {...(compact ? { onNavigate: closeOverlay } : {})}
          />
        </div>
        {compact && navOpen ? (
          <button
            type="button"
            className="scratch-ws__scrim"
            aria-label="Close navigator"
            tabIndex={-1}
            onClick={closeOverlay}
          />
        ) : null}
        <div className="scratch-ws__main" ref={mainRef}>
          <ScratchWorkspaceBar
            navId={navId}
            navOpen={navOpen}
            compact={compact}
            onToggleNav={toggleNav}
          />
          <div className="scratch-ws__stage">
            <ScratchMultiColumnStage renderTab={renderTab} />
          </div>
        </div>

        {importOpen ? (
          <ErrorBoundary
            label="Scratch:import"
            fallback={
              <ScratchImportUnavailable onClose={() => setImportOpen(false)} onToast={showToast} />
            }
          >
            <ScratchImportDialog
              pane={focusedPane}
              onClose={() => setImportOpen(false)}
              onToast={showToast}
              onCreated={setFocusedPane}
            />
          </ErrorBoundary>
        ) : null}

        {/* Always mounted: a live region inserted with its text is often not announced. */}
        <div className="scratch-ws__toast" role="status" aria-live="polite">
          {toast ? (
            <span key={toast.id} className="scratch-ws__toast-body">
              <CheckIcon aria-hidden="true" />
              {toast.text}
            </span>
          ) : null}
        </div>
      </div>
    </ScratchWorkspaceProvider>
  );
}
