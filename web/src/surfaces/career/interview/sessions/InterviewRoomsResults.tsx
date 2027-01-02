import { lazy, Suspense, useCallback } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  AlertTriangleIcon,
  ArchiveIcon,
  LayoutGridIcon,
  RotateCcwIcon,
  SearchIcon,
} from 'lucide-react';
import { Skeleton } from '@linearbits/design/components';
import { Button } from '@linearbits/shared/ui/formControls';
import { Pager } from '@linearbits/shared/ui/Pager';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { prefetchInterviewBoard } from '@/shell/prefetchInterviewBoard';
import { LocalCollabCards } from './LocalCollabCards';
import { emptyRoomsTitle, type BoardFilter, type Filter } from './InterviewSessionTypes';
import { InterviewSessionRow } from './InterviewSessionRow';
import { Notice } from './InterviewNotice';

const GuestInterviewsShowcase = lazy(() =>
  import('./InterviewStudioShowcase').then((m) => ({
    default: m.GuestInterviewsShowcase,
  })),
);

interface InterviewRoomsResultsProps {
  configured: boolean | null;
  needsSignIn: boolean;
  showGuestShowcase?: boolean | undefined;
  status: string;
  loadError: string | null;
  windowReady: boolean;
  busy: boolean;
  items: readonly InterviewSummary[];
  pageItems: readonly InterviewSummary[];
  hasItems: boolean;
  archivedView: boolean;
  query: string;
  boardFilter: BoardFilter;
  filter: Filter;
  roomFiltersActive: boolean;
  confirmDeleteId: string | null;
  deletingId: string | null;
  archivingIds: ReadonlySet<string>;
  page: number;
  pageCount: number;
  neededOffset: number;
  enterCanvas: (opts?: { view?: 'ideas' | 'design' | 'tools' }) => void;
  refresh: (offset: number) => Promise<void> | void;
  clearRoomFilters: () => void;
  openSession: (session: InterviewSummary) => void;
  setDeleteError: (value: string | null) => void;
  setConfirmDeleteId: (value: string | null) => void;
  removeSession: (session: InterviewSummary) => Promise<void> | void;
  toggleArchived: (session: InterviewSummary) => Promise<void> | void;
  setPage: (page: number) => void;
}

/**
 * Renders the collaboration hub room list along with server, guest, loading,
 * empty, filtered, and error states plus pagination.
 */
export function InterviewRoomsResults({
  configured,
  needsSignIn,
  showGuestShowcase = true,
  status,
  loadError,
  windowReady,
  busy,
  items,
  pageItems,
  hasItems,
  archivedView,
  query,
  boardFilter,
  filter,
  roomFiltersActive,
  confirmDeleteId,
  deletingId,
  archivingIds,
  page,
  pageCount,
  neededOffset,
  enterCanvas,
  refresh,
  clearRoomFilters,
  openSession,
  setDeleteError,
  setConfirmDeleteId,
  removeSession,
  toggleArchived,
  setPage,
}: InterviewRoomsResultsProps) {
  const runtime = useAppRuntime();
  const warmBoard = useCallback(() => prefetchInterviewBoard(runtime), [runtime]);
  return (
    <>
      {configured === false ? (
        <div className="rounded-theme border border-edge bg-warnbg px-3 py-2.5 text-warn">
          <p className="text-sm font-semibold">Shared rooms are unavailable</p>
          <p className="mt-0.5 text-xs opacity-80">
            Hosting, practice, and scheduling need the server. Reload this page when the service is
            back.
          </p>
        </div>
      ) : needsSignIn ? (
        <>
          <div onPointerOver={warmBoard} onFocusCapture={warmBoard}>
            <LocalCollabCards
              onOpenBoard={() => enterCanvas({ view: 'ideas' })}
              onOpenDesign={() => enterCanvas({ view: 'design' })}
              onOpenTools={() => enterCanvas({ view: 'tools' })}
            />
          </div>
          {showGuestShowcase ? (
            <Suspense fallback={null}>
              <GuestInterviewsShowcase
                onSignIn={() => openAuthDialog({ tab: 'signup', source: 'my-interviews' })}
              />
            </Suspense>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-theme border border-edge bg-panel px-4 py-3.5">
              <div className="min-w-0">
                <p className="m-0 text-sm font-semibold text-ink">
                  Sign in to sync and manage your boards
                </p>
                <p className="m-0 mt-0.5 text-xs text-ink3">
                  Hosted interview rooms, saved study boards, and debrief history live on your
                  account.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => openAuthDialog({ tab: 'signup', source: 'my-interviews' })}
              >
                Sign in free
              </Button>
            </div>
          )}
        </>
      ) : status === 'error' ? (
        <Notice
          tone="bad"
          icon={<AlertTriangleIcon />}
          title="Couldn’t load your boards"
          body={loadError ?? undefined}
        >
          <Button variant="ghost" size="md" onClick={() => void refresh(neededOffset)}>
            <RotateCcwIcon className="h-4 w-4" />
            Try again
          </Button>
        </Notice>
      ) : !windowReady || ((status === 'idle' || busy) && items.length === 0) ? (
        <div
          className="divide-y divide-edge overflow-hidden rounded-theme border border-edge bg-panel"
          role="status"
        >
          <span className="sr-only">Loading boards…</span>
          {[0, 1, 2, 3].map((item) => (
            <div key={item} aria-hidden className="flex items-center gap-3 px-4 py-3.5">
              <Skeleton className="h-9 w-9 rounded-full" />
              <span className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-40 rounded" />
                <Skeleton className="h-2.5 w-56 max-w-full rounded" />
              </span>
            </div>
          ))}
        </div>
      ) : !hasItems && archivedView ? (
        <div className="rounded-theme border border-dashed border-edge bg-panel">
          <Notice
            icon={<ArchiveIcon />}
            title="No archived rooms"
            body="Archive a room to tuck it out of your working list. It stays readable here and can be restored at any time."
          />
        </div>
      ) : !hasItems ? (
        <div className="rounded-theme border border-dashed border-edge bg-panel">
          <Notice
            icon={<LayoutGridIcon />}
            title="Your rooms will appear here"
            body="Create a study board above to collect ideas with classmates, or run an interview room."
          />
        </div>
      ) : pageItems.length === 0 ? (
        <Notice icon={<SearchIcon />} title={emptyRoomsTitle({ query, boardFilter, filter })}>
          {roomFiltersActive ? (
            <Button variant="quiet" size="md" onClick={clearRoomFilters}>
              Clear filters
            </Button>
          ) : null}
        </Notice>
      ) : (
        <ul
          className="divide-y divide-edge overflow-hidden rounded-theme border border-edge bg-panel"
          onPointerOver={warmBoard}
          onFocusCapture={warmBoard}
        >
          {pageItems.map((session) => (
            <InterviewSessionRow
              key={session.id}
              session={session}
              confirming={confirmDeleteId === session.id}
              deleting={deletingId === session.id}
              deletingAny={deletingId !== null}
              onOpen={openSession}
              onStartDelete={(id) => {
                setDeleteError(null);
                setConfirmDeleteId(id);
              }}
              onConfirmDelete={(s) => void removeSession(s)}
              onCancelDelete={() => {
                setConfirmDeleteId(null);
                setDeleteError(null);
              }}
              onToggleArchive={(s) => void toggleArchived(s)}
              archiving={archivingIds.has(session.id)}
            />
          ))}
        </ul>
      )}

      {/* Stays mounted through a refetch (the next 200-row window, a delete's
          refill): unmounting it dropped a keyboard user's focus on the page. */}
      {(status === 'ready' || (status === 'loading' && hasItems)) && pageCount > 1 ? (
        <Pager page={page} pageCount={pageCount} onPageChange={setPage} label="Board pages" />
      ) : null}
    </>
  );
}
