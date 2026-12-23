import { useCallback, useMemo, useState } from 'react';
import { MessageSquarePlusIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useCanvasFrame, useCanvasStatic } from '@/surfaces/collaboration/canvas/CanvasContext';
import { commentsForFrame } from '@/surfaces/collaboration/collab/frameComments';
import { useFrameComments } from '@/surfaces/collaboration/collab/useFrameComments';
import { MAX_COMMENT_CHARS } from '@/surfaces/collaboration/collab/state/useCommentState';
import { CHROME_BTN } from '@/shell/chromeMetrics';
import { RADIUS_CTRL, nodeText } from '@/components/shared/nodeui';
import { isImeComposing } from '@/lib/utils/keyboard';

/** Frame-anchored comments — localStorage solo, Yjs-synced in live rooms. */
export function FrameCommentsBlock({ className }: { className?: string }) {
  const { plugin } = useCanvasStatic();
  const { player } = useCanvasFrame();
  const pluginId = plugin.meta.id;
  const { comments, mode, canComment, addComment } = useFrameComments(pluginId);

  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  // The frame a note is about is the one on screen when the learner starts
  // typing it. Playback keeps running while they type, and reading the index at
  // Enter pinned the note (for everyone, in a room) frames past the one meant.
  const [draftFrame, setDraftFrame] = useState<number | null>(null);
  // A timeline that changed under the draft (another sample input) drops the pin.
  const targetFrame = draftFrame !== null && draftFrame < player.total ? draftFrame : player.index;

  const frameComments = useMemo(
    () => commentsForFrame(comments, targetFrame),
    [comments, targetFrame],
  );

  const changeDraft = useCallback(
    (next: string) => {
      setDraft(next);
      if (!next.trim()) setDraftFrame(null);
      else setDraftFrame((frame) => frame ?? player.index);
    },
    [player.index],
  );

  const submit = useCallback(() => {
    const body = draft.trim();
    if (!body || !canComment) return;
    addComment({ frameIndex: targetFrame, body });
    setDraft('');
    setDraftFrame(null);
  }, [draft, canComment, addComment, targetFrame]);

  if (mode === 'unavailable') return null;

  const shared = mode === 'shared';

  return (
    <div className={cn('frame-comments flex flex-col gap-1.5', className)}>
      <Tooltip
        label={shared ? 'Synced with collaborators' : 'Saved locally on this device'}
        className="self-start"
      >
        <button
          tabIndex={0}
          type="button"
          onClick={() => setOpen((o) => !o)}
          className={cn(
            `nodrag inline-flex items-center gap-1 px-1.5 py-0.5 text-ink2 hover:bg-panel2 hover:text-ink ${RADIUS_CTRL}`,
            CHROME_BTN,
            nodeText.xs,
          )}
          aria-label={
            shared
              ? 'Comment on this frame (synced with collaborators)'
              : 'Comment on this frame (saved locally on this device)'
          }
          aria-expanded={open}
        >
          <MessageSquarePlusIcon className="h-3 w-3" />
          Comment on this frame
          <span className="rounded border border-edge/60 px-1 font-medium uppercase tracking-wide text-ink3">
            {shared ? 'Shared' : 'Local'}
          </span>
          {frameComments.length > 0 && (
            <span className="rounded-full bg-panel2 px-1.5 font-mono text-ink3">
              {frameComments.length}
            </span>
          )}
        </button>
      </Tooltip>
      {open && (
        <div className="flex flex-col gap-1.5 rounded-md border border-edge/60 bg-panel2/40 p-2">
          <p className={cn('font-medium uppercase tracking-wide text-ink3', nodeText.xs)}>
            {!canComment
              ? 'View only — comments are off for your seat'
              : shared
                ? 'Synced with everyone in this room'
                : 'Local only — not synced to collaborators'}
          </p>
          {frameComments.length === 0 ? (
            <p className={cn('text-ink3', nodeText.xs)}>No comments on this frame yet.</p>
          ) : (
            <ul className="flex max-h-28 flex-col gap-1 overflow-auto">
              {frameComments.map((c) => (
                <li key={c.id} className={cn('leading-snug text-ink2', nodeText.xs)}>
                  <span className="font-medium text-ink3">{c.authorName}: </span>
                  {c.body}
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-1">
            <input
              value={draft}
              maxLength={MAX_COMMENT_CHARS}
              disabled={!canComment}
              onChange={(e) => changeDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isImeComposing(e)) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={
                canComment ? `Note on frame ${targetFrame + 1}…` : 'Comments are off for your seat'
              }
              className={cn(
                'nodrag min-w-0 flex-1 rounded border border-edge bg-panel px-1.5 py-0.5 text-ink outline-none focus:border-accent disabled:opacity-40',
                nodeText.xs,
              )}
              aria-label="Frame comment"
            />
            <button
              tabIndex={0}
              type="button"
              onClick={submit}
              disabled={!canComment || !draft.trim()}
              aria-label={`Add note to frame ${targetFrame + 1}`}
              className={cn(
                'nodrag rounded border border-edge px-2 py-0.5 text-ink2 hover:bg-panel disabled:opacity-40',
                nodeText.xs,
              )}
            >
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
