import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIcon,
  CheckIcon,
  LockIcon,
  MessageSquareIcon,
  RotateCcwIcon,
  SendIcon,
  SparklesIcon,
  StickyNoteIcon,
  Trash2Icon,
  UnlockIcon,
  XIcon,
} from 'lucide-react';
import {
  SYSTEM_NODE_STATUS_IDS,
  type SystemDesignElement,
  type SystemNodeComment,
  type SystemNodeNoteTag,
  type SystemNodeStatus,
  type SystemNodeTier,
} from '@/lib/session/systemDesignElement';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { DraftNumberInput } from './DraftNumberInput';
import {
  DEFAULT_PRIMITIVE_CONFIGS,
  hasSystemNodeAnnotations,
  MAX_COMMENTS_PER_NODE,
  openSystemNodeCommentCount,
  SYSTEM_NODE_NOTE_TAG_MAP,
  SYSTEM_NODE_NOTE_TAGS,
} from './ideaSystemPrimitives';

interface SystemNodeNoteAuthor {
  id?: string | undefined;
  name: string;
  color?: string | undefined;
}

export interface SystemNodeNotePatch {
  note?: string | undefined;
  noteTag?: SystemNodeNoteTag | undefined;
  comments?: SystemNodeComment[] | undefined;
  subLabel?: string | undefined;
  qps?: string | undefined;
  latency?: string | undefined;
  replicas?: number | undefined;
  protocol?: string | undefined;
  status?: SystemNodeStatus | undefined;
  tier?: SystemNodeTier | undefined;
  locked?: boolean | undefined;
}

export interface SystemNodeNotePopoverProps {
  element: SystemDesignElement;
  /** Screen/container-relative anchor coordinates (px) for positioning the popover. */
  anchorLeft: number;
  anchorTop: number;
  containerWidth?: number | undefined;
  containerHeight?: number | undefined;
  author?: SystemNodeNoteAuthor | undefined;
  readOnly?: boolean | undefined;
  onUpdate: (elementId: string, patch: SystemNodeNotePatch) => void;
  onClose: () => void;
}

function makeCommentId(): string {
  return `snc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const DEFAULT_COMMENT_COLOR = '#6366f1';
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i;

/** A comment's author color comes from a peer: only plain colors reach CSS. */
function commentColor(color: string | undefined): string {
  return color && SAFE_COLOR.test(color) ? color : DEFAULT_COMMENT_COLOR;
}

function formatShortTime(ts: number | string): string {
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return 'just now';
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 45) return 'just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'just now';
  }
}

export const SystemNodeNotePopover: React.FC<SystemNodeNotePopoverProps> = ({
  element,
  anchorLeft,
  anchorTop,
  containerWidth = 760,
  containerHeight = 520,
  author,
  readOnly = false,
  onUpdate,
  onClose,
}) => {
  const [commentDraft, setCommentDraft] = useState('');
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const cfg = DEFAULT_PRIMITIVE_CONFIGS[element.type];
  const comments = element.comments ?? [];
  const openCount = openSystemNodeCommentCount(element);
  const currentTag = element.noteTag;
  const threadFull = comments.length >= MAX_COMMENTS_PER_NODE;
  const authorName = author?.name?.trim() || 'You';
  // Solo boards and the room host moderate; a guest deletes only their own comments.
  const collab = useCanvasCollabOptional();
  const moderator = !collab?.isCollaborating || collab.isHost;
  const ownsComment = (comment: SystemNodeComment) =>
    moderator ||
    (author?.id && comment.authorId
      ? comment.authorId === author.id
      : comment.authorName === authorName);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      noteInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [element.id]);

  const popoverW = 264;
  const clampedLeft = Math.max(
    8,
    Math.min(anchorLeft, Math.max(8, containerWidth - popoverW - 10)),
  );
  const clampedTop = Math.max(38, Math.min(anchorTop, Math.max(38, containerHeight - 310)));

  const handleNoteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    const nextNote = e.target.value.slice(0, 500);
    onUpdate(element.id, {
      note: nextNote,
      noteTag: nextNote.trim() ? (element.noteTag ?? 'info') : element.noteTag,
    });
  };

  const handleToggleTag = (tagId: SystemNodeNoteTag) => {
    if (readOnly) return;
    const nextTag = currentTag === tagId ? undefined : tagId;
    onUpdate(element.id, { noteTag: nextTag });
  };

  const handlePostComment = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (readOnly || threadFull) return;
    const text = commentDraft.trim();
    if (!text) return;
    const newComment: SystemNodeComment = {
      id: makeCommentId(),
      authorId: author?.id,
      authorName,
      author: authorName,
      authorColor: author?.color || DEFAULT_COMMENT_COLOR,
      text: text.slice(0, 400),
      tag: currentTag,
      createdAt: Date.now(),
      resolved: false,
    };
    onUpdate(element.id, {
      comments: [...comments, newComment],
    });
    setCommentDraft('');
  };

  const handleToggleResolve = (commentId: string) => {
    if (readOnly) return;
    onUpdate(element.id, {
      comments: comments.map((c) => (c.id === commentId ? { ...c, resolved: !c.resolved } : c)),
    });
  };

  const handleDeleteComment = (commentId: string) => {
    const comment = comments.find((c) => c.id === commentId);
    if (readOnly || !comment || !ownsComment(comment)) return;
    onUpdate(element.id, {
      comments: comments.filter((c) => c.id !== commentId),
    });
  };

  return (
    <div
      className="idea-sketch__node-note-popover"
      role="dialog"
      aria-label="Node notes and comments"
      data-testid="sys-node-note-popover"
      style={{
        left: clampedLeft,
        top: clampedTop,
        width: popoverW,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="idea-sketch__node-note-header">
        <span
          className="idea-sketch__node-note-dot"
          style={{ background: cfg?.accentColor ?? '#6366f1' }}
          aria-hidden="true"
        />
        <div className="idea-sketch__node-note-title-wrap">
          <span className="idea-sketch__node-note-title">{element.label}</span>
          <span className="idea-sketch__node-note-subtitle">{cfg?.category ?? 'Node'}</span>
        </div>
        {!readOnly ? (
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__node-note-close"
            data-testid="sys-node-lock-toggle"
            onClick={() => onUpdate(element.id, { locked: !element.locked })}
            aria-label={element.locked ? 'Unlock node' : 'Lock node'}
            aria-pressed={Boolean(element.locked)}
            title={element.locked ? 'Unlock node position' : 'Lock node position'}
          >
            {element.locked ? <LockIcon size={12} /> : <UnlockIcon size={12} />}
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__node-note-close"
          onClick={onClose}
          aria-label="Close node notes"
          title="Close (Esc)"
        >
          <XIcon size={13} />
        </button>
      </div>

      {/* Semantic Tag Pills */}
      <div className="idea-sketch__node-note-tags" role="group" aria-label="Note status tag">
        {SYSTEM_NODE_NOTE_TAGS.map((tag) => {
          const active = currentTag === tag.id;
          return (
            <button
              tabIndex={readOnly ? -1 : 0}
              key={tag.id}
              type="button"
              className={`idea-sketch__node-tag-pill${active ? ' is-active' : ''}`}
              aria-label={`Tag as ${tag.label}`}
              aria-pressed={active}
              data-testid={`sys-node-tag-${tag.id}`}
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
                className="idea-sketch__node-tag-dot"
                style={{ background: tag.color }}
                aria-hidden="true"
              />
              {tag.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Telemetry & Capacity Inspector */}
      {element.type !== 'zone-box' ? (
        <div className="idea-sketch__node-note-section">
          <div className="idea-sketch__node-note-section-head">
            <span className="idea-sketch__node-note-section-label">
              <ActivityIcon size={11} /> Telemetry & Capacity
            </span>
            <div
              className="idea-sketch__node-note-tags"
              role="group"
              aria-label="Node health status"
            >
              {SYSTEM_NODE_STATUS_IDS.map((statusId) => {
                const isStatusActive = (element.status ?? 'healthy') === statusId;
                return (
                  <button
                    tabIndex={readOnly ? -1 : 0}
                    key={statusId}
                    type="button"
                    className={`idea-sketch__node-tag-pill${isStatusActive ? ' is-active' : ''}`}
                    data-testid={`sys-node-status-${statusId}`}
                    disabled={readOnly}
                    aria-pressed={isStatusActive}
                    onClick={() =>
                      onUpdate(element.id, {
                        status: statusId === 'healthy' ? undefined : statusId,
                      })
                    }
                  >
                    {statusId.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '4px',
            }}
          >
            <input
              type="text"
              className="idea-sketch__node-comment-input"
              aria-label="Node subtitle or engine"
              data-testid="sys-node-sublabel-input"
              placeholder="Engine (e.g. Postgres 16)"
              value={element.subLabel ?? ''}
              readOnly={readOnly}
              onChange={(e) =>
                onUpdate(element.id, { subLabel: e.target.value.slice(0, 60) || undefined })
              }
              onKeyDown={(e) => e.stopPropagation()}
            />
            <input
              type="text"
              className="idea-sketch__node-comment-input"
              aria-label="Node protocol"
              data-testid="sys-node-protocol-input"
              placeholder="Protocol (gRPC, HTTPS)"
              value={element.protocol ?? ''}
              readOnly={readOnly}
              onChange={(e) =>
                onUpdate(element.id, { protocol: e.target.value.slice(0, 24) || undefined })
              }
              onKeyDown={(e) => e.stopPropagation()}
            />
            <input
              type="text"
              className="idea-sketch__node-comment-input"
              aria-label="Node throughput QPS"
              data-testid="sys-node-qps-input"
              placeholder="QPS (e.g. 50K rps)"
              value={element.qps ?? ''}
              readOnly={readOnly}
              onChange={(e) =>
                onUpdate(element.id, { qps: e.target.value.slice(0, 32) || undefined })
              }
              onKeyDown={(e) => e.stopPropagation()}
            />
            <div style={{ display: 'flex', gap: '4px' }}>
              <input
                type="text"
                className="idea-sketch__node-comment-input"
                aria-label="Node latency SLA"
                data-testid="sys-node-latency-input"
                placeholder="Latency (8ms)"
                value={element.latency ?? ''}
                readOnly={readOnly}
                onChange={(e) =>
                  onUpdate(element.id, { latency: e.target.value.slice(0, 32) || undefined })
                }
                onKeyDown={(e) => e.stopPropagation()}
              />
              <DraftNumberInput
                min={1}
                max={99}
                className="idea-sketch__node-comment-input"
                style={{ width: '52px', flexShrink: 0 }}
                aria-label="Node replica count"
                data-testid="sys-node-replicas-input"
                placeholder="×1"
                value={element.replicas ?? 1}
                readOnly={readOnly}
                clamp={(value) => Math.max(1, Math.min(99, Math.round(value)))}
                onValue={(replicas) =>
                  onUpdate(element.id, { replicas: replicas > 1 ? replicas : undefined })
                }
                onKeyDown={(e) => e.stopPropagation()}
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Architecture Spec Note */}
      <div className="idea-sketch__node-note-section">
        <div className="idea-sketch__node-note-section-head">
          <span className="idea-sketch__node-note-section-label">
            <StickyNoteIcon size={11} /> Architecture Note
          </span>
          {!readOnly && element.note ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-sketch__node-note-clear"
              onClick={() => onUpdate(element.id, { note: '' })}
              aria-label="Clear architecture note"
            >
              Clear
            </button>
          ) : null}
        </div>
        <textarea
          ref={noteInputRef}
          className="idea-sketch__node-note-textarea"
          aria-label="Architecture note"
          data-testid="sys-node-note-input"
          placeholder="Add SLA, QPS math, sharding key, or failure mode..."
          value={element.note ?? ''}
          readOnly={readOnly}
          rows={2}
          onChange={handleNoteChange}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
        />
      </div>

      {/* Threaded Comments */}
      <div className="idea-sketch__node-note-section">
        <div className="idea-sketch__node-note-section-head">
          <span className="idea-sketch__node-note-section-label">
            <MessageSquareIcon size={11} /> Node Thread
            {comments.length > 0 ? (
              <span className="idea-sketch__node-note-count">
                {openCount} open / {comments.length}
              </span>
            ) : null}
          </span>
        </div>

        {comments.length > 0 ? (
          <div className="idea-sketch__node-comments-list" data-testid="sys-node-comments-list">
            {comments.map((comment) => (
              <div
                key={comment.id}
                className={`idea-sketch__node-comment-item${comment.resolved ? ' is-resolved' : ''}`}
                data-testid={`sys-node-comment-${comment.id}`}
              >
                <div className="idea-sketch__node-comment-meta">
                  <span
                    className="idea-sketch__node-comment-avatar"
                    style={{ background: commentColor(comment.authorColor) }}
                    aria-hidden="true"
                  >
                    {(comment.authorName || 'U').slice(0, 1).toUpperCase()}
                  </span>
                  <span className="idea-sketch__node-comment-author">{comment.authorName}</span>
                  <span className="idea-sketch__node-comment-time">
                    {formatShortTime(comment.createdAt)}
                  </span>
                  {!readOnly ? (
                    <div className="idea-sketch__node-comment-actions">
                      <button
                        tabIndex={0}
                        type="button"
                        className="idea-sketch__node-comment-act"
                        onClick={() => handleToggleResolve(comment.id)}
                        aria-label={comment.resolved ? 'Reopen comment' : 'Resolve comment'}
                        title={comment.resolved ? 'Reopen' : 'Resolve'}
                      >
                        {comment.resolved ? <RotateCcwIcon size={11} /> : <CheckIcon size={11} />}
                      </button>
                      {ownsComment(comment) ? (
                        <button
                          tabIndex={0}
                          type="button"
                          className="idea-sketch__node-comment-act idea-sketch__node-comment-act--danger"
                          onClick={() => handleDeleteComment(comment.id)}
                          aria-label="Delete comment"
                          title="Delete comment"
                        >
                          <Trash2Icon size={11} />
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <div className="idea-sketch__node-comment-body">{comment.text}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="idea-sketch__node-comments-empty">
            No thread replies yet. Add a note or comment below.
          </div>
        )}

        {!readOnly && threadFull ? (
          <div className="idea-sketch__node-comments-empty" data-testid="sys-node-thread-full">
            This thread is full ({MAX_COMMENTS_PER_NODE} comments). Delete one to reply.
          </div>
        ) : !readOnly ? (
          <form className="idea-sketch__node-comment-form" onSubmit={handlePostComment}>
            <input
              type="text"
              className="idea-sketch__node-comment-input"
              aria-label="Add comment on node"
              data-testid="sys-node-comment-input"
              placeholder="Reply on this node..."
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                  e.preventDefault();
                  onClose();
                }
              }}
            />
            <button
              tabIndex={0}
              type="submit"
              className="idea-sketch__node-comment-send"
              aria-label="Post node comment"
              data-testid="sys-node-comment-submit"
              disabled={!commentDraft.trim()}
              title="Post comment"
            >
              <SendIcon size={12} />
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
};

export interface SystemNodeNoteHoverCardProps {
  element: SystemDesignElement;
  anchorLeft: number;
  anchorTop: number;
}

export const SystemNodeNoteHoverCard: React.FC<SystemNodeNoteHoverCardProps> = ({
  element,
  anchorLeft,
  anchorTop,
}) => {
  if (!hasSystemNodeAnnotations(element)) return null;
  const tagSpec = element.noteTag
    ? SYSTEM_NODE_NOTE_TAG_MAP[element.noteTag]
    : SYSTEM_NODE_NOTE_TAG_MAP.info;
  const openComments = (element.comments ?? []).filter((c) => !c.resolved);
  const latestComment = openComments[openComments.length - 1] ?? element.comments?.[0];

  return (
    <div
      className="idea-sketch__node-note-hover"
      data-testid="sys-node-note-hover"
      style={{
        left: Math.max(8, anchorLeft),
        top: Math.max(36, anchorTop),
      }}
    >
      <div className="idea-sketch__node-note-hover-head">
        <span
          className="idea-sketch__node-note-hover-tag"
          style={{
            background: tagSpec.bg,
            color: tagSpec.color,
            borderColor: tagSpec.border,
          }}
        >
          {tagSpec.shortLabel}
        </span>
        <span className="idea-sketch__node-note-hover-title">{element.label}</span>
        {openComments.length > 0 ? (
          <span className="idea-sketch__node-note-hover-count">
            {openComments.length} {openComments.length === 1 ? 'comment' : 'comments'}
          </span>
        ) : null}
      </div>
      {element.note ? (
        <div className="idea-sketch__node-note-hover-body">{element.note}</div>
      ) : null}
      {latestComment ? (
        <div className="idea-sketch__node-note-hover-comment">
          <strong>{latestComment.authorName}:</strong> {latestComment.text}
        </div>
      ) : null}
    </div>
  );
};

export interface SystemNotesOverviewPopoverProps {
  elements: SystemDesignElement[];
  onSelectElement: (elementId: string) => void;
  onClose: () => void;
}

export const SystemNotesOverviewPopover: React.FC<SystemNotesOverviewPopoverProps> = ({
  elements,
  onSelectElement,
  onClose,
}) => {
  const annotated = elements.filter(hasSystemNodeAnnotations);

  return (
    <div
      className="idea-sketch__notes-overview"
      role="dialog"
      aria-label="All node notes"
      data-testid="sys-notes-overview-popover"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="idea-sketch__notes-overview-head">
        <span className="idea-sketch__notes-overview-title">
          <SparklesIcon size={12} /> Node Notes ({annotated.length})
        </span>
        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__node-note-close"
          onClick={onClose}
          aria-label="Close all node notes"
        >
          <XIcon size={12} />
        </button>
      </div>
      {annotated.length === 0 ? (
        <div className="idea-sketch__notes-overview-empty">
          Click any system node badge or press <kbd>N</kbd> on a selected node to attach an SLA,
          spec note, or comment thread.
        </div>
      ) : (
        <div className="idea-sketch__notes-overview-list">
          {annotated.map((el) => {
            const tagSpec = el.noteTag
              ? SYSTEM_NODE_NOTE_TAG_MAP[el.noteTag]
              : SYSTEM_NODE_NOTE_TAG_MAP.info;
            const openCount = openSystemNodeCommentCount(el);
            return (
              <button
                tabIndex={0}
                key={el.id}
                type="button"
                className="idea-sketch__notes-overview-item"
                data-testid={`sys-notes-overview-item-${el.id}`}
                onClick={() => {
                  onSelectElement(el.id);
                  onClose();
                }}
              >
                <div className="idea-sketch__notes-overview-item-top">
                  <span
                    className="idea-sketch__node-note-hover-tag"
                    style={{
                      background: tagSpec.bg,
                      color: tagSpec.color,
                      borderColor: tagSpec.border,
                    }}
                  >
                    {tagSpec.shortLabel}
                  </span>
                  <span className="idea-sketch__notes-overview-item-label">{el.label}</span>
                  {openCount > 0 ? (
                    <span className="idea-sketch__notes-overview-item-badge">{openCount} 💬</span>
                  ) : null}
                </div>
                {el.note ? (
                  <div className="idea-sketch__notes-overview-item-note">{el.note}</div>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
