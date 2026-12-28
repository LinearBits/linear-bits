import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useBoard } from '@/surfaces/collaboration/board';
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  Loader2Icon,
  LogInIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { useWorkspaceNavigation } from '@/store/workspace';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import type { CanvasWidget } from '@/lib/canvas/widgetTypes';
import { isPlatformConfigured } from '@/platform';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuth } from '@/platform/session/authContext';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { buildInterviewBoardNodes, mergeInterviewNodes } from '@/core/interviewLayout';
import { snapshotFromPayload } from '@/surfaces/collaboration/collab/protocol/subdocMerge';
import type { WhiteboardPayload } from '@/surfaces/collaboration/collab/protocol/subdocProtocol';
import {
  getInterviewSession,
  listInterviewSessionsResult,
  reopenInterviewSession,
  type InterviewSummary,
} from '@/platform/api/interviewApi';
import { hydrateTimeline } from './console/sessionTimeline';
import { setDebriefMode } from './console/studioStore';
import { seedStudioSession } from './console/studioSessionSeed';
import { retainDebriefSession } from '@/store/interview/debriefSession';
import { canRejoinEndedRoom } from '@/hooks/interviewSession';

function hasElements(canvas: unknown): canvas is WhiteboardPayload {
  return (
    !!canvas &&
    Array.isArray((canvas as WhiteboardPayload).elements) &&
    (canvas as WhiteboardPayload).elements.length > 0
  );
}

function savedWhiteboard(canvas: unknown): WhiteboardPayload | null {
  if (hasElements(canvas)) return canvas;
  if (!canvas || typeof canvas !== 'object' || Array.isArray(canvas)) return null;
  const nested = (canvas as { whiteboard?: unknown }).whiteboard;
  return hasElements(nested) ? nested : null;
}

/** Rows each "Load more" re-reads before its offset, so a shifted list skips none. */
const LOAD_MORE_OVERLAP = 10;

function SessionsListBody() {
  const runtime = useAppRuntime();
  const { resumeInterviewSession, setSessionIdentity, isCollaborating } = useCanvasCollab();
  const { enterCanvas } = useWorkspaceNavigation();
  const { setNodes } = useBoard();
  const { ensureSignedInAccount, userId, isAnonymous } = useAuth();
  const configuredQuery = useQuery(
    {
      queryKey: ['platform-configured'],
      staleTime: Infinity,
      queryFn: () => Promise.resolve(isPlatformConfigured()),
    },
    runtime.queryClient,
  );
  const configured = configuredQuery.data ?? null;
  const [items, setItems] = useState<InterviewSummary[]>([]);
  const [listStatus, setListStatus] = useState<'loading' | 'ready' | 'error' | 'signed-out'>(
    'loading',
  );
  const [resumingId, setResumingId] = useState<string | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadMoreRef = useRef(false);

  // Only the newest read may land (MyInterviewsPage's contract): an account
  // switch re-runs refresh, and the previous account's slower list must not
  // overwrite the new account's rows.
  const readGeneration = useRef(0);
  const refresh = useCallback(async () => {
    const generation = (readGeneration.current += 1);
    setListStatus('loading');
    setTotal(null);
    setLoadingMore(false);
    loadMoreRef.current = false;
    try {
      const accountId = await ensureSignedInAccount();
      if (generation !== readGeneration.current) return;
      if (!accountId) {
        setItems([]);
        setListStatus('signed-out');
        return;
      }
      const result = await listInterviewSessionsResult({ limit: 100, offset: 0 });
      if (generation !== readGeneration.current) return;
      if (!result.ok) {
        setItems([]);
        setListStatus('error');
        return;
      }
      setItems(result.items);
      setTotal(result.total ?? result.items.length);
      setListStatus('ready');
    } catch {
      if (generation !== readGeneration.current) return;
      setItems([]);
      setListStatus('error');
    }
  }, [ensureSignedInAccount]);

  const loadMore = useCallback(async () => {
    if (loadMoreRef.current || total === null || items.length >= total) return;
    const generation = readGeneration.current;
    loadMoreRef.current = true;
    setLoadingMore(true);
    setResumeError(null);
    try {
      // The list is ordered by last update, so a row deleted, archived or
      // ended elsewhere shifts every later row up and a plain `offset` skipped
      // the one at the page boundary. Re-read a few rows back; the merge below
      // drops the repeats.
      const result = await listInterviewSessionsResult({
        limit: 100,
        offset: Math.max(0, items.length - LOAD_MORE_OVERLAP),
      });
      if (generation !== readGeneration.current) return;
      if (!result.ok) {
        setResumeError('More interviews could not be loaded. Try again.');
        return;
      }
      const seen = new Set(items.map((item) => item.id));
      const merged = [...items, ...result.items.filter((item) => !seen.has(item.id))];
      setItems(merged);
      setTotal(result.total ?? merged.length);
    } catch {
      if (generation === readGeneration.current) {
        setResumeError('More interviews could not be loaded. Try again.');
      }
    } finally {
      if (generation === readGeneration.current) {
        loadMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [items, total]);

  useEffect(() => {
    if (configured) void refresh();
    // A sign-in from the "Sign in free" prompt changes the account, not `refresh`.
  }, [configured, refresh, userId, isAnonymous]);

  const resume = useCallback(
    async (row: InterviewSummary) => {
      setResumeError(null);
      setResumingId(row.id);
      try {
        let next = row;
        // Recover the guest token + saved board (list rows are sanitized
        // summaries), and the room code when the summary lacks one.
        const fullResult = await getInterviewSession(row.id);
        const full = fullResult.ok ? fullResult.data : null;
        const purpose = full?.purpose ?? row.purpose ?? 'interview';
        next = { ...next, purpose };
        if (!next.roomCode && full?.roomCode) {
          next = { ...next, roomCode: full.roomCode, status: full.status };
        }
        const ended = next.status === 'ended' || full?.status === 'ended';
        // Same rule as InterviewCanvasIntents: only a study board reopens on
        // resume. An ended interview is reviewed in debrief as it is — reopening
        // it here put the row back to "Live" and revived the candidate's invite
        // without the host asking. Room controls keep an explicit Reopen.
        let guestToken = full?.guestToken;
        if (purpose === 'study' && ended) {
          const re = await reopenInterviewSession(row.id);
          if (!re.ok || !re.data) {
            setResumeError(
              !re.ok && re.usageLimit?.key === 'interview_boards'
                ? re.error
                : 'This board could not be reopened. Try again.',
            );
            return;
          }
          next = { ...next, status: 'active', roomCode: re.data.roomCode ?? next.roomCode };
          // Reopening mints a fresh invite; the one read above is dead.
          guestToken = re.data.guestToken;
        }
        // A session with no room code strands the user on a rebuilt board —
        // resumeInterviewSession bails on a null roomCode, so guard BEFORE we
        // navigate + rebuild rather than leaving them on an empty, roomless board.
        if (!next.roomCode) {
          setResumeError('This interview has no active room to rejoin.');
          return;
        }
        // A newer interview may be live in the same room: review offline then.
        const reviewOffline =
          purpose === 'interview' && ended && !(await canRejoinEndedRoom(row.id, next.roomCode));
        enterCanvas();
        // Rebuild the interview board and seed the persisted whiteboard so the
        // reconnected room isn't empty when the old relay room has expired.
        const boardNodes = buildInterviewBoardNodes({ includeNotes: true });
        const savedBoard = full ? savedWhiteboard(full.canvas) : null;
        setNodes((prev) => {
          const merged = mergeInterviewNodes(prev as PanelFlowNode[], boardNodes);
          if (!savedBoard) return merged;
          return merged.map((n) =>
            (n.data as { kind?: string })?.kind === 'whiteboard'
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    subDoc: snapshotFromPayload(n.id, 'whiteboard', 1, savedBoard),
                  },
                }
              : n,
          );
        });
        // Hand the read to StudioSessionProvider so binding the id does not refetch it.
        if (full) seedStudioSession(full, runtime);
        if (reviewOffline) {
          retainDebriefSession(row.id, runtime);
        } else {
          resumeInterviewSession(next);
          if (guestToken) setSessionIdentity({ guestToken });
        }
        // Full hydrate (questions/notes/rubric/timeline) is applied by
        // StudioSessionProvider once sessionId is bound on the collab session.
        if (purpose === 'interview' && full?.timeline?.length) {
          hydrateTimeline(full.timeline, { sessionId: full.id }, runtime);
        }
        setDebriefMode(purpose === 'interview' && ended, runtime);
        // A reopened board changed status and room; the list must say so.
        void refresh();
      } catch {
        setResumeError('Something went wrong resuming this interview. Try again.');
      } finally {
        setResumingId(null);
      }
    },
    [resumeInterviewSession, runtime, setSessionIdentity, enterCanvas, setNodes, refresh],
  );

  if (configured === null) {
    return (
      <div className="interview-sessions-loading flex items-center gap-2 p-1 text-muted-foreground">
        <Loader2Icon className="h-3 w-3 animate-spin" />
        <span className={chromeText.sm}>Loading…</span>
      </div>
    );
  }
  if (!configured) {
    return (
      <p className={cn('interview-sessions-unavailable p-1 text-muted-foreground', chromeText.sm)}>
        Server not available — past interviews are unavailable here.
      </p>
    );
  }
  if (listStatus === 'loading' && items.length === 0) {
    return (
      <div className="interview-sessions-loading flex items-center gap-2 p-1 text-muted-foreground">
        <Loader2Icon className="h-3 w-3 animate-spin" />
        <span className={chromeText.sm}>Loading past interviews…</span>
      </div>
    );
  }
  if (listStatus === 'signed-out') {
    return (
      <div className="interview-sessions-signed-out flex flex-col gap-2 p-1">
        <span className={cn('flex items-center gap-1.5 text-muted-foreground', chromeText.sm)}>
          <LogInIcon className="h-3 w-3 shrink-0" />
          Sign in free to see your past interviews.
        </span>
        <div
          aria-hidden="true"
          className="flex flex-wrap gap-1 text-[0.6875rem] text-muted-foreground"
        >
          <span className="rounded border border-edge bg-panel px-1.5 py-0.5">Live rooms</span>
          <span className="rounded border border-edge bg-panel px-1.5 py-0.5">Saved boards</span>
          <span className="rounded border border-edge bg-panel px-1.5 py-0.5">Debriefs</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            tabIndex={0}
            type="button"
            onClick={() => openAuthDialog({ tab: 'signup', source: 'interview-sessions' })}
            className={cn(
              'inline-flex w-fit items-center gap-1 border border-edge px-1.5 py-1 text-ink2 hover:bg-panel',
              RADIUS_CTRL,
              chromeText.xs,
            )}
          >
            Sign in free
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => enterCanvas({ view: 'ideas' })}
            className={cn(
              'inline-flex w-fit items-center gap-1 px-1.5 py-1 text-ink2 hover:bg-panel hover:text-ink',
              RADIUS_CTRL,
              chromeText.xs,
            )}
          >
            Open your board on this device
          </button>
        </div>
      </div>
    );
  }
  if (listStatus === 'error') {
    return (
      <div className="interview-sessions-error flex flex-col gap-1.5 p-1">
        <span className={cn('flex items-center gap-1.5 text-muted-foreground', chromeText.sm)}>
          <AlertTriangleIcon className="h-3 w-3 shrink-0" style={{ color: 'var(--warn)' }} />
          Couldn’t load your past interviews.
        </span>
        <button
          tabIndex={0}
          type="button"
          onClick={() => void refresh()}
          className={cn(
            'inline-flex w-fit items-center gap-1 border border-edge px-1.5 py-1 text-ink2 hover:bg-panel',
            'interview-sessions__retry',
            RADIUS_CTRL,
            chromeText.xs,
          )}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="interview-sessions flex flex-col gap-1">
      {resumeError ? (
        <p
          className={cn(
            'interview-sessions__resume-error mb-1 flex items-center gap-1.5',
            chromeText.xs,
          )}
          role="alert"
          style={{ color: 'var(--warn)' }}
        >
          <AlertTriangleIcon className="h-3 w-3 shrink-0" />
          {resumeError}
        </p>
      ) : null}
      {items.length > 0 ? (
        <div
          className={cn(
            'mb-1 flex gap-2 border-b border-edge/60 pb-1.5 text-muted-foreground',
            chromeText.xs,
          )}
        >
          <span>
            Active{' '}
            <strong className="text-ink">{items.filter((s) => s.status !== 'ended').length}</strong>
          </span>
          <span>
            Ended{' '}
            <strong className="text-ink">{items.filter((s) => s.status === 'ended').length}</strong>
          </span>
          {total !== null && total > items.length ? (
            <span className="ml-auto">
              {items.length} of {total} loaded
            </span>
          ) : null}
        </div>
      ) : null}
      {items.length === 0 ? (
        <p
          className={cn(
            'interview-sessions__empty py-2 text-center text-muted-foreground',
            chromeText.xs,
          )}
        >
          No interviews yet. Start one from the Session panel.
        </p>
      ) : (
        items.map((s) => {
          const candidate = s.brief?.candidate?.trim();
          const context = [s.brief?.role?.trim(), s.brief?.company?.trim()]
            .filter(Boolean)
            .join(' · ');
          return (
            <div
              key={s.id}
              className={cn(
                'flex items-center gap-2 border border-edge bg-secondary px-2 py-1.5',
                'interview-sessions__item',
                RADIUS_CTRL,
              )}
            >
              <span className="min-w-0 flex-1">
                <span
                  className={cn('interview-sessions__title block truncate text-ink', chromeText.sm)}
                >
                  {candidate || s.title}
                </span>
                <span
                  className={cn(
                    'interview-sessions__meta block truncate text-muted-foreground',
                    chromeText.xs,
                  )}
                >
                  {context ? `${context} · ` : ''}
                  {s.status === 'ended' ? 'Ended' : 'Active'} · {relativeTime(s.updatedAt)}
                </span>
              </span>
              <button
                tabIndex={0}
                type="button"
                onClick={() => void resume(s)}
                disabled={
                  resumingId !== null || isCollaborating || (s.status !== 'ended' && !s.roomCode)
                }
                aria-label={
                  s.status === 'ended' || s.roomCode ? undefined : 'No room bound to this session'
                }
                className={cn(
                  'inline-flex items-center gap-1 border border-edge px-1.5 py-1 text-ink2 hover:bg-panel disabled:opacity-40',
                  'interview-sessions__resume',
                  RADIUS_CTRL,
                  chromeText.xs,
                )}
              >
                {resumingId === s.id ? (
                  <Loader2Icon className="h-3 w-3 animate-spin" />
                ) : s.status === 'ended' ? (
                  <RotateCcwIcon className="h-3 w-3" />
                ) : (
                  <LogInIcon className="h-3 w-3" />
                )}
                {s.status !== 'ended' ? 'Resume' : s.purpose === 'study' ? 'Reopen' : 'Review'}
              </button>
            </div>
          );
        })
      )}
      {total !== null && items.length < total ? (
        <button
          tabIndex={loadingMore ? -1 : 0}
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className={cn(
            'mt-1 inline-flex w-fit items-center gap-1 self-center border border-edge px-1.5 py-1 text-ink2 hover:bg-panel disabled:opacity-40',
            'interview-sessions__more',
            RADIUS_CTRL,
            chromeText.xs,
          )}
        >
          {loadingMore ? <Loader2Icon className="h-3 w-3 animate-spin" /> : null}
          {loadingMore ? 'Loading…' : 'Load more'}
        </button>
      ) : null}
    </div>
  );
}

export const SESSIONS_LIST_WIDGET: CanvasWidget = {
  id: 'interview-sessions',
  // The list includes ACTIVE sessions (it renders an "Active N" counter), so
  // "Past interviews" named a narrower set than it shows.
  title: 'Interviews',
  icon: <CalendarClockIcon className="h-3 w-3" />,
  tab: 'more',
  order: 55,
  Body: SessionsListBody,
};
