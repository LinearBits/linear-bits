import { TransportClock } from './console/TransportClock';
import { RoomRoster } from './console/RoomRoster';
import { AdmissionRoster } from './console/AdmissionRoster';
import { SessionActions } from './console/SessionActions';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { cn } from '@/lib/utils/cn';

/**
 * Thin HUD adapter for non-console live interviews.
 * Reuses Studio primitives (clock, roster, session actions) — no second
 * timer/presence/lock implementation.
 */
export function InterviewHud() {
  const { isCollaborating, isHost, session } = useCanvasCollab();
  if (!isCollaborating || session.kind !== 'interview') return null;

  return (
    <div
      role="region"
      aria-label="Interview controls"
      className="interview-hud pointer-events-none absolute left-1/2 top-3 z-30 flex w-max max-w-[min(92vw,720px)] -translate-x-1/2 flex-col items-center gap-1.5"
      data-testid="studio-hud"
    >
      <div
        className={cn(
          'interview-hud__bar pointer-events-auto flex items-center gap-1.5 rounded-theme border border-border/80 bg-card/90 backdrop-blur-md supports-[backdrop-filter]:bg-card/75 p-1 shadow-theme-sm transition-all duration-200',
        )}
      >
        <TransportClock compact />
        <span className="h-5 w-px shrink-0 bg-border" aria-hidden />
        <RoomRoster showStatus max={5} />
        <span className="h-5 w-px shrink-0 bg-border" aria-hidden />
        <SessionActions compact showRoomCode />
      </div>
      {isHost && session.sessionId ? (
        <div className="pointer-events-auto">
          <AdmissionRoster compact />
        </div>
      ) : null}
    </div>
  );
}
