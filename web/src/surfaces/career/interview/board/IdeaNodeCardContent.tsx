import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRightIcon, CheckIcon, LockIcon, PinIcon, PlusIcon, StarIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { IdeaNote } from './ideaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';
import { focusCard } from './ideaCardBodyKit';
import { compactShowsSummary, nodeKind } from './ideaNodeKinds';
import { useNodeKindStatus } from './ideaNodeLoader';
import { allNodeActions } from './ideaNodeCommonActions';
import { isLocked, isPinned } from './ideaBoardNavigation';
import type { IdeaNodeBodyProps, IdeaNodeEnv, IdeaNodeSide } from './ideaNodeTypes';
import { IdeaNodeTopPanel } from './IdeaNodeTopPanel';
import { IdeaNodeTypeSwitch } from './IdeaNodeTypeSwitch';
import { IdeaNoteShape, shapeAllowed } from './IdeaNoteShape';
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
import { IdeaNodeErrorBoundary } from './IdeaNodeErrorBoundary';
import { isImeComposing } from '@/lib/utils/keyboard';
import type { BoardDensity } from './ideaBoardAppearance';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { IdeaNodeMetaFooter, IdeaNodeResizeHandles } from './IdeaNodeCardChrome';
import {
  IdeaNodeBeatCue,
  IdeaNodeBeatTimestamp,
  IdeaNodeHeadTools,
  IdeaNodeMoveHandle,
  useBeatCardMeta,
} from './IdeaNodeCardHeaderControls';

export interface IdeaNodeCardRunView {
  state: 'active' | 'done' | 'queued' | 'muted' | null;
  order: number | null;
  stepMs?: number | undefined;
  elapsedMs?: number | undefined;
  paused?: boolean | undefined;
  stamp?: number | undefined;
}

export interface IdeaNodeCardContentProps {
  note: IdeaNote;
  board: IdeaBoardApi;
  env: IdeaNodeEnv;
  revision: unknown;
  canEdit: boolean;
  pendingSource: string | null;
  connecting: boolean;
  selected: boolean;
  grouped?: boolean | undefined;
  width: number;
  height: number;
  density: BoardDensity;
  run?: IdeaNodeCardRunView | undefined;
  editing: boolean;
  renaming: boolean;
  far: boolean;
  onStage?: boolean | undefined;
  linkCount: number;
  peers?: readonly PeerSelection[] | undefined;
  onConnect: (id: string) => void;
  onResize: (event: React.PointerEvent<HTMLElement>, note: IdeaNote) => void;
  onHandle?: ((event: React.PointerEvent<HTMLElement>, id: string) => void) | undefined;
  onQuickAdd: (id: string, side: IdeaNodeSide) => void;
  onEditingChange: (id: string | null) => void;
  onRenamingChange: (id: string | null) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

const SIDES: readonly IdeaNodeSide[] = ['top', 'right', 'bottom', 'left'];
const NO_PEERS: readonly PeerSelection[] = [];
const STATUS_NEXT = { open: 'working', working: 'done', done: 'open' } as const;
const STATUS_LABEL = { open: 'Open', working: 'Working', done: 'Done' } as const;

export function shownNodeTitle(note: IdeaNote, env: IdeaNodeEnv): string {
  if (note.kind === 'room' && candidatePolicy(env).hideHints) return 'Memory room';
  return note.title || 'Untitled';
}

export const IdeaNodeCardContent = memo(function IdeaNodeCardContent({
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
  const runtime = useAppRuntime();
  useNodeKindStatus(note.kind);
  const module = nodeKind(note.kind, runtime);
  const mini = density === 'mini';
  const shape = shapeAllowed(note.kind) && !mini ? note.shape : 'card';
  const setRenaming = (next: boolean) => {
    if (next) board.checkpoint();
    onRenamingChange(next ? note.id : null);
  };
  const titleRef = useRef<HTMLInputElement>(null);
  const voted = !!board.voterId && note.votes.includes(board.voterId);
  const name = shownNodeTitle(note, env);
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
  const {
    isBeatCard,
    beatTimestamp,
    beatCue,
    editingBeatTs,
    setEditingBeatTs,
    beatTsDraft,
    setBeatTsDraft,
    commitBeatTimestamp,
    cycleBeatCue,
  } = useBeatCardMeta(note, board);
  const nodeNote = readCardNodeNote(note);
  const nodeNoteTag = readCardNodeNoteTag(note);
  const nodeOpenComments = openCardNodeCommentCount(note);
  const hasNodeNotes = hasCardNodeAnnotations(note);
  const tagSpec = nodeNoteTag ? SYSTEM_NODE_NOTE_TAGS.find((t) => t.id === nodeNoteTag) : undefined;
  const hasMeta = note.tags.length > 0 || !!note.assignee || note.votes.length > 0 || linkCount > 0;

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
              <IdeaNodeMoveHandle note={note} board={board} name={name} />
            ) : null}
            <IdeaNodeTypeSwitch props={bodyProps} name={name} fallback={module} />
            {isBeatCard && beatTimestamp ? (
              <IdeaNodeBeatTimestamp
                beatTimestamp={beatTimestamp}
                canEdit={board.canEdit}
                editing={editingBeatTs}
                draft={beatTsDraft}
                onStartEdit={() => {
                  setBeatTsDraft(beatTimestamp);
                  setEditingBeatTs(true);
                }}
                onDraftChange={setBeatTsDraft}
                onCommit={commitBeatTimestamp}
                onCancel={() => setEditingBeatTs(false)}
              />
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
              <IdeaNodeBeatCue beatCue={beatCue} canEdit={board.canEdit} onCycle={cycleBeatCue} />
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
            <IdeaNodeHeadTools
              note={note}
              board={board}
              bodyProps={bodyProps}
              name={name}
              locked={locked}
              mini={mini}
              isCollapsed={isCollapsed}
              hasNodeNotes={hasNodeNotes}
              nodeNote={nodeNote}
              tagSpec={tagSpec}
              nodeOpenComments={nodeOpenComments}
              notePopoverOpen={notePopoverOpen}
              onToggleNotePopover={() => setNotePopoverOpen((prev) => !prev)}
            />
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
            <IdeaNodeMetaFooter
              note={note}
              board={board}
              name={name}
              linkCount={linkCount}
              voted={voted}
            />
          ) : null}
        </>
      )}

      {board.canEdit && density === 'comfortable' && !locked && !isCollapsed ? (
        <IdeaNodeResizeHandles
          note={note}
          name={name}
          module={module}
          board={board}
          cardW={cardW}
          cardH={cardH}
          hasMeta={hasMeta}
          onResize={onResize}
        />
      ) : null}
    </>
  );
});
