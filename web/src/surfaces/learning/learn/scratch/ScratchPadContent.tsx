import { useLayoutEffect } from 'react';
import { NotebookPen } from 'lucide-react';
import { readCurrentPage, replaceAppUrl, subscribeAppUrl } from '@/lib/navigation/appRoute';
import { searchWithParams } from '@/lib/navigation/overlayRoute';
import { plural } from '@/lib/utils/plural';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useWrittenNoteCount } from '@/store/persistence/notes';
import {
  getColumnScratchIds,
  setActiveScratchId,
  useStudioFocus,
} from '@/store/persistence/multiScratchStore';
import {
  SCRATCH_VIEW_KEYS,
  scratchViewId,
  takeScratchViewRequest,
  type ScratchViewKey,
} from '@/store/persistence/scratchViews';
import { useScratchAccountSyncReady, useScratchScopeReady } from './useScratchAccountSync';
import { useScratchMarksState } from './workspace/scratchWorkspaceContext';
import { CollabSurfaceCapsule, useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';
import { ScratchWorkspace } from './workspace/ScratchWorkspace';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

function PendingAccountWall({ message }: { message: string }) {
  return (
    <div className="scratch-page__loading" role="status" aria-live="polite">
      {message}
    </div>
  );
}

export function ScratchPadContent() {
  const scope = useScratchScopeReady();
  if (!scope) return <PendingAccountWall message="Checking your account…" />;
  return <ScratchPadContentInner key={scope} />;
}

/**
 * The view a link into the page asks for: an in-app request, `?view=`, or a
 * marks filter (`?tag=` shows Tags, `?q=` Bookmarks) that would otherwise be
 * restored into a view nobody can see.
 */
function requestedView(restoreFilters: boolean): {
  view: ScratchViewKey | null;
  explicit: boolean;
  fromParam: boolean;
} {
  const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
  const param = params.get('view');
  const requested = takeScratchViewRequest();
  if (requested) return { view: requested, explicit: true, fromParam: param !== null };
  const named = SCRATCH_VIEW_KEYS.find((key) => key === param) ?? null;
  if (named) return { view: named, explicit: true, fromParam: true };
  const fromParam = param !== null;
  if (restoreFilters && params.get('tag')) return { view: 'tags', explicit: false, fromParam };
  if (restoreFilters && params.get('q')) return { view: 'bookmarks', explicit: false, fromParam };
  return { view: null, explicit: false, fromParam };
}

/** Totals for what the workspace lists — the same counts its views show. */
function ScratchPadMasthead({ accountSyncReady }: { accountSyncReady: boolean }) {
  const studioFocus = useStudioFocus();
  const { savedTotal, tagTotal } = useScratchMarksState();
  const notes = useWrittenNoteCount();
  if (studioFocus) return <h1 className="sr-only">Your scratch pad</h1>;
  return (
    <header className="scratch-page__bar" {...tourAnchor(TOUR_ANCHORS.scratchTotals)}>
      <div className="scratch-page__mast">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="scratch-page__eyebrow">
            <NotebookPen aria-hidden="true" /> My Scratch
          </p>
          <CollabSurfaceCapsule variant="toolbar" />
        </div>
        <h1>Your scratch pad</h1>
        <p className="scratch-page__lede">
          Pads for code, notes, and whiteboards, beside the problems you bookmarked and tagged, your
          notes, memory rooms, and comments.
          {accountSyncReady
            ? ' Bookmarks and tags sync to your account.'
            : ' Bookmarks and tags stay on this device.'}
        </p>
      </div>
      {/* dt/dd pairs for assistive tech; column-reverse keeps the number on top. */}
      <dl className="scratch-page__stats" aria-label="Scratch pad totals">
        <div className="scratch-page__stat">
          <dt>saved</dt>
          <dd>{savedTotal}</dd>
        </div>
        <div className="scratch-page__stat">
          <dt>{plural(tagTotal, 'tag')}</dt>
          <dd>{tagTotal}</dd>
        </div>
        <div className="scratch-page__stat">
          <dt>{plural(notes, 'note')}</dt>
          <dd>{notes}</dd>
        </div>
      </dl>
    </header>
  );
}

function ScratchPadContentInner() {
  const { openProblem, enterBrowse, enterMemoryRooms } = useWorkspaceNavigation();
  useCollabSurfaceRegistration({
    surface: 'scratch',
    title: 'My Scratch',
    url: '/learn/scratch',
  });
  const accountSyncReady = useScratchAccountSyncReady();
  const studioFocus = useStudioFocus();

  // Before paint: a link into the page shows what it points at in pane 1.
  useLayoutEffect(() => {
    const openRequestedView = (restoreFilters: boolean) => {
      if (readCurrentPage() !== 'scratch') return;
      const { view, fromParam, explicit } = requestedView(restoreFilters);
      // An explicit ask brings the view to pane 1; a restored filter only makes
      // sure its view is on screen somewhere.
      if (view && (explicit || !getColumnScratchIds().includes(scratchViewId(view)))) {
        setActiveScratchId(scratchViewId(view));
      }
      if (fromParam) {
        replaceAppUrl(
          `${location.pathname}${searchWithParams(location.search, { view: null })}${location.hash}`,
        );
      }
    };
    const restoreView = () => openRequestedView(true);
    restoreView();
    const unsubscribe = subscribeAppUrl((write) => openRequestedView(write === 'push'));
    window.addEventListener('popstate', restoreView);
    return () => {
      unsubscribe();
      window.removeEventListener('popstate', restoreView);
    };
  }, []);

  return (
    <div className={`scratch-page__inner ${studioFocus ? 'scratch-page__inner--focus' : ''}`}>
      <ScratchWorkspace
        variant="page"
        accountSyncReady={accountSyncReady}
        onOpenProblem={openProblem}
        onOpenRoom={enterMemoryRooms}
        onBrowse={enterBrowse}
        header={<ScratchPadMasthead accountSyncReady={accountSyncReady} />}
      />
    </div>
  );
}
