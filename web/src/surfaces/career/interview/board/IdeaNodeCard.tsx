import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  GripVerticalIcon,
  Link2Icon,
  LockIcon,
  Maximize2Icon,
  PenLineIcon,
  Minimize2Icon,
  PinIcon,
  PlusIcon,
  StarIcon,
  ThumbsUpIcon,
} from 'lucide-react';
import type { BoardDensity } from './ideaBoardAppearance';
import type { IdeaNote } from './ideaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';
import { focusCard } from './ideaCardBodyKit';
import { compactShowsSummary, nodeKind } from './ideaNodeKinds';
import { useNodeKindStatus } from './ideaNodeLoader';
import { allNodeActions, resizeNodePreset } from './ideaNodeCommonActions';
import { isLocked, isPinned } from './ideaBoardNavigation';
import type { IdeaNodeBodyProps, IdeaNodeEnv, IdeaNodeSide } from './ideaNodeTypes';
import { IdeaNodeTopPanel } from './IdeaNodeTopPanel';
import { IdeaNodeTypeSwitch } from './IdeaNodeTypeSwitch';
import { notePaperOf } from './ideaNoteFamily';
import { IdeaNoteShape, shapeAllowed } from './IdeaNoteShape';
import { resizeTextScale } from '@/lib/canvas/resizeTextScale';
import { IdeaLayerBadge } from './IdeaLayerBadge';
import {
  hasCardNodeAnnotations,
  IdeaNodeNotePopover,
  openCardNodeCommentCount,
  readCardNodeNote,
  readCardNodeNoteTag,
} from './IdeaNodeNotePopover';
import { SYSTEM_NODE_NOTE_TAGS } from './ideaSystemPrimitives';
import type { PeerSelection } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { NodePresenceAvatars } from '@/surfaces/collaboration/collab/NodePresenceAvatars';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { IdeaNodeErrorBoundary } from './IdeaNodeErrorBoundary';
import { isImeComposing } from '@/lib/utils/keyboard';
import './idea-node.css';
import './idea-node-study.css';
import './idea-node-note.css';

const SIDES: readonly IdeaNodeSide[] = ['top', 'right', 'bottom', 'left'];
const NO_PEERS: readonly PeerSelection[] = [];
/** Controls own their presses; everything else on a card starts a move. */
export const NODE_NO_DRAG =
  'button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="toolbar"], .nodrag';

const STATUS_NEXT = { open: 'working', working: 'done', done: 'open' } as const;
const STATUS_LABEL = { open: 'Open', working: 'Working', done: 'Done' } as const;
const CREATIVE_BEAT_CUES = ['ON CAMERA', 'SCREEN DEMO', 'CODE', 'B-ROLL', 'DIAGRAM'] as const;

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

type CardShellOnly =
  'x' | 'y' | 'mark' | 'dragging' | 'highlighted' | 'jumped' | 'unfocused' | 'stackIndex';
type IdeaNodeCardContentProps = Omit<IdeaNodeCardProps, CardShellOnly | 'onSelect' | 'onDrag'>;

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

/** A memory room's title can name its pattern: a candidate sees a plain one while the host hides hints. */
export function shownTitle(note: IdeaNote, env: IdeaNodeEnv): string {
  if (roomMasked(note, env)) return 'Memory room';
  return note.title || 'Untitled';
}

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

/** Everything inside a card: its shape, knobs, toolbar, header, body, meta row and resize handle. */
const IdeaNodeCardContent = memo(function IdeaNodeCardContent({
  note,
  board,
  env,
  revision,
  pendingSource,
  selected,
  grouped = false,
  width: cardW,
  height: cardH,
  density,
  run,
  editing,
  renaming,
  far,
  onStage = true,
  linkCount,
  peers = NO_PEERS,
  onConnect,
  onResize,
  onHandle,
  onQuickAdd,
  onEditingChange,
  onRenamingChange,
  onDuplicate,
  onDelete,
}: IdeaNodeCardContentProps) {
  // A code-split kind's badge, link and actions arrive with its module.
  useNodeKindStatus(note.kind);
  const module = nodeKind(note.kind);
  const mini = density === 'mini';
  const shape = shapeAllowed(note.kind) && !mini ? note.shape : 'card';
  const { setRenaming } = cardModes(board, note.id, onRenamingChange, onEditingChange);
  const titleRef = useRef<HTMLInputElement>(null);
  const voted = !!board.voterId && note.votes.includes(board.voterId);
  const name = shownTitle(note, env);
  const href = candidatePolicy(env).hideSolutions ? null : (module.href?.(note, env) ?? null);
  const Icon = module.icon;
  const Body = module.Body;
  const Badge = module.Badge;
  const Edge = module.Edge;
  const setEditing = useCallback(
    (next: boolean) => {
      if (next) board.checkpoint();
      onEditingChange(next ? note.id : null);
    },
    [board, note.id, onEditingChange],
  );
  // A compact card is too short for a big kind's working body: it shows the
  // zoomed-out summary until someone selects or edits it (kinds with no edit
  // mode — tools, interview panels, replays — are worked by selecting them).
  const summary =
    far || (density === 'compact' && !editing && !selected && compactShowsSummary(note.kind));

  const bodyProps: IdeaNodeBodyProps = useMemo(
    () => ({
      note,
      board,
      env,
      editing,
      setEditing,
      selected,
      far: summary,
      onStage,
      revision,
    }),
    [note, board, env, editing, setEditing, selected, summary, onStage, revision],
  );
  const pinned = isPinned(note);
  const locked = isLocked(note);
  const isCollapsed = note.meta.collapsed === true && !editing && !mini;
  const [notePopoverOpen, setNotePopoverOpen] = useState(false);
  const [editingBeatTs, setEditingBeatTs] = useState(false);
  const [beatTsDraft, setBeatTsDraft] = useState('');
  const nodeNote = readCardNodeNote(note);
  const nodeNoteTag = readCardNodeNoteTag(note);
  const nodeOpenComments = openCardNodeCommentCount(note);
  const hasNodeNotes = hasCardNodeAnnotations(note);
  const tagSpec = nodeNoteTag ? SYSTEM_NODE_NOTE_TAGS.find((t) => t.id === nodeNoteTag) : undefined;
  const hasMeta = note.tags.length > 0 || !!note.assignee || note.votes.length > 0 || linkCount > 0;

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

  useEffect(() => {
    if (renaming) titleRef.current?.select();
  }, [renaming]);

  return (
    <>
      <IdeaNoteShape shape={shape} width={cardW} height={isCollapsed ? 30 : cardH} />
      <IdeaLayerBadge layer={note.visibility} className="idea-layer-badge--card" />
      {run?.state === 'active' && run.stepMs ? (
        <span key={run.stamp} className="idea-node__run-fill" aria-hidden />
      ) : null}
      {Edge ? (
        <IdeaNodeErrorBoundary resetKey={note} kind={note.kind} quiet>
          <Edge {...bodyProps} />
        </IdeaNodeErrorBoundary>
      ) : board.canEdit && onHandle ? (
        SIDES.map((side) => (
          <button
            key={side}
            type="button"
            tabIndex={-1}
            className="idea-board__handle nodrag"
            data-side={side}
            aria-label={`Add a linked card ${side === 'top' ? 'above' : side === 'bottom' ? 'below' : `to the ${side}`} of ${name}`}
            title="Click: linked card · Drag: connect"
            onPointerDown={(event) => onHandle(event, note.id)}
            onClick={(event) => {
              event.stopPropagation();
              onQuickAdd(note.id, side);
            }}
          >
            <PlusIcon size={10} strokeWidth={2.6} aria-hidden />
          </button>
        ))
      ) : null}
      {selected && !grouped ? (
        <IdeaNodeTopPanel
          props={bodyProps}
          actions={allNodeActions(bodyProps, {
            rename: () => setRenaming(true),
            duplicate: onDuplicate,
          })}
          pendingSource={pendingSource}
          onConnect={onConnect}
          onDelete={onDelete}
          // Far out the header shows the title alone: the toolbar keeps "Turn into".
          typeInHeader={!mini && !far}
        />
      ) : null}
      {mini ? (
        <div className="idea-node__mini" title={`${module.label}: ${name}`}>
          <span className="idea-node__mini-icon" aria-hidden>
            <Icon size={22} strokeWidth={1.9} />
          </span>
          {renaming ? (
            <input
              ref={titleRef}
              className="idea-node__title-input"
              value={note.title}
              maxLength={100}
              aria-label="Note title"
              placeholder="Title"
              onChange={(event) => board.updateNote(note.id, { title: event.target.value })}
              onBlur={() => setRenaming(false)}
              onKeyDown={(event) => {
                if ((event.key === 'Enter' || event.key === 'Escape') && !isImeComposing(event)) {
                  event.preventDefault();
                  setRenaming(false);
                  focusCard(event.currentTarget);
                }
              }}
            />
          ) : (
            <h3 className="idea-node__title idea-node__mini-label">{name}</h3>
          )}
          <span
            className="idea-node__status idea-node__mini-status"
            data-status={note.status}
            aria-hidden
          />
        </div>
      ) : (
        <>
          <header
            className="idea-node__head"
            onClick={(event) => {
              if (event.altKey && board.canEdit) {
                event.stopPropagation();
                board.checkpoint();
                board.setNoteMeta(note.id, { collapsed: isCollapsed ? null : true });
              }
            }}
          >
            {board.canEdit && !locked ? (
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
            ) : null}
            <IdeaNodeTypeSwitch props={bodyProps} name={name} fallback={module} />
            {isBeatCard && beatTimestamp ? (
              editingBeatTs ? (
                <input
                  type="text"
                  className="idea-node__beat-ts-input nodrag"
                  data-testid="beat-timestamp-input"
                  aria-label="Beat timestamp"
                  value={beatTsDraft}
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setBeatTsDraft(e.target.value)}
                  onBlur={() => commitBeatTimestamp(beatTsDraft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitBeatTimestamp(beatTsDraft);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setEditingBeatTs(false);
                    }
                  }}
                />
              ) : (
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-node__beat-ts-pill nodrag"
                  data-testid="beat-timestamp-pill"
                  title={
                    board.canEdit ? 'Click to edit beat timestamp (MM:SS)' : `Beat ${beatTimestamp}`
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!board.canEdit) return;
                    setBeatTsDraft(beatTimestamp);
                    setEditingBeatTs(true);
                  }}
                >
                  {beatTimestamp}
                </button>
              )
            ) : null}
            {renaming ? (
              <input
                ref={titleRef}
                className="idea-node__title-input"
                value={note.title}
                maxLength={100}
                aria-label="Note title"
                placeholder="Title"
                onChange={(event) => board.updateNote(note.id, { title: event.target.value })}
                onBlur={() => setRenaming(false)}
                onKeyDown={(event) => {
                  if ((event.key === 'Enter' || event.key === 'Escape') && !isImeComposing(event)) {
                    event.preventDefault();
                    setRenaming(false);
                    focusCard(event.currentTarget);
                  }
                }}
              />
            ) : (
              <h3
                className="idea-node__title"
                title={
                  board.canEdit
                    ? `${name} — double-click to rename · ⌥Click header to collapse`
                    : name
                }
              >
                {name}
              </h3>
            )}
            {isBeatCard && beatCue ? (
              <button
                tabIndex={0}
                type="button"
                className="idea-node__beat-cue-pill nodrag"
                data-testid="beat-cue-pill"
                data-cue={beatCue.toLowerCase().split(':')[0]?.trim().replace(/\s+/g, '-')}
                title={
                  board.canEdit
                    ? `Visual cue: ${beatCue} (click to cycle ON CAMERA / SCREEN DEMO / CODE / B-ROLL / DIAGRAM)`
                    : `Visual cue: ${beatCue}`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  cycleBeatCue();
                }}
              >
                {beatCue.length > 14 ? `${beatCue.slice(0, 12)}…` : beatCue}
              </button>
            ) : null}
            {Badge ? (
              <IdeaNodeErrorBoundary resetKey={note} kind={note.kind} quiet>
                <Badge {...bodyProps} />
              </IdeaNodeErrorBoundary>
            ) : null}
            {peers.length > 0 ? (
              <NodePresenceAvatars peers={peers} nodeId={note.id} className="ml-auto mr-1" />
            ) : null}
            {note.priority ? (
              <StarIcon
                size={12}
                className="idea-node__focus"
                aria-label="Focus item"
                fill="currentColor"
              />
            ) : null}
            {pinned ? (
              <PinIcon size={11} className="idea-node__pin" aria-label="Pinned" strokeWidth={2.4} />
            ) : null}
            {locked ? (
              <LockIcon
                size={11}
                className="idea-node__lock"
                aria-label="Locked"
                strokeWidth={2.4}
              />
            ) : null}
            {/* Card tools sit quietly until the card is hovered, focused or picked
                (an annotated card keeps its annotation mark showing). */}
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
                  setNotePopoverOpen((prev) => !prev);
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
                      aria-label={
                        note.meta.maximized === true ? 'Restore card size' : 'Maximize card'
                      }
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
            <button
              tabIndex={!board.canEdit ? -1 : 0}
              type="button"
              className="idea-node__status"
              data-status={note.status}
              aria-label={`Status: ${STATUS_LABEL[note.status]}${board.canEdit ? ` — mark ${STATUS_LABEL[STATUS_NEXT[note.status]].toLowerCase()}` : ''}`}
              title={`${STATUS_LABEL[note.status]}${board.canEdit ? ' · click to advance (D: done)' : ''}`}
              disabled={!board.canEdit}
              onClick={(event) => {
                event.stopPropagation();
                board.checkpoint();
                board.updateNote(note.id, { status: STATUS_NEXT[note.status] });
              }}
            >
              {note.status === 'done' ? <CheckIcon size={9} strokeWidth={3.5} aria-hidden /> : null}
            </button>
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="idea-node__open"
                aria-label={`Open ${name}`}
                title="Open in a new tab"
                onClick={(event) => event.stopPropagation()}
              >
                <ArrowUpRightIcon size={13} />
              </a>
            ) : null}
          </header>

          {notePopoverOpen ? (
            <IdeaNodeNotePopover
              note={note}
              board={board}
              author={{ id: env.selfId?.(), name: env.selfName() }}
              onClose={() => setNotePopoverOpen(false)}
            />
          ) : null}

          {!isCollapsed && (nodeNote || tagSpec) ? (
            <div
              className="idea-node__note-strip nodrag"
              data-testid="card-note-strip"
              onClick={(e) => {
                e.stopPropagation();
                setNotePopoverOpen(true);
              }}
            >
              {tagSpec ? (
                <span
                  className="idea-node__note-strip-tag"
                  style={{
                    background: tagSpec.bg,
                    color: tagSpec.color,
                    borderColor: tagSpec.border,
                  }}
                >
                  {tagSpec.shortLabel}
                </span>
              ) : null}
              <span className="idea-node__note-strip-text">
                {nodeNote || `${tagSpec?.label ?? 'Note'} attached`}
              </span>
            </div>
          ) : null}

          {isCollapsed && (note.body.trim().length > 0 || note.tags.length > 0) ? (
            <div className="idea-node__capsule-peek" data-testid="card-capsule-peek" role="tooltip">
              {note.body.trim() ? (
                <p className="idea-node__capsule-peek-body">
                  {note.body.trim().slice(0, 140)}
                  {note.body.trim().length > 140 ? '…' : ''}
                </p>
              ) : null}
              {note.tags.length > 0 ? (
                <div className="idea-node__capsule-peek-tags">
                  {note.tags.slice(0, 3).map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {!isCollapsed ? (
            <div className="idea-node__body">
              <IdeaNodeErrorBoundary resetKey={note} kind={note.kind}>
                <Body {...bodyProps} />
              </IdeaNodeErrorBoundary>
            </div>
          ) : null}

          {!isCollapsed && hasMeta ? (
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
          ) : null}
        </>
      )}

      {/* Dense views show a display size, so resizing only happens at full size. */}
      {board.canEdit && density === 'comfortable' && !locked && !isCollapsed ? (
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
      ) : null}
    </>
  );
});
