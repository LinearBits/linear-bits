import { useMemo, useState } from 'react';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  GripVerticalIcon,
  Maximize2Icon,
  Minimize2Icon,
  PenLineIcon,
} from 'lucide-react';
import type { IdeaNote } from './ideaBoardDocument';
import { resizeNodePreset } from './ideaNodeCommonActions';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { SYSTEM_NODE_NOTE_TAGS } from './ideaSystemPrimitives';

const CREATIVE_BEAT_CUES = ['ON CAMERA', 'SCREEN DEMO', 'CODE', 'B-ROLL', 'DIAGRAM'] as const;

type NoteTagSpec = (typeof SYSTEM_NODE_NOTE_TAGS)[number];

export function IdeaNodeMoveHandle({
  note,
  board,
  name,
}: {
  note: IdeaNote;
  board: IdeaBoardApi;
  name: string;
}) {
  return (
    <span
      className="idea-node__move-handle"
      data-testid="card-move-handle"
      role="button"
      tabIndex={0}
      aria-label={`Move ${name}`}
      title="Drag to move card · Arrow keys nudge position (Shift: 1px)"
      onKeyDown={(event) => {
        const step = event.shiftKey ? 1 : 20;
        const delta = {
          ArrowRight: [step, 0],
          ArrowLeft: [-step, 0],
          ArrowDown: [0, step],
          ArrowUp: [0, -step],
        }[event.key];
        if (!delta) return;
        event.preventDefault();
        event.stopPropagation();
        board.checkpoint();
        board.moveNotes([
          {
            id: note.id,
            x: Math.round(note.x + delta[0]!),
            y: Math.round(note.y + delta[1]!),
            sectionId: note.sectionId,
          },
        ]);
      }}
    >
      <GripVerticalIcon size={11} strokeWidth={2.2} aria-hidden />
    </span>
  );
}

export function useBeatCardMeta(note: IdeaNote, board: IdeaBoardApi) {
  const [editingBeatTs, setEditingBeatTs] = useState(false);
  const [beatTsDraft, setBeatTsDraft] = useState('');
  const isBeatCard = note.meta.creativeRole === 'script-beat';

  const beatTimestamp = useMemo(() => {
    if (!isBeatCard) return null;
    if (typeof note.meta.timestamp === 'string' && note.meta.timestamp.trim()) {
      return note.meta.timestamp.trim();
    }
    const match = /^\[(\d{1,2}:\d{2})\]/.exec(note.title.trim());
    return match?.[1] ?? '00:00';
  }, [isBeatCard, note.meta.timestamp, note.title]);

  const beatCue = useMemo(() => {
    if (!isBeatCard) return null;
    if (typeof note.meta.visualCue === 'string' && note.meta.visualCue.trim()) {
      return note.meta.visualCue.trim();
    }
    const match = /^\[([^\]]+)\]/.exec(note.body.trim());
    return match?.[1]?.trim() || 'ON CAMERA';
  }, [isBeatCard, note.meta.visualCue, note.body]);

  const commitBeatTimestamp = (rawTs: string) => {
    setEditingBeatTs(false);
    if (!board.canEdit) return;
    const cleaned = rawTs.trim().replace(/^\[|\]$/g, '');
    if (!cleaned || cleaned === beatTimestamp) return;
    const cleanTitle = note.title.replace(/^\[\d{1,2}:\d{2}\]\s*/, '').trim() || 'Beat';
    board.checkpoint();
    board.setNoteMeta(note.id, { timestamp: cleaned });
    board.updateNote(note.id, { title: `[${cleaned}] ${cleanTitle}` });
  };

  const cycleBeatCue = () => {
    if (!board.canEdit || !beatCue) return;
    const upper = beatCue.toUpperCase();
    const currentIdx = CREATIVE_BEAT_CUES.findIndex((c) => upper.startsWith(c));
    const nextCue = CREATIVE_BEAT_CUES[(currentIdx + 1) % CREATIVE_BEAT_CUES.length]!;
    const lines = note.body.split('\n');
    const firstLine = lines[0]?.trim() ?? '';
    const nextBody =
      firstLine.startsWith('[') && firstLine.endsWith(']')
        ? [`[${nextCue}]`, ...lines.slice(1)].join('\n')
        : `[${nextCue}]\n${note.body}`.trim();
    board.checkpoint();
    board.setNoteMeta(note.id, { visualCue: nextCue });
    if (note.rich) board.updateNoteRich(note.id, '');
    board.updateNote(note.id, { body: nextBody });
  };

  return {
    isBeatCard,
    beatTimestamp,
    beatCue,
    editingBeatTs,
    setEditingBeatTs,
    beatTsDraft,
    setBeatTsDraft,
    commitBeatTimestamp,
    cycleBeatCue,
  };
}

export function IdeaNodeBeatTimestamp({
  beatTimestamp,
  canEdit,
  editing,
  draft,
  onStartEdit,
  onDraftChange,
  onCommit,
  onCancel,
}: {
  beatTimestamp: string;
  canEdit: boolean;
  editing: boolean;
  draft: string;
  onStartEdit: () => void;
  onDraftChange: (value: string) => void;
  onCommit: (value: string) => void;
  onCancel: () => void;
}) {
  if (editing) {
    return (
      <input
        type="text"
        className="idea-node__beat-ts-input nodrag"
        data-testid="beat-timestamp-input"
        aria-label="Beat timestamp"
        value={draft}
        autoFocus
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onDraftChange(e.target.value)}
        onBlur={() => onCommit(draft)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onCommit(draft);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          }
        }}
      />
    );
  }
  return (
    <button
      tabIndex={0}
      type="button"
      className="idea-node__beat-ts-pill nodrag"
      data-testid="beat-timestamp-pill"
      title={canEdit ? 'Click to edit beat timestamp (MM:SS)' : `Beat ${beatTimestamp}`}
      onClick={(e) => {
        e.stopPropagation();
        if (canEdit) onStartEdit();
      }}
    >
      {beatTimestamp}
    </button>
  );
}

export function IdeaNodeBeatCue({
  beatCue,
  canEdit,
  onCycle,
}: {
  beatCue: string;
  canEdit: boolean;
  onCycle: () => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      className="idea-node__beat-cue-pill nodrag"
      data-testid="beat-cue-pill"
      data-cue={beatCue.toLowerCase().split(':')[0]?.trim().replace(/\s+/g, '-')}
      title={
        canEdit
          ? `Visual cue: ${beatCue} (click to cycle ON CAMERA / SCREEN DEMO / CODE / B-ROLL / DIAGRAM)`
          : `Visual cue: ${beatCue}`
      }
      onClick={(e) => {
        e.stopPropagation();
        onCycle();
      }}
    >
      {beatCue.length > 14 ? `${beatCue.slice(0, 12)}…` : beatCue}
    </button>
  );
}

export function IdeaNodeHeadTools({
  note,
  board,
  bodyProps,
  name,
  locked,
  mini,
  isCollapsed,
  hasNodeNotes,
  nodeNote,
  tagSpec,
  nodeOpenComments,
  notePopoverOpen,
  onToggleNotePopover,
}: {
  note: IdeaNote;
  board: IdeaBoardApi;
  bodyProps: IdeaNodeBodyProps;
  name: string;
  locked: boolean;
  mini: boolean;
  isCollapsed: boolean;
  hasNodeNotes: boolean;
  nodeNote: string;
  tagSpec: NoteTagSpec | undefined;
  nodeOpenComments: number;
  notePopoverOpen: boolean;
  onToggleNotePopover: () => void;
}) {
  return (
    <span className="idea-node__head-tools">
      <button
        tabIndex={0}
        type="button"
        className={`idea-node__note-btn nodrag${hasNodeNotes ? ' is-annotated' : ''}${notePopoverOpen ? ' is-open' : ''}`}
        aria-label={`Annotations for ${name}`}
        aria-expanded={notePopoverOpen}
        aria-haspopup="dialog"
        data-testid="card-note-btn"
        title={
          nodeNote
            ? `Annotations: ${tagSpec ? `[${tagSpec.shortLabel}] ` : ''}${nodeNote}`
            : 'Add annotations and comments'
        }
        onClick={(event) => {
          event.stopPropagation();
          onToggleNotePopover();
        }}
      >
        {tagSpec ? (
          <span
            className="idea-node__note-btn-tag"
            style={{
              background: tagSpec.bg,
              color: tagSpec.color,
              borderColor: tagSpec.border,
            }}
          >
            {tagSpec.shortLabel}
          </span>
        ) : null}
        <PenLineIcon size={11} aria-hidden />
        {note.kind === 'room' && !mini && !isCollapsed ? (
          <span className="idea-node__note-btn-label" aria-hidden>
            Annotate
          </span>
        ) : null}
        {nodeOpenComments > 0 ? (
          <span className="idea-node__note-btn-count">{nodeOpenComments}</span>
        ) : null}
      </button>
      {board.canEdit ? (
        <>
          {!locked ? (
            <button
              tabIndex={0}
              type="button"
              className={`idea-node__collapse-btn idea-node__max-btn nodrag${note.meta.maximized === true ? ' is-active' : ''}`}
              aria-label={note.meta.maximized === true ? 'Restore card size' : 'Maximize card'}
              aria-pressed={note.meta.maximized === true}
              data-testid="card-max-btn"
              title={
                note.meta.maximized === true
                  ? 'Restore previous card size'
                  : 'Maximize card to fit content'
              }
              onClick={(event) => {
                event.stopPropagation();
                resizeNodePreset(bodyProps, 'max');
              }}
            >
              {note.meta.maximized === true ? (
                <Minimize2Icon size={10} aria-hidden />
              ) : (
                <Maximize2Icon size={10} aria-hidden />
              )}
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="idea-node__collapse-btn nodrag"
            aria-label={isCollapsed ? 'Expand card' : 'Collapse card'}
            aria-pressed={isCollapsed}
            data-testid="card-collapse-btn"
            title={isCollapsed ? 'Expand card' : 'Collapse card into compact chip'}
            onClick={(event) => {
              event.stopPropagation();
              board.checkpoint();
              board.setNoteMeta(note.id, { collapsed: isCollapsed ? null : true });
            }}
          >
            {isCollapsed ? (
              <ChevronRightIcon size={11} aria-hidden />
            ) : (
              <ChevronDownIcon size={11} aria-hidden />
            )}
          </button>
        </>
      ) : null}
    </span>
  );
}
