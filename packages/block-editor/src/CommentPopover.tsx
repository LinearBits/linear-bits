import { useEffect, useId, useRef, useState } from 'react';
import { MessageSquareIcon, XIcon, SendIcon, Trash2Icon } from 'lucide-react';
import type { Block } from './types';

interface BlockComment {
  id: string;
  text: string;
  user: string;
  timestamp: number;
}

function makeCommentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function clampPopoverPosition(top: number, left: number, width = 288, height = 360) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const effectiveHeight = Math.min(height, Math.max(200, vh - 24));
  return {
    top: Math.max(8, Math.min(top, Math.max(8, vh - effectiveHeight - 12))),
    left: Math.max(8, Math.min(left, Math.max(8, vw - width - 12))),
  };
}

interface CommentPopoverProps {
  block: Block;
  onUpdate: (updates: Partial<Block>) => void;
  /** `returnFocus`: closed from inside (Escape, X), so the caret goes back to the block. */
  onClose: (returnFocus: boolean) => void;
  position: { top: number; left: number };
  /** Shows the comments without a composer or delete buttons. */
  readOnly?: boolean;
}

export default function CommentPopover({
  block,
  onUpdate,
  onClose,
  position,
  readOnly = false,
}: CommentPopoverProps) {
  const [text, setText] = useState('');
  const headingId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // A press anywhere else closes it, leaving focus where that press puts it.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return;
      onCloseRef.current(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, []);

  const comments = Array.isArray(block.props?.comments)
    ? (block.props.comments as BlockComment[])
    : [];

  const handleAdd = () => {
    if (!text.trim()) return;
    const newComment: BlockComment = {
      id: makeCommentId(),
      text,
      user: 'Anonymous',
      timestamp: Date.now(),
    };
    onUpdate({
      props: {
        ...block.props,
        comments: [...comments, newComment],
      },
    });
    setText('');
  };

  const handleDelete = (id: string) => {
    onUpdate({
      props: { ...block.props, comments: comments.filter((c) => c.id !== id) },
    });
  };

  const clamped = clampPopoverPosition(position.top, position.left);

  return (
    <div
      ref={rootRef}
      data-block-comment-popover=""
      role="dialog"
      aria-modal="false"
      aria-labelledby={headingId}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          // Close only this popover, not a dialog hosting the editor.
          e.stopPropagation();
          onClose(true);
        }
      }}
      className="nodrag fixed z-[200] flex w-72 max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-xl border border-edge bg-panel text-ink shadow-2xl"
      style={{ top: clamped.top, left: clamped.left }}
    >
      <div className="flex items-center justify-between border-b border-edge bg-panel2/60 p-3">
        <h2
          id={headingId}
          className="flex items-center gap-2 text-sm font-semibold text-ink2"
        >
          <MessageSquareIcon className="w-4 h-4" aria-hidden="true" /> Comments
        </h2>
        <button
          tabIndex={0}
          type="button"
          aria-label="Close comments"
          onClick={() => onClose(true)}
          className="rounded p-1 text-ink3 hover:bg-panel2 hover:text-ink"
        >
          <XIcon className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-[100px] max-h-64 flex-1 space-y-3 overflow-y-auto p-3">
        {comments.length === 0 ? (
          <div className="my-4 text-center text-sm text-ink3">No comments yet.</div>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="rounded-lg bg-panel2/70 p-2.5">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-xs font-bold text-ink2">{c.user}</span>
                <span className="ms-auto text-[12px] text-ink3">
                  {new Date(c.timestamp).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
                {!readOnly && (
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label="Delete comment"
                    onClick={() => handleDelete(c.id)}
                    className="ms-1 rounded p-0.5 text-ink3 hover:text-bad"
                  >
                    <Trash2Icon className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
              <p className="whitespace-pre-wrap text-sm text-ink2">{c.text}</p>
            </div>
          ))
        )}
      </div>

      {!readOnly && (
        <div className="flex gap-2 border-t border-edge p-3">
          <input
            autoFocus
            aria-label="Add a comment"
            className="flex-1 rounded-md border border-edge bg-bg px-3 py-1.5 text-sm text-ink placeholder:text-ink3 focus:outline-none focus:ring-2 focus:ring-accent"
            placeholder="Add a comment..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleAdd();
              }
            }}
          />
          <button
            tabIndex={0}
            type="button"
            aria-label="Post comment"
            disabled={!text.trim()}
            onClick={handleAdd}
            className="rounded-md bg-accent p-1.5 text-accent-contrast transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <SendIcon className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
