import React, { useEffect, useRef, useState } from 'react';
import {
  CheckIcon,
  ExternalLinkIcon,
  MessageSquareIcon,
  RotateCcwIcon,
  SendIcon,
  StickyNoteIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import type { SystemNodeComment, SystemNodeNoteTag } from '@/lib/session/systemDesignElement';
import {
  IDEA_META_VALUE_LIMIT,
  ideaRowFlagKey,
  type IdeaNote,
  type IdeaNoteMetaPatch,
} from './ideaBoardDocument';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { requestCardComments } from './ideaBoardComments';
import {
  isSystemNodeNoteTag,
  sanitizeSystemNodeComment,
  SYSTEM_NODE_NOTE_TAGS,
} from './ideaSystemPrimitives';

export function readCardNodeNote(note: IdeaNote): string {
  const raw = note.meta.nodeNote;
  return typeof raw === 'string' ? raw : '';
}

export function readCardNodeNoteTag(note: IdeaNote): SystemNodeNoteTag | undefined {
  return isSystemNodeNoteTag(note.meta.nodeNoteTag) ? note.meta.nodeNoteTag : undefined;
}

/**
 * A new comment also gets its own row key (`row-cnc-…`) until the next list
 * write folds it in: two people adding at once each rewrite the one JSON list,
 * and the room keeps only one list, but both row keys land.
 */
const PENDING_KEY = /^row-cnc-/;

function parseComment(value: unknown): SystemNodeComment | null {
  if (typeof value !== 'string') return null;
  try {
    return sanitizeSystemNodeComment(JSON.parse(value));
  } catch {
    return null;
  }
}

function readCardNodeComments(note: IdeaNote): SystemNodeComment[] {
  const out: SystemNodeComment[] = [];
  const raw = note.meta.nodeComments;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed))
        for (const item of parsed) {
          const c = sanitizeSystemNodeComment(item);
          if (c) out.push(c);
        }
    } catch {
      // A broken list reads as empty; pending comments still show.
    }
  }
  const ids = new Set(out.map((c) => c.id));
  const pending = Object.keys(note.meta)
    .filter((key) => PENDING_KEY.test(key))
    .map((key) => parseComment(note.meta[key]))
    .filter((c): c is SystemNodeComment => !!c && !ids.has(c.id))
    .sort((a, b) => a.createdAt - b.createdAt);
  return [...out, ...pending];
}

export function hasCardNodeAnnotations(note: IdeaNote): boolean {
  if (readCardNodeNote(note).trim().length > 0) return true;
  if (readCardNodeNoteTag(note) !== undefined) return true;
  if (readCardNodeComments(note).length > 0) return true;
  return false;
}

export function openCardNodeCommentCount(note: IdeaNote): number {
  return readCardNodeComments(note).filter((c) => !c.resolved).length;
}

export interface IdeaNodeNotePopoverProps {
  note: IdeaNote;
  board: IdeaBoardApi;
  /** Who is commenting (this viewer), not who made the card. */
  author?: { id?: string | undefined; name: string } | undefined;
  onClose: () => void;
}

export const CARD_COMMENTS_FULL = 'This card has no room for more comments — delete resolved ones';

export const IdeaNodeNotePopover: React.FC<IdeaNodeNotePopoverProps> = ({
  note,
  board,
  author,
  onClose,
}) => {
  const [commentDraft, setCommentDraft] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  // A commenting guest edits only its own cards: on anyone else's every note,
  // tag and comment written here was refused and lost (the board thread stays open).
  const readOnly = !board.canEdit || board.mayEditNote?.(note.id) === false;

  const nodeNote = readCardNodeNote(note);
  const currentTag = readCardNodeNoteTag(note);
  const comments = readCardNodeComments(note);
  const openCount = comments.filter((c) => !c.resolved).length;

  useEffect(() => {
    const t = window.setTimeout(() => textareaRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [note.id]);

  const handleNoteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    const val = e.target.value.slice(0, 500);
    board.setNoteMeta(note.id, {
      nodeNote: val || null,
      ...(val.trim() && !currentTag ? { nodeNoteTag: 'info' } : {}),
    });
  };

  const handleToggleTag = (tagId: SystemNodeNoteTag) => {
    if (readOnly) return;
    const nextTag = currentTag === tagId ? null : tagId;
    board.setNoteMeta(note.id, { nodeNoteTag: nextTag });
  };

  /**
   * False when the comments no longer fit the card's meta value (the write would
   * be dropped). The list takes in every pending comment, so their keys go;
   * `added` keeps a key of its own until the next write.
   */
  const commitComments = (next: SystemNodeComment[], added?: SystemNodeComment): boolean => {
    const json = next.length > 0 ? JSON.stringify(next) : null;
    if (json && json.length > IDEA_META_VALUE_LIMIT) return false;
    const patch: IdeaNoteMetaPatch = { nodeComments: json };
    for (const key of Object.keys(note.meta)) if (PENDING_KEY.test(key)) patch[key] = null;
    const key = added ? ideaRowFlagKey(added.id) : null;
    if (added && key) patch[key] = JSON.stringify(added);
    board.setNoteMeta(note.id, patch);
    return true;
  };

  const handleAddComment = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (readOnly) return;
    const text = commentDraft.trim();
    if (!text) return;
    const authorName = author?.name.trim() || 'You';
    const nextComment: SystemNodeComment = {
      id: `cnc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      ...(author?.id ? { authorId: author.id } : {}),
      authorName,
      author: authorName,
      authorColor: '#6366f1',
      text: text.slice(0, 400),
      tag: currentTag,
      createdAt: Date.now(),
      resolved: false,
    };
    if (!commitComments([...comments, nextComment], nextComment)) {
      setCommentError(CARD_COMMENTS_FULL);
      return;
    }
    setCommentError(null);
    setCommentDraft('');
  };

  const handleToggleResolve = (commentId: string) => {
    if (readOnly) return;
    commitComments(comments.map((c) => (c.id === commentId ? { ...c, resolved: !c.resolved } : c)));
  };

  const handleDeleteComment = (commentId: string) => {
    if (readOnly) return;
    commitComments(comments.filter((c) => c.id !== commentId));
  };

  return (
    <div
      className="idea-node__note-popover nodrag"
      role="dialog"
      aria-label="Node notes and comments"
      data-testid="card-note-popover"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div className="idea-node__note-popover-head">
        <span className="idea-node__note-popover-title">
          <StickyNoteIcon size={12} aria-hidden />
          <span>{note.title || 'Card Note'}</span>
        </span>
        <div className="idea-node__note-popover-head-actions">
          <button
            tabIndex={0}
            type="button"
            className="idea-node__note-popover-thread-link"
            aria-label="Open board thread"
            title="Open board comment thread"
            onClick={() => {
              requestCardComments(note.id);
              onClose();
            }}
          >
            <ExternalLinkIcon size={10} aria-hidden />
            <span>Thread</span>
          </button>
          <button
            tabIndex={0}
            type="button"
            className="idea-node__note-popover-close"
            aria-label="Close node notes"
            onClick={onClose}
          >
            <XIcon size={12} />
          </button>
        </div>
      </div>

      {/* Semantic Status/Priority Tags */}
      <div className="idea-node__note-tags" role="group" aria-label="Note status tag">
        {SYSTEM_NODE_NOTE_TAGS.map((tag) => {
          const active = currentTag === tag.id;
          return (
            <button
              tabIndex={readOnly ? -1 : 0}
              key={tag.id}
              type="button"
              className={`idea-node__note-tag-pill${active ? ' is-active' : ''}`}
              aria-label={`Tag as ${tag.label}`}
              aria-pressed={active}
              data-testid={`card-note-tag-${tag.id}`}
              disabled={readOnly}
              onClick={() => handleToggleTag(tag.id)}
              style={
                active
                  ? {
                      background: tag.bg,
                      color: tag.color,
                      borderColor: tag.border,
                    }
                  : undefined
              }
            >
              <span
                className="idea-node__note-tag-dot"
                style={{ background: tag.color }}
                aria-hidden="true"
              />
              {tag.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Persistent Node Note */}
      <div className="idea-node__note-section">
        <textarea
          ref={textareaRef}
          className="idea-node__note-textarea"
          aria-label="Node note"
          data-testid="card-note-input"
          placeholder="Add a persistent note, SLA, decision rationale, or owner..."
          value={nodeNote}
          readOnly={readOnly}
          rows={2}
          onChange={handleNoteChange}
        />
      </div>

      {/* Inline Threaded Comments */}
      <div className="idea-node__note-section">
        <div className="idea-node__note-section-head">
          <span className="idea-node__note-section-label">
            <MessageSquareIcon size={10} aria-hidden /> Comments
            {comments.length > 0 ? (
              <span className="idea-node__note-count">
                {openCount} open / {comments.length}
              </span>
            ) : null}
          </span>
        </div>

        {comments.length > 0 ? (
          <div className="idea-node__note-comments" data-testid="card-note-comments-list">
            {comments.map((c) => (
              <div
                key={c.id}
                className={`idea-node__note-comment${c.resolved ? ' is-resolved' : ''}`}
                data-testid={`card-note-comment-${c.id}`}
              >
                <div className="idea-node__note-comment-top">
                  <span className="idea-node__note-comment-author">{c.authorName}</span>
                  {!readOnly ? (
                    <div className="idea-node__note-comment-acts">
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => handleToggleResolve(c.id)}
                        aria-label={c.resolved ? 'Reopen comment' : 'Resolve comment'}
                        title={c.resolved ? 'Reopen' : 'Resolve'}
                      >
                        {c.resolved ? <RotateCcwIcon size={10} /> : <CheckIcon size={10} />}
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => handleDeleteComment(c.id)}
                        aria-label="Delete comment"
                        title="Delete comment"
                      >
                        <Trash2Icon size={10} />
                      </button>
                    </div>
                  ) : null}
                </div>
                <div className="idea-node__note-comment-text">{c.text}</div>
              </div>
            ))}
          </div>
        ) : null}

        {!readOnly ? (
          <form className="idea-node__note-comment-form" onSubmit={handleAddComment}>
            <input
              type="text"
              className="idea-node__note-comment-input"
              aria-label="Add comment on node"
              data-testid="card-comment-input"
              placeholder="Add a comment on this node..."
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
            />
            <button
              tabIndex={0}
              type="submit"
              className="idea-node__note-comment-send"
              aria-label="Post node comment"
              data-testid="card-comment-submit"
              disabled={!commentDraft.trim()}
            >
              <SendIcon size={11} />
            </button>
          </form>
        ) : null}
        {commentError && !readOnly ? (
          <p className="idea-node__note-comment-error" role="alert">
            {commentError}
          </p>
        ) : null}
      </div>
    </div>
  );
};
