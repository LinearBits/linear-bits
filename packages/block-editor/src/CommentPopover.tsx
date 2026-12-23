// @ts-nocheck
import React, { useEffect, useId, useRef, useState } from 'react';
import { MessageSquareIcon, XIcon, SendIcon, Trash2Icon } from 'lucide-react';
import type { Block } from './types';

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

  const comments = (block.props?.comments as any[]) || [];

  const handleAdd = () => {
    if (!text.trim()) return;
    const newComment = {
      id: Math.random().toString(36).substr(2, 9),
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
      className="nodrag fixed z-[200] w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-xl overflow-hidden flex flex-col"
      style={{ top: position.top, left: position.left }}
    >
      <div className="flex items-center justify-between p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
        <h2
          id={headingId}
          className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300"
        >
          <MessageSquareIcon className="w-4 h-4" /> Comments
        </h2>
        <button
          tabIndex={0}
          type="button"
          aria-label="Close comments"
          onClick={() => onClose(true)}
          className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded"
        >
          <XIcon className="w-4 h-4 text-slate-500" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 max-h-64 min-h-[100px]">
        {comments.length === 0 ? (
          <div className="text-center text-sm text-slate-500 my-4">No comments yet.</div>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-2.5">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {c.user}
                </span>
                <span className="ms-auto text-[10px] text-slate-400">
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
                    className="ms-1 p-0.5 rounded text-slate-400 hover:text-red-500"
                  >
                    <Trash2Icon className="w-3 h-3" />
                  </button>
                )}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
                {c.text}
              </p>
            </div>
          ))
        )}
      </div>

      {!readOnly && (
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex gap-2">
          <input
            autoFocus
            aria-label="Add a comment"
            className="flex-1 bg-slate-50 dark:bg-slate-800 border-none rounded-md px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400"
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
            className="p-1.5 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors"
          >
            <SendIcon className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
