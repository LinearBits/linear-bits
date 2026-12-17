import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { recordEngagement } from '@/lib/analytics/engagement';
import {
  Check,
  Copy,
  Eye,
  LayoutTemplate,
  Link2,
  LogOut,
  Radio,
  RefreshCw,
  UserCheck,
  Users,
} from 'lucide-react';
import { useBoard } from '@/surfaces/collaboration/board';
import { QRCodeSVG } from 'qrcode.react';
import { writeClipboardText } from '@/platform/clipboard';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { getLiveCatalog, useCatalogItem } from '@/content/catalogStore';
import { useWorkspaceAppearance, useWorkspaceDir, useWorkspaceNavigation } from '@/store/workspace';

import { buildInviteUrl, type ShareState } from '@/store/navigation/shareState';
import { chromeText } from '@/shell/chromeUi';
import { Chip, RADIUS_CTRL, RADIUS_SHELL } from '@/components/shared/nodeui';
import type { CanvasWidget } from '@/lib/canvas/widgetTypes';
import {
  GO_LIVE_SIGN_IN_HINT,
  GO_LIVE_SIGN_IN_LABEL,
  openGoLiveSignIn,
  useIsAnonymousHost,
} from '@/hooks/anonymousHost';
import { buildInterviewBoardNodes, mergeInterviewNodes } from '@/core/interviewLayout';
import { buildInterviewInvite } from '@/surfaces/collaboration/collab/useInterviewInviteUrl';
import type { PanelFlowNode } from '@/lib/canvas/panelTypes';
import { normalizeRoomCode, type RoomStatus } from '@/surfaces/collaboration/realtime';
import { ConnectionDot } from '@/components/shared';
import { useCanvasCollab } from './CanvasCollabProvider';
import { SessionRoster } from './CollabSessionRoster';
import { MIN_ROOM_CODE_LENGTH } from './state/useSessionState';
import { isImeComposing } from '@/lib/utils/keyboard';

/** Longest room code a room is reached by (interview REST codes run 8–32). */
const MAX_ROOM_CODE_LENGTH = 32;

/** Map the room's lifecycle status onto the ConnectionDot's tri-state tone. */
function roomDotStatus(status: RoomStatus): 'open' | 'connecting' | 'closed' | 'error' {
  if (status === 'open') return 'open';
  if (status === 'connecting') return 'connecting';
  if (status === 'error' || status === 'full') return 'error';
  return 'closed';
}

/**
 * What the status line says while the relay is not open. The relay's own
 * reason wins when it has one: "Connection error" told a host nothing, while
 * "You joined this room from another device or tab" says exactly why.
 */
function roomStatusLabel(status: RoomStatus, error: string | null = null): string {
  if (status !== 'open' && error) return error;
  switch (status) {
    case 'connecting':
      return 'Reconnecting…';
    case 'error':
      return 'Connection error';
    case 'full':
      return 'Room full';
    default:
      return 'Disconnected';
  }
}

/**
 * Whether Reconnect is offered. After the automatic reconnects give up the
 * room sits in `error`/`closed` with only Leave to click, and `retry` is the
 * way back — unless the seat was taken by a newer tab, where reconnecting
 * would evict that tab in turn.
 */
function offersReconnect(status: RoomStatus, seatReplaced: boolean): boolean {
  return (status === 'error' || status === 'closed') && !seatReplaced;
}

const CollabInviteQr = memo(function CollabInviteQr({ url }: { url: string }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2 border border-border-default bg-surface-75 p-3',
        'collab-session__qr',
        RADIUS_SHELL,
      )}
    >
      <QRCodeSVG
        value={url}
        size={128}
        bgColor="transparent"
        fgColor="currentColor"
        className="text-ink"
      />
      <span className={cn('text-center text-ink3', chromeText.xs)}>Scan to join the session</span>
    </div>
  );
});

function SessionBody() {
  const collab = useCanvasCollab();
  const { activeItemId, mode, enterCanvas } = useWorkspaceNavigation();
  const { theme, palette, themePreset } = useWorkspaceAppearance();
  const dir = useWorkspaceDir();
  const { setNodes } = useBoard();

  const {
    startSession,
    startInterviewSession,
    joinSession,
    leaveSession,
    retry,
    room,
    self,
    players,
    spectators,
    session,
    isHost,
    status,
    error,
    seatReplaced,
    signInRefused,
  } = collab;
  const joinId = useId();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [interviewBusy, setInterviewBusy] = useState(false);
  const [boardBusy, setBoardBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  // One start at a time: each button only disabled itself, so a second click on
  // another while the first was still minting opened a second room (and spent a
  // second board from the host's allowance).
  const starting = busy || interviewBusy || boardBusy;
  const { copied, markCopied } = useCopyFeedback(1600);
  const { copied: inviteCopied, markCopied: markInviteCopied } = useCopyFeedback(1600);
  const [showQr, setShowQr] = useState(false);

  const activeItem = useCatalogItem(activeItemId);
  const canInterview = !!activeItem?.pluginId;
  // Hosting needs an account: the freeform room's collab token and the
  // interview session's row are both refused to an anonymous profile.
  const signInRequired = useIsAnonymousHost();

  const isInterview = session.kind === 'interview';
  const joinedRooms = useRef(new Set<string>());
  useEffect(() => {
    if (status !== 'open' || !room || isHost || joinedRooms.current.has(room)) return;
    joinedRooms.current.add(room);
    recordEngagement('collaboration_joined', {
      section: 'collaboration',
      feature: 'collaboration',
    });
    if (isInterview)
      recordEngagement('interview_started', {
        section: 'interview',
        feature: 'interview',
        problemId: activeItemId ?? undefined,
      });
  }, [activeItemId, isHost, isInterview, room, status]);
  const shareBase = useMemo<ShareState>(
    () => ({
      ...(isInterview && activeItemId ? { item: activeItemId } : {}),
      focus: (isInterview && activeItemId ? 'problem' : 'canvas') as 'problem' | 'canvas',
      mode,
      theme,
      palette,
      themePreset,
      dir,
      sessionKind: (isInterview ? 'interview' : 'collab') as 'interview' | 'collab',
    }),
    [isInterview, activeItemId, mode, theme, palette, themePreset, dir],
  );

  // Interview invites route through the ONE policy in `buildInterviewInvite`:
  // room + token (+ problem focus) only. This used to build its own URL from
  // `shareBase`, which bakes the HOST's theme, palette, preset, direction and
  // mode onto the candidate — and produced a different URL from the transport
  // bar's identically-labelled "Copy invite link".
  const invite = useMemo(() => {
    if (!room) return '';
    return isInterview
      ? buildInterviewInvite({
          room,
          guestToken: session.guestToken,
          // The SESSION's focused problem, exactly as `useInterviewInviteUrl`
          // reads it. Passing the local `activeItemId` here would pin the
          // candidate to whatever the host happens to have open, so the two
          // identically-labelled "Copy invite link" controls could still
          // differ — which is the defect this routing was meant to close.
          problemId: session.activeProblemId || undefined,
          activeItemId,
        })
      : buildInviteUrl({ ...shareBase, sessionKind: 'collab' }, room);
  }, [room, isInterview, session.guestToken, session.activeProblemId, activeItemId, shareBase]);

  // An interview start rejects when the room server is unreachable, the account
  // may not host, or the room code is taken. Each of those errors is written
  // for the host to read, and with no catch the button just went quiet.
  const reportStartFailure = (err: unknown) => {
    setStartError(
      err instanceof Error && err.message ? err.message : 'Could not start the session. Try again.',
    );
  };

  const start = async () => {
    if (starting) return;
    setBusy(true);
    setStartError(null);
    try {
      await startSession();
      recordEngagement('collaboration_started', {
        section: 'collaboration',
        feature: 'collaboration',
      });
    } catch (err) {
      reportStartFailure(err);
    } finally {
      setBusy(false);
    }
  };

  const startInterview = async () => {
    if (!canInterview || starting) return;
    setInterviewBusy(true);
    setStartError(null);
    try {
      await startInterviewSession(activeItemId);
      recordEngagement('interview_started', {
        section: 'interview',
        feature: 'interview',
        problemId: activeItemId ?? undefined,
      });
    } catch (err) {
      reportStartFailure(err);
    } finally {
      setInterviewBusy(false);
    }
  };

  const startInterviewBoard = async () => {
    if (starting) return;
    setBoardBusy(true);
    setStartError(null);
    try {
      enterCanvas();
      if (canInterview) {
        await startInterviewSession(activeItemId);
        recordEngagement('interview_started', {
          section: 'interview',
          feature: 'interview',
          problemId: activeItemId ?? undefined,
        });
      } else {
        await startSession();
        recordEngagement('collaboration_started', {
          section: 'collaboration',
          feature: 'collaboration',
        });
      }
      const newNodes = buildInterviewBoardNodes({
        includeNotes: canInterview,
        includeProblem: canInterview,
        ...(canInterview && activeItemId ? { problemId: activeItemId } : {}),
      });
      setNodes((prev) => mergeInterviewNodes(prev as PanelFlowNode[], newNodes));
    } catch (err) {
      reportStartFailure(err);
    } finally {
      setBoardBusy(false);
    }
  };

  // joinSession drops anything shorter without a word, so gate the button on the
  // same normalized length instead of letting the click land nowhere.
  const canJoin = normalizeRoomCode(code).length >= MIN_ROOM_CODE_LENGTH;

  const join = () => {
    if (canJoin) joinSession(code.trim());
  };

  const copy = async () => {
    if (!room) return;
    try {
      await writeClipboardText(room);
      markCopied();
    } catch {
      /* clipboard blocked; code is still visible */
    }
  };

  const [inviteCopyError, setInviteCopyError] = useState(false);
  const copyInvite = async () => {
    if (!invite) return;
    try {
      await writeClipboardText(invite);
      setInviteCopyError(false);
      markInviteCopied();
    } catch {
      setInviteCopyError(true);
    }
  };

  // Gated on the ROOM, not on `isCollaborating`. A dropped socket clears
  // `isCollaborating` while the room is still joined, so the widget silently
  // swapped back to the "Start collaborating" setup form — and every
  // reconnecting / error / room-full string below became unreachable.
  if (!room) {
    return (
      <div className="collab-session collab-session--setup flex flex-col gap-2">
        {signInRequired ? (
          <>
            <button
              type="button"
              onClick={openGoLiveSignIn}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 bg-accent px-2.5 py-1.5 font-medium text-[var(--accent-contrast)] transition-opacity hover:opacity-90',
                'collab-session__primary min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
                RADIUS_CTRL,
                chromeText.sm,
              )}
            >
              <Radio className="h-3 w-3" />
              {GO_LIVE_SIGN_IN_LABEL}
            </button>
            <p className={cn('collab-session__hint text-ink3', chromeText.xs)}>
              {GO_LIVE_SIGN_IN_HINT}
            </p>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void start()}
              disabled={starting}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 bg-accent px-2.5 py-1.5 font-medium text-[var(--accent-contrast)] transition-opacity hover:opacity-90 disabled:opacity-40',
                'collab-session__primary min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
                RADIUS_CTRL,
                chromeText.sm,
              )}
            >
              <Radio className="h-3 w-3" />
              Start collaborating
            </button>
            <button
              type="button"
              onClick={() => void startInterview()}
              disabled={starting || !canInterview}
              aria-label={canInterview ? undefined : 'Start interview — open a problem first'}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 border border-edge bg-panel2 px-2.5 py-1.5 font-medium text-ink2 transition-colors hover:border-accent hover:text-accent disabled:opacity-40',
                'collab-session__secondary min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
                RADIUS_CTRL,
                chromeText.sm,
              )}
            >
              <UserCheck className="h-3 w-3" />
              Start interview
            </button>
            {!canInterview ? (
              <p className="text-xs leading-snug text-ink2">
                Open a problem to start an interview with it.
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => void startInterviewBoard()}
              disabled={starting}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 border border-accent/40 bg-accent/10 px-2.5 py-1.5 font-medium text-accent transition-colors hover:bg-accent/15 disabled:opacity-40',
                'collab-session__board min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
                RADIUS_CTRL,
                chromeText.sm,
              )}
            >
              <LayoutTemplate className="h-3 w-3" />
              Start interview board
            </button>
            <p className={cn('collab-session__hint text-ink3', chromeText.xs)}>
              Opens a whiteboard and shared code editor
              {canInterview ? ` for “${activeItem?.title ?? activeItemId}”.` : '.'}
            </p>
          </>
        )}
        {startError ? (
          <p role="alert" className={cn('collab-session__error text-bad', chromeText.xs)}>
            {startError}
          </p>
        ) : null}
        {signInRequired ? (
          // An invited candidate arrives through a tokened link (GuestNameGate);
          // a bare code can only reach a freeform room whose collab token mint
          // refuses an anonymous profile, so the field would join a room that
          // never syncs.
          <p className={cn('collab-session__join-hint text-ink3', chromeText.xs)}>
            Have an invite link? Open it to join.
          </p>
        ) : (
          <div className="mt-1 flex flex-col gap-1.5 border-t border-edge pt-3">
            <label htmlFor={joinId} className="text-xs font-medium text-ink2">
              Join code
            </label>
            <div className="collab-session__join flex items-center gap-1.5">
              <input
                id={joinId}
                aria-label="Join code"
                dir="ltr"
                minLength={MIN_ROOM_CODE_LENGTH}
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                value={code}
                // Normalized before it is capped: cutting the raw text first kept
                // only part of a pasted code (a leading space, `ABCD-EFGH-JKLM`)
                // and joined, or opened, a different room. The field shows the
                // code exactly as it will be joined.
                onChange={(e) =>
                  setCode(normalizeRoomCode(e.target.value).slice(0, MAX_ROOM_CODE_LENGTH))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isImeComposing(e)) join();
                }}
                placeholder="Join code"
                className={cn(
                  'min-w-0 flex-1 border bg-panel2 px-2 py-1.5 font-mono uppercase text-ink outline-none transition-colors placeholder:text-ink3 placeholder:normal-case focus:border-accent',
                  canJoin ? 'border-accent/60' : 'border-edge',
                  'collab-session__input min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
                  RADIUS_CTRL,
                  chromeText.sm,
                )}
              />
              <button
                type="button"
                onClick={join}
                disabled={!canJoin}
                aria-label={
                  canJoin
                    ? undefined
                    : `Join — codes are at least ${MIN_ROOM_CODE_LENGTH} characters`
                }
                className={cn(
                  'shrink-0 px-2.5 py-1.5 font-medium transition-all active:scale-95 disabled:opacity-40',
                  canJoin
                    ? 'bg-accent text-[var(--accent-contrast)] shadow-theme-xs'
                    : 'bg-panel2 text-ink2',
                  'collab-session__join-button min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
                  RADIUS_CTRL,
                  chromeText.sm,
                )}
              >
                Join
              </button>
            </div>
            {code && !canJoin ? (
              <p role="status" className="text-xs text-ink2">
                Enter at least {MIN_ROOM_CODE_LENGTH} characters.
              </p>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  // `players` is the server roster and already includes you; `peers` is the
  // subset of those players currently broadcasting presence. Adding all three
  // told a solo host "2 live" and double-counted every guest. Spectators sit in
  // their own roster and are in the room all the same: they are counted, and
  // listed as a second group below.
  const live = players.length + spectators.length || 1;
  const others = players.filter((player) => player.id !== self?.id);
  const watching = spectators.filter((peer) => peer.id !== self?.id);

  return (
    <div className="collab-session collab-session--live flex flex-col gap-2">
      <div className="collab-session__room flex flex-wrap items-center gap-1.5 rounded-md border border-edge bg-panel p-1.5">
        <span
          dir="ltr"
          className={cn(
            'collab-session__code min-w-20 flex-1 select-all break-all font-mono font-semibold tracking-[0.13em] text-ink',
            chromeText.base,
          )}
        >
          {room}
        </span>
        <Tooltip label="Copy code">
          <button
            type="button"
            onClick={() => void copy()}
            aria-label="Copy code"
            className={cn(
              'grid size-9 place-items-center text-ink3 pointer-coarse:size-11 transition-colors hover:text-ink',
              'collab-session__icon-button',
              RADIUS_CTRL,
            )}
          >
            {copied ? <Check className="h-3 w-3 text-good" /> : <Copy className="h-3 w-3" />}
          </button>
        </Tooltip>
        <button
          type="button"
          onClick={() => {
            if (status === 'open')
              recordEngagement('collaboration_left', {
                section: 'collaboration',
                feature: 'collaboration',
              });
            leaveSession();
          }}
          className={cn(
            'inline-flex items-center gap-1 px-2 py-1 font-medium text-bad transition-colors hover:bg-badbg',
            'collab-session__leave min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
            RADIUS_CTRL,
            chromeText.xs,
          )}
        >
          <LogOut className="h-3 w-3" />
          Leave
        </button>
        <Tooltip label="Copy invite link">
          <button
            type="button"
            onClick={() => void copyInvite()}
            aria-label="Copy invite link"
            className={cn(
              'inline-flex items-center gap-1 px-2 py-1 font-medium text-ink2 transition-colors hover:bg-panel2 hover:text-ink',
              'collab-session__invite min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
              RADIUS_CTRL,
              chromeText.xs,
            )}
          >
            {inviteCopied ? <Check className="h-3 w-3 text-good" /> : <Link2 className="h-3 w-3" />}
            Invite link
          </button>
        </Tooltip>
        {inviteCopyError && invite ? (
          <label
            className={cn('flex min-w-0 basis-full flex-col gap-0.5 text-ink3', chromeText.xs)}
          >
            <span role="alert">Couldn’t copy. Select the link:</span>
            <input
              readOnly
              value={invite}
              aria-label="Invite link"
              onFocus={(event) => event.currentTarget.select()}
              className="min-w-0 rounded border border-edge bg-bg px-1.5 py-0.5 text-ink"
            />
          </label>
        ) : null}
        <button
          type="button"
          onClick={() => setShowQr((v) => !v)}
          aria-pressed={showQr}
          aria-label={showQr ? 'Hide invite QR code' : 'Show invite QR code'}
          className={cn(
            'inline-flex items-center gap-1 px-2 py-1 font-medium text-ink2 transition-colors hover:bg-panel2 hover:text-ink',
            'collab-session__qr-toggle min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
            RADIUS_CTRL,
            chromeText.xs,
          )}
        >
          QR
        </button>
      </div>

      <span role="status" className="sr-only">
        {inviteCopied ? 'Invite link copied' : copied ? 'Room code copied' : ''}
      </span>
      {showQr && invite ? <CollabInviteQr url={invite} /> : null}

      <div
        className="collab-session__live flex flex-wrap items-center gap-1.5 text-ink2"
        role="status"
        aria-live="polite"
      >
        <ConnectionDot status={roomDotStatus(status)} />
        {status === 'open' ? (
          <>
            <Eye className="h-3 w-3" />
            <span
              className={cn(
                'rounded-full border border-edge bg-panel2 px-2 py-0.5 font-mono text-xs text-ink2 shadow-theme-xs',
                chromeText.xs,
              )}
            >
              {live} live
            </span>
          </>
        ) : (
          <span className={chromeText.xs}>{roomStatusLabel(status, error)}</span>
        )}
        {signInRefused ? (
          // The relay keeps this board to signed-in accounts: retrying cannot help.
          <button
            type="button"
            onClick={openGoLiveSignIn}
            className={cn(
              'ms-auto inline-flex items-center gap-1 px-2 py-0.5 font-medium text-accent transition-colors hover:bg-accentbg',
              'collab-session__retry min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
              RADIUS_CTRL,
              chromeText.xs,
            )}
          >
            Sign in
          </button>
        ) : offersReconnect(status, seatReplaced) ? (
          <button
            type="button"
            onClick={retry}
            className={cn(
              'ms-auto inline-flex items-center gap-1 px-2 py-0.5 font-medium text-accent transition-colors hover:bg-accentbg',
              'collab-session__retry min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
              RADIUS_CTRL,
              chromeText.xs,
            )}
          >
            <RefreshCw className="h-3 w-3" />
            Reconnect
          </button>
        ) : null}
      </div>

      {session.kind === 'interview' && session.activeProblemId ? (
        <Chip tone="accent" mono className={cn('!px-2 !py-0.5', chromeText.xs)}>
          Interview ·{' '}
          {getLiveCatalog().getItem(session.activeProblemId)?.title ?? session.activeProblemId}
        </Chip>
      ) : null}

      <SessionRoster self={self} others={others} watching={watching} />
    </div>
  );
}

export const COLLAB_SESSION_WIDGET: CanvasWidget = {
  id: 'collab-session',
  title: 'Session',
  icon: <Users className="h-3 w-3" />,
  tab: 'more',
  order: 10,
  defaultOpen: true,
  Body: SessionBody,
};
