import { memo, useMemo, useRef, type PointerEvent } from 'react';
import type { BoardDensity } from './ideaBoardAppearance';
import type { IdeaNote } from './ideaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';
import { nodeKind } from './ideaNodeKinds';
import { isLocked, isPinned } from './ideaBoardNavigation';
import type { IdeaNodeEnv, IdeaNodeSide } from './ideaNodeTypes';
import { shapeAllowed } from './IdeaNoteShape';
import { notePaperOf } from './ideaNoteFamily';
import { resizeTextScale } from '@/lib/canvas/resizeTextScale';
import { hasCardNodeAnnotations } from './IdeaNodeNotePopover';
import type { PeerSelection } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { IdeaNodeCardContent, shownNodeTitle } from './IdeaNodeCardContent';
import './idea-node.css';
import './idea-node-study.css';
import './idea-node-note.css';

const NO_PEERS: readonly PeerSelection[] = [];
/** Controls own their presses; everything else on a card starts a move. */
export const NODE_NO_DRAG =
  'button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="toolbar"], .nodrag';

/** Flow-runner state for one card (see `useIdeaBoardRun`). */
export interface IdeaNodeRunView {
  state: 'active' | 'done' | 'queued' | 'muted' | null;
  /** 1-based position in the run order. */
  order: number | null;
  /** Active step: planned length and time already spent (ms), for the CSS progress animation. */
  stepMs?: number | undefined;
  elapsedMs?: number | undefined;
  /** The active step is paused (the progress bar holds still). */
  paused?: boolean | undefined;
  /** Changes whenever the run is re-measured, restarting the fill animation at the right spot. */
  stamp?: number | undefined;
}

export interface IdeaNodeCardProps {
  note: IdeaNote;
  board: IdeaBoardApi;
  env: IdeaNodeEnv;
  x: number;
  y: number;
  /**
   * Changes whenever the room document does, so cards whose bodies read other
   * cards (rollups, linked problems) refresh; otherwise memo skips them during
   * drags, pans and zooms.
   */
  revision: unknown;
  canEdit: boolean;
  pendingSource: string | null;
  /** Connect mode: a click picks this card as a link end instead of selecting it. */
  connecting: boolean;
  selected: boolean;
  dragging: boolean;
  /** Part of a multi-selection: highlighted, but the per-card toolbar stays hidden. */
  grouped?: boolean | undefined;
  /** Transient feedback: overlapped while dragging, under the eraser, or a connection target. */
  mark?: 'intersect' | 'erase' | 'target' | undefined;
  highlighted: boolean;
  /** Place in a stacked group's deck (0 at the back); undefined outside a stack. */
  stackIndex?: number | undefined;
  /** Rendered size (stored size, live resize, or the density's display size). */
  width: number;
  height: number;
  density: BoardDensity;
  /** Not connected to the selected card while link focus is on. */
  unfocused?: boolean | undefined;
  run?: IdeaNodeRunView | undefined;
  /** This card is in inline edit mode. */
  editing: boolean;
  /** The title is being renamed. */
  renaming: boolean;
  /** Contextual zoom: the board is zoomed far out. */
  far: boolean;
  /** Card intersects the visible board (or is selected). Off-stage bodies may skip heavy work. */
  onStage?: boolean | undefined;
  /** Just jumped to by keyboard or the pin tray: a short pulse. */
  jumped?: boolean | undefined;
  /** Connections touching this card. */
  linkCount: number;
  /**
   * Teammates who have this card selected. The surface builds one stable list
   * per card, so a peer's click re-renders only the cards it touches.
   */
  peers?: readonly PeerSelection[] | undefined;
  /** `clicked` is a real click (focus selects too, but never opens a stacked group). */
  onSelect: (id: string, additive?: boolean, clicked?: boolean) => void;
  onConnect: (id: string) => void;
  onDrag: (event: PointerEvent<HTMLElement>, id: string, x: number, y: number) => void;
  onResize: (event: PointerEvent<HTMLElement>, note: IdeaNote) => void;
  /** Press on a connection knob: drag out a link. */
  onHandle?: ((event: PointerEvent<HTMLElement>, id: string) => void) | undefined;
  /** Click on a connection knob: add a linked card on that side. */
  onQuickAdd: (id: string, side: IdeaNodeSide) => void;
  onEditingChange: (id: string | null) => void;
  onRenamingChange: (id: string | null) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

/** Renames and inline edits each start their own undo step. */
function cardModes(
  board: IdeaBoardApi,
  id: string,
  onRenamingChange: (id: string | null) => void,
  onEditingChange: (id: string | null) => void,
) {
  return {
    setRenaming: (next: boolean) => {
      if (next) board.checkpoint();
      onRenamingChange(next ? id : null);
    },
    setEditing: (next: boolean) => {
      if (next) board.checkpoint();
      onEditingChange(next ? id : null);
    },
  };
}

/**
 * One card: a positioned shell (where it is, how it is marked, what a press
 * does) around its memoised content. A drag, a group move, a search highlight
 * or a jump pulse re-renders only the shell; the body renders when the card
 * itself, its selection or its edit state changes.
 */
export const IdeaNodeCard = memo(function IdeaNodeCard({
  x,
  y,
  mark,
  dragging,
  highlighted,
  jumped = false,
  unfocused = false,
  stackIndex,
  onSelect,
  onDrag,
  ...content
}: IdeaNodeCardProps) {
  // A commenting guest edits only its own cards: on anyone else's, the card
  // and its body read the board as view-only (their writes would be dropped).
  // A masked room (see `shownTitle`) is view-only too: renaming would show its name.
  const viewOnly =
    content.board.canEdit &&
    (!(content.board.mayEditNote?.(content.note.id) ?? true) ||
      roomMasked(content.note, content.env));
  const board = useCardBoard(content.board, viewOnly);
  const pointerType = useRef('');
  const {
    note,
    env,
    selected,
    grouped = false,
    editing,
    connecting,
    pendingSource,
    density,
    run,
    linkCount,
    peers = NO_PEERS,
    width: cardW,
    height: cardH,
    onConnect,
    onEditingChange,
    onRenamingChange,
  } = content;
  const module = nodeKind(note.kind);
  const mini = density === 'mini';
  const shape = shapeAllowed(note.kind) && !mini ? note.shape : 'card';
  const name = shownTitle(note, env);
  const pinned = isPinned(note);
  const locked = isLocked(note);
  const isCollapsed = note.meta.collapsed === true && !editing && !mini;
  const isMaximized = note.meta.maximized === true && !isCollapsed && !mini;
  const shapeScale =
    shape === 'card' || isCollapsed
      ? 1
      : resizeTextScale({ width: cardW, height: cardH }, module.size);
  const isAnnotated = hasCardNodeAnnotations(note);
  // Text notes write on paper (lined unless chosen otherwise); shapes and mini tiles have none.
  const paper = shape === 'card' && !mini ? notePaperOf(note) : null;
  const hasMeta = note.tags.length > 0 || !!note.assignee || note.votes.length > 0 || linkCount > 0;
  const primaryPeer = peers[0];
  const peerFocused = peers.length > 0 && !selected;
  const { setRenaming, setEditing } = cardModes(board, note.id, onRenamingChange, onEditingChange);
  const startEdit = () => {
    if (module.edit !== 'inline') return;
    if (board.canEdit) setEditing(true);
    else if (module.reader) env.openEditor(note.id);
  };

  return (
    <article
      className={`idea-board__note idea-node idea-board__note--${note.kind}`}
      data-note-id={note.id}
      data-color={note.color}
      data-status={note.status}
      data-shape={shape !== 'card' ? shape : undefined}
      data-shape-scaled={shapeScale > 1 || undefined}
      data-selected={selected || grouped || undefined}
      data-grouped={grouped || undefined}
      data-peer-focused={peerFocused || undefined}
      data-mark={mark}
      data-dragging={dragging || undefined}
      data-editing={editing || undefined}
      data-collapsed={isCollapsed || undefined}
      data-maximized={isMaximized || undefined}
      data-annotated={isAnnotated || undefined}
      data-single-line={cardH <= 52 || isCollapsed || undefined}
      data-dimmed={!highlighted || undefined}
      data-link-source={pendingSource === note.id || undefined}
      data-meta={hasMeta || undefined}
      data-density={density}
      data-unfocused={unfocused || undefined}
      data-run={run?.state ?? undefined}
      data-run-order={run?.order ?? undefined}
      data-run-paused={(run?.state === 'active' && run.paused) || undefined}
      data-board-layer={note.visibility}
      data-stack={stackIndex ?? undefined}
      data-pinned={pinned || undefined}
      data-locked={locked || undefined}
      data-jumped={jumped || undefined}
      data-skin={module.skin?.(note)}
      data-paper={paper && paper !== 'plain' ? paper : undefined}
      data-creative-role={
        typeof note.meta.creativeRole === 'string' ? note.meta.creativeRole : undefined
      }
      data-beat-index={
        typeof note.meta.beatIndex === 'number' ? String(note.meta.beatIndex) : undefined
      }
      tabIndex={0}
      style={{
        transform: `translate(${x}px, ${y}px)`,
        width: `${cardW}px`,
        height: isCollapsed ? '30px' : `${cardH}px`,
        ...(stackIndex !== undefined ? { ['--stack-index' as string]: stackIndex } : {}),
        ...(primaryPeer ? { ['--peer-halo-color' as string]: primaryPeer.color } : {}),
        ...(shapeScale > 1 ? { ['--idea-shape-scale' as string]: shapeScale } : {}),
        ...(run?.state === 'active' && run.stepMs
          ? {
              ['--run-ms' as string]: `${run.stepMs}ms`,
              ['--run-elapsed' as string]: `${-(run.elapsedMs ?? 0)}ms`,
            }
          : {}),
      }}
      aria-label={`${module.label}: ${name}`}
      onPointerDown={(event) => {
        pointerType.current = event.pointerType;
        // Anything that is not a control moves the card — header, body, badges.
        // In edit mode the body's own inputs keep their presses.
        if ((event.target as HTMLElement).closest(NODE_NO_DRAG)) return;
        onDrag(event, note.id, x, y);
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (connecting) {
          onConnect(note.id);
          return;
        }
        const additive = event.shiftKey || event.metaKey || event.ctrlKey;
        const target = event.target as HTMLElement;
        // Entering draw mode on the first mouse click turns the second click into a pen stroke.
        const waitForDoubleClick =
          note.kind === 'whiteboard' && pointerType.current === 'mouse' && event.detail > 0;
        // A click on the body of the card you already picked starts editing in
        // place (a press that travelled was a drag and never reaches here).
        if (
          selected &&
          !grouped &&
          !editing &&
          !additive &&
          !waitForDoubleClick &&
          board.canEdit &&
          module.edit === 'inline' &&
          target.closest('.idea-node__body') &&
          !target.closest(NODE_NO_DRAG)
        ) {
          startEdit();
          return;
        }
        onSelect(note.id, additive, true);
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        if (connecting || (event.target as HTMLElement).closest(NODE_NO_DRAG)) return;
        if ((event.target as HTMLElement).closest('.idea-node__title')) {
          if (board.canEdit) setRenaming(true);
          return;
        }
        startEdit();
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'F2' && board.canEdit) {
          event.preventDefault();
          setRenaming(true);
        }
      }}
      onFocus={(event) => {
        if (event.target === event.currentTarget && !connecting && !grouped) onSelect(note.id);
      }}
    >
      <IdeaNodeCardContent {...content} board={board} />
      {peerFocused && primaryPeer ? (
        // Who else is on this card, named at its corner (the header avatars carry the label).
        <span className="idea-node__peer-tag" aria-hidden>
          {primaryPeer.name || 'Teammate'}
          {peers.length > 1 ? <em>+{peers.length - 1}</em> : null}
        </span>
      ) : null}
    </article>
  );
});

export const shownTitle = shownNodeTitle;

/** A memory room a candidate may not see named while the host hides hints. */
function roomMasked(note: Pick<IdeaNote, 'kind'>, env: IdeaNodeEnv): boolean {
  return note.kind === 'room' && candidatePolicy(env).hideHints;
}

/**
 * The board as this card sees it: the shared proxy, or a view-only one where
 * edits would not land. Keyed on `viewOnly` itself (not on edit rights alone),
 * so a viewer whose rights change later — View to Comment — gets the right one.
 */
function useCardBoard(board: IdeaBoardApi, viewOnly: boolean): IdeaBoardApi {
  return useMemo(
    () =>
      viewOnly
        ? new Proxy(board, {
            get: (target, key) => (key === 'canEdit' ? false : target[key as keyof IdeaBoardApi]),
          })
        : board,
    [board, viewOnly],
  );
}
