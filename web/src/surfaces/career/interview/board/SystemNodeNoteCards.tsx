import React from 'react';
import { SparklesIcon, XIcon } from 'lucide-react';
import type { SystemDesignElement } from '@/lib/session/systemDesignElement';
import {
  hasSystemNodeAnnotations,
  openSystemNodeCommentCount,
  SYSTEM_NODE_NOTE_TAG_MAP,
} from './ideaSystemPrimitives';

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
