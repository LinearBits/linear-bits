/**
 * Banners for this screen's share modes (audience preview, screen-share safe),
 * each with its way out, and — for a guest who may not edit — what they may
 * do. Also applies the host's saved share settings to a room that starts
 * without any.
 */
import { EyeIcon, MessageSquareIcon, MonitorUpIcon, XIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { GUEST_ACCESS_SELF, boardLockedFor, boardSharePolicyOf } from './boardSharePolicy';
import { setAudiencePreview, setScreenSafe, useBoardShareView } from './boardShareView';
import { useApplyShareDefaults } from './IdeaBoardLiveSharePanel';
import './idea-board-share.css';

export function BoardShareStatus() {
  const runtime = useAppRuntime();
  useApplyShareDefaults();
  const collab = useCanvasCollabOptional();
  const { audiencePreview, screenSafe } = useBoardShareView();
  const guest = !!collab?.isCollaborating && !collab.isHost;
  const access = !guest
    ? null
    : collab?.role === 'spectator'
      ? 'view'
      : boardSharePolicyOf(collab?.session).guestAccess;
  // Editing is the plain case; a guest who can only comment, or a spectator who
  // only watches, is told so (a lock is announced by the board's own lock banner).
  const limited =
    (access === 'comment' || access === 'view') && !boardLockedFor(collab?.session) ? access : null;
  if (!audiencePreview && !screenSafe && !limited) return null;
  return (
    <div className="idea-share-status" role="status" aria-live="polite">
      {limited ? (
        <span className="idea-share-status__pill" data-mode="access" data-access={limited}>
          {limited === 'comment' ? (
            <MessageSquareIcon size={13} aria-hidden />
          ) : (
            <EyeIcon size={13} aria-hidden />
          )}
          {GUEST_ACCESS_SELF[limited]}
        </span>
      ) : null}
      {audiencePreview ? (
        <span className="idea-share-status__pill" data-mode="audience">
          <EyeIcon size={13} aria-hidden />
          Audience view — what guests see
          <button
            tabIndex={0}
            type="button"
            aria-label="Leave audience view"
            onClick={() => setAudiencePreview(false, runtime)}
          >
            <XIcon size={12} aria-hidden />
          </button>
        </span>
      ) : null}
      {screenSafe ? (
        <span className="idea-share-status__pill" data-mode="safe">
          <MonitorUpIcon size={13} aria-hidden />
          Screen-share safe
          <button
            tabIndex={0}
            type="button"
            aria-label="Turn off screen-share safe"
            onClick={() => setScreenSafe(false, runtime)}
          >
            <XIcon size={12} aria-hidden />
          </button>
        </span>
      ) : null}
    </div>
  );
}
