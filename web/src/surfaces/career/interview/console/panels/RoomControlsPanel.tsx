import { useState, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { CheckIcon, CopyIcon, DownloadIcon, LockIcon, RefreshCwIcon } from 'lucide-react';
import { Notice, Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useWorkspaceNavigation } from '@/store/workspace';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { reopenInterviewSession, rotateInterviewToken } from '@/platform/api/interviewApi';
import { copyTextToClipboard } from '../../interviewControls';
import { buildInterviewInvite } from '@/surfaces/collaboration/collab/useInterviewInviteUrl';
import { AdmissionRoster } from '../AdmissionRoster';
import { setStudioOverlay } from '../studioStore';
import { StudioToggle } from '@/shell/studioPrimitives';
import { studioChrome } from '@/shell/studioChrome';
import { useStudioSessionActions, useStudioSessionData } from '../StudioSessionProvider';
import { BOARD_EXPORT_FORMATS, useBoardExport } from '../useBoardExport';
import { useTransientValue } from '@/hooks/useTransientValue';
import { hostPanel } from '../hostPanel';

function ErrorLine({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className={cn('interview-room-controls__error text-bad', chromeText.xs)}>
      {children}
    </p>
  );
}

export function RoomControlsBody() {
  const appRuntime = useAppRuntime();
  const { session, room, isHost, setLocked, setHostFollow, setSessionIdentity, players, self } =
    useCanvasCollab();
  const { activeItemId } = useWorkspaceNavigation();
  const { hasBoard, status: exportStatus, doExport } = useBoardExport();
  const sessionId = session.sessionId;
  const runtime = session.interviewRuntime;
  const { guestLinkEnabled, status } = useStudioSessionData();
  const { setGuestLinkEnabled, setStatus, patch } = useStudioSessionActions();

  const [copyState, flashCopyState] = useTransientValue<'idle' | 'copied' | 'failed'>('idle');
  const [busy, setBusy] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  // Rotating the link or switching it off sends admitted guests back to the
  // waiting room mid-interview: with anyone in the room, both ask first.
  const [confirmLink, setConfirmLink] = useState<'rotate' | 'disable' | null>(null);
  const guestsInRoom = (players ?? []).filter(
    (peer) => peer.role !== 'host' && peer.id !== self?.id,
  ).length;

  // Same policy as the transport bar's copy button (buildInterviewInvite):
  // room + token only, never the host theme — and without a guestToken the
  // link falls back to a plain room-code join instead of tripping
  // useInterviewGuestGate's hard token requirement.
  const invite = (guestToken: string | undefined) =>
    room
      ? buildInterviewInvite({
          room,
          guestToken,
          problemId: session.activeProblemId || undefined,
          activeItemId,
        })
      : '';
  const inviteUrl = invite(session.guestToken);

  const copyInvite = async (url = inviteUrl) => {
    if (!url) return;
    const ok = await copyTextToClipboard(url);
    flashCopyState(ok ? 'copied' : 'failed', ok ? 1600 : 4000);
  };

  const toggleLock = (v: boolean) => {
    setLocked(v);
    if (sessionId) patch({ canvasLocked: v }, 0);
  };

  const toggleLinkEnabled = (v: boolean) => {
    if (!v && guestsInRoom > 0 && confirmLink !== 'disable') {
      setConfirmLink('disable');
      return;
    }
    setConfirmLink(null);
    setGuestLinkEnabled(v);
    if (sessionId) patch({ guestLinkEnabled: v }, 0);
  };

  const rotate = async () => {
    if (!sessionId) return;
    if (guestsInRoom > 0 && confirmLink !== 'rotate') {
      setConfirmLink('rotate');
      return;
    }
    setConfirmLink(null);
    setBusy(true);
    setLinkError(null);
    const rotated = await rotateInterviewToken(sessionId);
    setBusy(false);
    if (!rotated.ok || !rotated.data) {
      setLinkError('The link couldn’t be rotated. Check your connection and try again.');
      return;
    }
    const next = rotated.data;
    setSessionIdentity({ guestToken: next.guestToken });
    if (room) await copyInvite(invite(next.guestToken));
  };

  const endOrReopen = async () => {
    if (!sessionId) return;
    if (status === 'active') {
      // Same wrap-up checklist confirm as the transport End button — ending
      // closes the room for the candidate, so no end path is one-click.
      setStudioOverlay('end', appRuntime);
      return;
    }
    setBusy(true);
    setLifecycleError(null);
    const r = await reopenInterviewSession(sessionId);
    setBusy(false);
    if (!r.ok) {
      setLifecycleError(
        r.usageLimit?.key === 'interview_boards'
          ? r.error
          : 'The interview couldn’t be reopened. Check your connection and try again.',
      );
      return;
    }
    setStatus('active');
    // Reopening mints a fresh guest token and revokes the old one: keeping the
    // stale token here made every invite copied after a reopen a dead link.
    if (r.data?.guestToken) setSessionIdentity({ guestToken: r.data.guestToken });
    setLocked(false);
    // Like toggleLock: guest write tokens are minted from the stored flag.
    patch({ canvasLocked: false }, 0);
  };

  // The host gate opens for debrief, where this body mounts without a host seat
  // and none of these controls have a room to act on. Returning null left a
  // styled header over an empty box, which reads as a broken panel — say why the
  // panel is empty instead. Guard stays here, after the hooks.
  if (!isHost) {
    return (
      <div className="interview-room-controls interview-room-controls--closed p-1">
        <Notice
          badge="Room"
          badgeTone="default"
          title="Room closed"
          description="The interview room has closed. Invite, lock, and lifecycle controls need a live session — board export lives in the Export tab, and scoring stays open in Review."
        />
      </div>
    );
  }

  // This panel is the INTERVIEW room, and the person on the other side is a
  // candidate — never a class of students. `isClassroomModeEnabled({hasHost:
  // true, …})` reduces to `isCollaborating`, so every live interview was shown
  // "Follow instructor" / "Students lock pan/zoom to your viewport".
  // The classroom variants of these toggles live on the canvas transport bars;
  // the room controls render the interview wording unconditionally.

  return (
    <div className="interview-room-controls flex flex-col gap-3">
      {/* Guest link */}
      <div className="interview-room-controls__section flex flex-col gap-1.5">
        <span className={cn('interview-room-controls__label', studioChrome.fieldLabel)}>
          Guest invite
        </span>
        <div className="interview-room-controls__invite flex items-center gap-1.5">
          <input
            readOnly
            aria-label="Guest invite link"
            value={inviteUrl}
            className={cn(
              'min-w-0 flex-1 border border-edge bg-secondary px-2 py-1 text-muted-foreground outline-none',
              'interview-room-controls__input',
              RADIUS_CTRL,
              chromeText.xs,
            )}
          />
          <Tooltip label={copyState === 'failed' ? 'Copy failed — try again' : 'Copy invite link'}>
            <button
              tabIndex={0}
              type="button"
              onClick={() => void copyInvite()}
              aria-label={
                copyState === 'failed'
                  ? 'Copy invite link — copy failed, try again'
                  : 'Copy invite link'
              }
              className={cn(
                'grid h-7 w-7 shrink-0 place-items-center border border-edge bg-secondary text-ink2 hover:text-ink',
                'interview-room-controls__copy',
                RADIUS_CTRL,
              )}
            >
              {copyState === 'copied' ? (
                <CheckIcon className="h-3.5 w-3.5 text-good" />
              ) : (
                <CopyIcon className={cn('h-3.5 w-3.5', copyState === 'failed' && 'text-bad')} />
              )}
            </button>
          </Tooltip>
        </div>
        {copyState === 'failed' ? (
          <ErrorLine>Copy failed — select the link above and copy it manually.</ErrorLine>
        ) : null}
        {session.guestToken ? (
          <>
            <StudioToggle
              label="Guest link enabled"
              checked={guestLinkEnabled}
              onChange={toggleLinkEnabled}
            />
            <button
              tabIndex={busy ? -1 : 0}
              type="button"
              onClick={() => void rotate()}
              disabled={busy}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 border border-edge bg-secondary px-2 py-1 font-medium text-ink2 hover:text-ink disabled:opacity-40',
                RADIUS_CTRL,
                chromeText.sm,
              )}
            >
              <RefreshCwIcon className="h-3 w-3" /> Rotate link
            </button>
            {confirmLink ? (
              <div
                role="alertdialog"
                aria-label={confirmLink === 'rotate' ? 'Rotate the link?' : 'Turn the link off?'}
                className={cn(
                  'flex flex-col gap-1.5 border border-warn/50 bg-warnbg px-2 py-1.5 text-warn',
                  RADIUS_CTRL,
                  chromeText.xs,
                )}
              >
                <p>
                  {guestsInRoom === 1 ? 'The guest in the room goes' : 'Guests in the room go'} back
                  to the waiting room until you admit them again.
                </p>
                <span className="flex gap-1.5">
                  <button
                    tabIndex={busy ? -1 : 0}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      confirmLink === 'rotate' ? void rotate() : toggleLinkEnabled(false)
                    }
                    className={cn(
                      'border border-warn/50 px-2 py-0.5 font-semibold disabled:opacity-40',
                      RADIUS_CTRL,
                    )}
                  >
                    {confirmLink === 'rotate' ? 'Rotate anyway' : 'Turn off'}
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => setConfirmLink(null)}
                    className={cn('px-2 py-0.5 text-ink2', RADIUS_CTRL)}
                  >
                    Cancel
                  </button>
                </span>
              </div>
            ) : null}
            {linkError ? <ErrorLine>{linkError}</ErrorLine> : null}
          </>
        ) : null}
      </div>

      {/* Self-gating: renders only for a collaborating host with guests to manage. */}
      <AdmissionRoster />

      <span className="interview-room-controls__divider h-px bg-edge" />

      {/* Room controls */}
      <div className="interview-room-controls__section flex flex-col gap-1">
        <StudioToggle
          label={
            <span className="inline-flex items-center gap-1">
              <LockIcon className="h-3 w-3" /> Lock board
            </span>
          }
          hint="Candidate becomes view-only"
          checked={!!runtime?.locked}
          onChange={toggleLock}
        />
        <StudioToggle
          label="Follow me"
          hint="Candidate's view tracks yours"
          checked={!!runtime?.hostFollow}
          onChange={setHostFollow}
        />
      </div>

      <span className="interview-room-controls__divider h-px bg-edge" />

      {/* Export + lifecycle */}
      <div className="interview-room-controls__exports flex items-center gap-1.5">
        {BOARD_EXPORT_FORMATS.map(({ id: fmt, label }) => (
          <button
            tabIndex={!hasBoard ? -1 : 0}
            key={fmt}
            type="button"
            onClick={() => doExport(fmt)}
            disabled={!hasBoard}
            aria-label={
              hasBoard
                ? `Download the board as ${label}`
                : `Download the board as ${label} — the board is empty`
            }
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1 border border-edge bg-secondary px-2 py-1 font-medium text-ink2 hover:text-ink disabled:opacity-40',
              RADIUS_CTRL,
              chromeText.sm,
            )}
          >
            <DownloadIcon className="h-3 w-3" /> {label}
          </button>
        ))}
      </div>
      {exportStatus ? (
        <p
          role="status"
          className={cn(
            exportStatus.includes('failed') || exportStatus.includes('empty')
              ? 'text-bad'
              : 'text-muted-foreground',
            chromeText.xs,
          )}
        >
          {exportStatus}
        </p>
      ) : null}
      {sessionId ? (
        <>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            onClick={() => void endOrReopen()}
            disabled={busy}
            aria-haspopup={status === 'active' ? 'dialog' : undefined}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 border px-2 py-1 font-medium disabled:opacity-40',
              RADIUS_CTRL,
              chromeText.sm,
              status === 'active'
                ? 'border-bad/40 bg-badbg text-bad hover:bg-bad/15'
                : 'border-edge bg-secondary text-ink2 hover:text-ink',
            )}
          >
            {status === 'active' ? 'End interview' : 'Reopen interview'}
          </button>
          {lifecycleError ? <ErrorLine>{lifecycleError}</ErrorLine> : null}
        </>
      ) : null}
    </div>
  );
}

export const InterviewRoomPanelBody = hostPanel('Room controls', RoomControlsBody);
