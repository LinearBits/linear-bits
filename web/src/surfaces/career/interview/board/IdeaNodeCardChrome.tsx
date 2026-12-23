import { Link2Icon, ThumbsUpIcon } from 'lucide-react';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeKindModule } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

export function IdeaNodeResizeHandles({
  note,
  name,
  module,
  board,
  cardW,
  cardH,
  hasMeta,
  onResize,
}: {
  note: IdeaNote;
  name: string;
  module: IdeaNodeKindModule;
  board: IdeaBoardApi;
  cardW: number;
  cardH: number;
  hasMeta: boolean;
  onResize: (event: React.PointerEvent<HTMLElement>, note: IdeaNote) => void;
}) {
  return (
    <>
      <div
        className="idea-board__resize-edge idea-board__resize-edge--e nodrag"
        data-testid="card-resize-handle-e"
        aria-hidden="true"
        title="Drag right edge to resize width"
        onPointerDown={(event) => onResize(event, note)}
      />
      <div
        className="idea-board__resize-edge idea-board__resize-edge--s nodrag"
        data-testid="card-resize-handle-s"
        aria-hidden="true"
        title="Drag bottom edge to resize height"
        onPointerDown={(event) => onResize(event, note)}
      />
      <button
        tabIndex={0}
        type="button"
        className="idea-board__resize-handle nodrag"
        data-testid="card-resize-handle"
        aria-label={`Resize ${name}`}
        title="Drag to resize · Double-click to auto-fit height · Arrow keys resize (Shift: bigger steps)"
        onPointerDown={(event) => onResize(event, note)}
        onDoubleClick={(event) => {
          event.stopPropagation();
          event.preventDefault();
          const cardEl = event.currentTarget.closest<HTMLElement>('.idea-board__note');
          const bodyEl = cardEl?.querySelector<HTMLElement>('.idea-node__body');
          const headEl = cardEl?.querySelector<HTMLElement>('.idea-node__head');
          const metaEl = cardEl?.querySelector<HTMLElement>('.idea-node__meta');
          const stripEl = cardEl?.querySelector<HTMLElement>('.idea-node__note-strip');
          const min = module.minSize;
          const bodyContentH = bodyEl
            ? Math.max(
                bodyEl.scrollHeight,
                ...Array.from(bodyEl.children).map((c) => (c as HTMLElement).scrollHeight || 0),
              )
            : 0;
          const headH = headEl?.offsetHeight || 24;
          const metaH = metaEl?.offsetHeight || (hasMeta ? 18 : 0);
          const stripH = stripEl?.offsetHeight || 0;
          const lineCount = Math.max(
            1,
            (note.body?.split('\n').length ?? 1) + Math.floor((note.body?.length ?? 0) / 42),
          );
          const fallbackH = headH + stripH + lineCount * 20 + metaH + 28;
          const naturalH =
            bodyContentH > 0 ? headH + stripH + bodyContentH + metaH + 12 : fallbackH;
          const fittedHeight = Math.max(min.height, Math.min(720, Math.round(naturalH)));
          board.checkpoint();
          board.updateNote(note.id, { height: fittedHeight });
        }}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 48 : 12;
          const delta = {
            ArrowRight: [step, 0],
            ArrowLeft: [-step, 0],
            ArrowDown: [0, step],
            ArrowUp: [0, -step],
          }[event.key];
          if (!delta) return;
          event.preventDefault();
          event.stopPropagation();
          const min = module.minSize;
          board.checkpoint();
          board.updateNote(note.id, {
            width: Math.max(min.width, Math.round(cardW + delta[0]!)),
            height: Math.max(min.height, Math.round(cardH + delta[1]!)),
          });
        }}
      />
    </>
  );
}

export function IdeaNodeMetaFooter({
  note,
  board,
  name,
  linkCount,
  voted,
}: {
  note: IdeaNote;
  board: IdeaBoardApi;
  name: string;
  linkCount: number;
  voted: boolean;
}) {
  return (
    <footer className="idea-node__meta">
      {note.tags.slice(0, 3).map((tag) => (
        <span key={tag} className="idea-node__tag">
          #{tag}
        </span>
      ))}
      {note.assignee ? (
        <span className="idea-node__owner" title={`Owner: ${note.assignee}`}>
          @{note.assignee}
        </span>
      ) : null}
      <span className="idea-node__meta-spacer" />
      {linkCount > 0 ? (
        <span
          className="idea-node__count"
          title={`${linkCount} ${linkCount === 1 ? 'connection' : 'connections'}`}
        >
          <Link2Icon size={11} aria-hidden />
          {linkCount}
        </span>
      ) : null}
      {note.votes.length > 0 ? (
        <button
          tabIndex={!board.canEdit || !board.voterId ? -1 : 0}
          type="button"
          className="idea-node__count idea-node__vote"
          aria-label={`${voted ? 'Remove vote from' : 'Vote for'} ${name}`}
          aria-pressed={voted}
          title={`${note.votes.length} ${note.votes.length === 1 ? 'vote' : 'votes'}`}
          disabled={!board.canEdit || !board.voterId}
          onClick={(event) => {
            event.stopPropagation();
            board.toggleVote(note.id);
          }}
        >
          <ThumbsUpIcon size={11} aria-hidden />
          {note.votes.length}
        </button>
      ) : null}
    </footer>
  );
}
