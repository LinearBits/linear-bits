import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  UserCheckIcon,
  UserXIcon,
  CalendarXIcon,
  HomeIcon,
  LayoutGridIcon,
  Loader2Icon,
  LogInIcon,
  RefreshCwIcon,
  WifiOffIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { Notice } from '@linearbits/design/components';
import { Button } from '@linearbits/shared/ui/formControls';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useInterviewGuestGate } from './useInterviewGuestGate';
import { clearGuestSessionContext, readGuestName } from '@/store/session/guestSessionStore';
import { clearGuestInviteToken } from '@/store/session/guestInviteToken';
import { isImeComposing } from '@/lib/utils/keyboard';

/**
 * Full-screen overlay shown to a guest opening an interview or study invite
 * link: collects a display name before joining, or explains that the session
 * is closed. Renders nothing for collab room links / after joining.
 */
export function GuestNameGate() {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const gate = useInterviewGuestGate();
  // A guest back after a reload finds the name they joined with (not sent until they Join).
  const [name, setName] = useState(readGuestName);
  const panelRef = useRef<HTMLDivElement>(null);
  // A closed or revoked invite has nothing to type into: without a way out the
  // trap held focus on a card with no controls, and the only exit was the
  // address bar. Those phases get a Home link and Escape leaves too. A full
  // navigation on purpose: it drops the guest's room state with the page. The
  // unreachable-server card has a Retry, but no more of a way out than they did.
  const deadEnd = gate.phase === 'closed' || gate.phase === 'denied' || gate.phase === 'error';
  const clearInvite = () => {
    clearGuestInviteToken(runtime);
    clearGuestSessionContext(runtime);
  };
  const leave = () => {
    clearInvite();
    window.location.assign('/');
  };
  const openLocalBoard = () => {
    clearInvite();
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    url.searchParams.delete('guestToken');
    url.searchParams.delete('sessionId');
    url.searchParams.delete('invite');
    window.location.assign(url.pathname + url.search + url.hash);
  };
  const canSignIn = Boolean(auth?.configured && auth.isAnonymous);
  // The name card is a way out too: an invite opened by mistake held a keyboard
  // user on a Join button alone.
  const escapable = deadEnd || gate.phase === 'name';
  useFocusTrap(gate.phase !== 'inactive', panelRef, escapable ? { onEscape: leave } : undefined);
  const homeAction = (
    <a
      href="/"
      onClick={(event) => {
        if (
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          clearInvite();
        }
      }}
      className={cn(
        'inline-flex w-min items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-3 py-1.5 font-medium text-ink hover:bg-muted',
        chromeText.sm,
      )}
    >
      <HomeIcon className="h-3.5 w-3.5" />
      Back to home
    </a>
  );
  const trimmed = name.trim();
  const canJoin = trimmed.length > 0;

  if (gate.phase === 'inactive' || typeof document === 'undefined') return null;

  const study = gate.purpose === 'study';
  // Interview and study invites share one link shape: until the server has
  // described the session, a closed link names neither.
  const roomLabel = study ? 'Study board' : gate.purpose === 'interview' ? 'Interview' : 'Session';
  const label =
    gate.phase === 'loading'
      ? gate.restoringHost
        ? `Restoring your ${roomLabel.toLowerCase()}`
        : 'Checking your invite'
      : gate.phase === 'error'
        ? "Can't reach the room"
        : gate.phase === 'waiting'
          ? gate.admitted
            ? gate.connectionSlow
              ? 'Still connecting to the room'
              : 'Joining the room'
            : 'Waiting for the host'
          : gate.phase === 'denied'
            ? 'Access removed'
            : gate.phase === 'closed'
              ? `${roomLabel} closed`
              : `Join “${gate.title}”`;

  // One root across every phase: useFocusTrap captures the node once, so
  // re-rooting per phase would leave the trap holding a detached element.
  // Portaled + fixed because the gate is mounted inside the canvas pane, whose
  // bounds exclude the transport bar and the dock toggles it must cover.
  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="guest-name-gate fixed inset-0 z-[85] grid place-items-center bg-bg/70 backdrop-blur-sm p-4"
    >
      {gate.phase === 'loading' ? (
        <span
          className={cn('inline-flex items-center gap-2 text-muted-foreground', chromeText.sm)}
          role="status"
        >
          <Loader2Icon className="h-4 w-4 animate-spin" />
          {label}…
        </span>
      ) : gate.phase === 'waiting' ? (
        <Notice
          badge={gate.admitted ? 'Connection' : 'Invite'}
          title={label}
          description={
            gate.admitted
              ? gate.connectionSlow
                ? 'The host admitted you, but the shared room has not connected. Try reconnecting.'
                : 'The host admitted you. Connecting to the shared room…'
              : study
                ? 'The board opens as soon as the host lets you in. Keep this tab open.'
                : 'The interviewer has your request. The room opens automatically once they admit you — keep this tab open.'
          }
          className="guest-name-gate__card w-[min(92vw,22rem)]"
          media={
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden />
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {gate.admitted ? (
                <Button variant="ghost" size="sm" onClick={gate.retryConnection}>
                  <RefreshCwIcon className="h-3.5 w-3.5" />
                  Reconnect
                </Button>
              ) : null}
              {homeAction}
            </div>
          }
        >
          <p role="status" className={cn('text-muted-foreground', chromeText.xs)}>
            {gate.admitted ? 'Admitted' : 'Requested'} as {name.trim() || 'a guest'}.
          </p>
          {gate.waitingCheckFailed ? (
            <p role="alert" className={cn('mt-1.5 text-warn', chromeText.xs)}>
              Can’t check room access right now. Retrying automatically.
            </p>
          ) : null}
        </Notice>
      ) : gate.phase === 'error' ? (
        <Notice
          badge="Connection"
          badgeTone="warning"
          title="Can't reach the room"
          description={
            gate.restoringHost
              ? `We couldn't load your saved ${roomLabel.toLowerCase()}. Try again in a moment.`
              : "We couldn't check your invite. Try again in a moment."
          }
          className="guest-name-gate__card w-[min(92vw,22rem)]"
          media={
            <div className="rounded-lg bg-warnbg p-2 text-warn">
              <WifiOffIcon className="h-4 w-4" aria-hidden />
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={gate.retry}
                className="w-min border border-border bg-card hover:bg-muted"
              >
                <RefreshCwIcon className="h-3.5 w-3.5" />
                Retry
              </Button>
              {homeAction}
            </div>
          }
        />
      ) : gate.phase === 'denied' ? (
        <Notice
          badge="Access"
          badgeTone="warning"
          title="Access removed"
          description="The host removed this account from the room. Ask the host if you need access again."
          className="guest-name-gate__card w-[min(92vw,22rem)]"
          media={
            <div className="rounded-lg bg-badbg p-2 text-bad">
              <UserXIcon className="h-4 w-4" aria-hidden />
            </div>
          }
          actions={homeAction}
        />
      ) : gate.phase === 'closed' ? (
        <Notice
          badge="Closed"
          badgeTone="warning"
          title={`${roomLabel} closed`}
          description={
            gate.restoringHost
              ? `This ${roomLabel.toLowerCase()} has ended. Start a new one from the board.`
              : `This ${roomLabel.toLowerCase()} link is no longer active. Ask the host for a new invite.`
          }
          className="guest-name-gate__card w-[min(92vw,26rem)]"
          media={
            <div className="rounded-lg bg-badbg p-2 text-bad">
              <CalendarXIcon className="h-4 w-4" aria-hidden />
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={openLocalBoard}
                className="shrink-0 whitespace-nowrap rounded-full border border-border bg-card px-3 py-1.5 hover:bg-muted"
              >
                <LayoutGridIcon className="h-3.5 w-3.5 shrink-0" />
                Open local board
              </Button>
              {canSignIn ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openAuthDialog({ tab: 'login', source: 'guest-gate-closed' })}
                  className="shrink-0 whitespace-nowrap rounded-full border border-border bg-card px-3 py-1.5 hover:bg-muted"
                >
                  <LogInIcon className="h-3.5 w-3.5 shrink-0" />
                  Sign in
                </Button>
              ) : null}
              {homeAction}
            </div>
          }
        />
      ) : (
        <Notice
          badge="Invite"
          title={`Join “${gate.title}”`}
          description={
            study
              ? 'Enter your name to collaborate with your study group.'
              : 'Enter your name so the interviewer knows who you are.'
          }
          className="guest-name-gate__card w-[min(92vw,22rem)]"
          media={
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <UserCheckIcon className="h-4 w-4" aria-hidden />
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={!canJoin || gate.submitting}
                aria-busy={gate.submitting}
                onClick={() => canJoin && !gate.submitting && gate.submit(trimmed)}
                className="w-min border border-border bg-card hover:bg-muted"
              >
                {gate.submitting ? (
                  <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserCheckIcon className="h-3.5 w-3.5" />
                )}
                {gate.submitting ? 'Joining…' : study ? 'Join board' : 'Join interview'}
              </Button>
              {homeAction}
            </div>
          }
        >
          <label htmlFor="guest-name-input" className="sr-only">
            Your name
          </label>
          <input
            id="guest-name-input"
            autoFocus
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 40))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e) && canJoin && !gate.submitting)
                gate.submit(trimmed);
            }}
            placeholder="Your name"
            className={cn(
              'w-full border border-edge bg-secondary px-2.5 py-2 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
              'guest-name-gate__input',
              RADIUS_CTRL,
              chromeText.sm,
            )}
          />
          {gate.submitError ? (
            <p role="alert" className={cn('mt-1.5 text-bad', chromeText.xs)}>
              {gate.submitError}
            </p>
          ) : null}
        </Notice>
      )}
    </div>,
    document.body,
  );
}
