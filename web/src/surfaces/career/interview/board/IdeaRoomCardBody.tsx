/**
 * Memory-room node — a palace room, pattern scene or problem painting on the
 * Ideas board. The static card shows the scene art, its locus, the recall cue
 * and the team's mnemonic notes (double-click edits the notes). A recall drill
 * hides all of it (the outline and exports too) until someone reveals the room.
 * The palace data and the art load once the card is first seen up close.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
  BrainIcon,
  ClipboardCopyIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  EyeIcon,
  EyeOffIcon,
  HourglassIcon,
  MapPinIcon,
  Maximize2Icon,
  NotebookPenIcon,
  PuzzleIcon,
  QuoteIcon,
  SquareArrowOutUpRightIcon,
  TagIcon,
  VoteIcon,
  XIcon,
} from 'lucide-react';
import { getLiveCatalog, useCatalogItem } from '@/content/catalogStore';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { relativeTime } from '@/lib/utils/relativeTime';
import { copyTextToClipboard } from '../interviewControls';
import type { IdeaNote } from './ideaBoardDocument';
import { trapDialogTab } from './ideaCardBodyKit';
import { IdeaNotesEditor } from './ideaCardNotesEditor';
import { ideaNoteUrl } from './ideaBoardLinks';
import { candidatePolicy } from './ideaBoardViewer';
import {
  cachedRoomPalaces,
  describeRoom,
  findLocus,
  practiceProblemFor,
  roomHref,
  roomQuizIntent,
  useRoomPalaces,
  wantsPalaceData,
  type RoomLocus,
  type RoomView,
} from './ideaRoomNode';
import { SettingsRow, SettingsSwitch } from './IdeaSettingsControls';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import './idea-node-room.css';

const SPRINT_MINUTES = 2;

// ---- art lightbox: one at a time, opened from the body or the action menu ----

let lightboxId: string | null = null;
const lightboxListeners = new Set<() => void>();

function setLightbox(id: string | null): void {
  if (lightboxId === id) return;
  lightboxId = id;
  for (const listener of lightboxListeners) listener();
}

function closeLightbox(): void {
  setLightbox(null);
}

function subscribeLightbox(listener: () => void): () => void {
  lightboxListeners.add(listener);
  return () => lightboxListeners.delete(listener);
}

function useLightboxOpen(id: string): boolean {
  return useSyncExternalStore(
    subscribeLightbox,
    () => lightboxId === id,
    () => false,
  );
}

// ---- room data ----

/** `load`: fetch the palace data if missing; off, it only reads what another card loaded. */
function useRoom(note: IdeaNote, load: boolean): { view: RoomView; locus: RoomLocus | null } {
  const { referenceId, palaceId, media, meta } = note;
  const palaces = useRoomPalaces(load && wantsPalaceData(note));
  const item = useCatalogItem(referenceId);
  return useMemo(() => {
    const ref = { referenceId, palaceId, media, meta };
    const locus = findLocus(palaces, ref);
    return { locus, view: describeRoom(ref, locus, () => item) };
  }, [palaces, referenceId, palaceId, media, meta, item]);
}

/** Same lookup without hooks, for actions, links and summaries. */
function roomNow(note: IdeaNote): { view: RoomView; locus: RoomLocus | null } {
  const locus = findLocus(cachedRoomPalaces(), note);
  return { locus, view: describeRoom(note, locus, (id) => getLiveCatalog().getItem(id)) };
}

function openInNewTab(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

// ---- views ----

function RoomLightbox({
  title,
  art,
  caption,
}: {
  title: string;
  art: string;
  caption: string | null;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        trapDialogTab(event, dialogRef.current);
        return;
      }
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeLightbox();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus();
    };
  }, []);
  if (typeof document === 'undefined') return null;
  // A fullscreen board only paints its own subtree.
  const host = document.fullscreenElement ?? document.body;
  return createPortal(
    <div
      ref={dialogRef}
      className="idea-room-lightbox nodrag"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} scene`}
      // Portal events still bubble through the card in React; keep them here.
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) closeLightbox();
      }}
    >
      <figure className="idea-room-lightbox__frame">
        <img src={art} alt={`${title} scene`} />
        {caption ? <figcaption>{caption}</figcaption> : null}
      </figure>
      <button
        tabIndex={0}
        ref={closeRef}
        type="button"
        className="idea-room-lightbox__close"
        aria-label="Close scene"
        onClick={closeLightbox}
      >
        <XIcon size={16} aria-hidden />
      </button>
    </div>,
    host,
  );
}

function RoomArt({ note, art }: { note: IdeaNote; art: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const title = note.title || 'Memory room';
  if (failed === art) {
    return (
      <div className="idea-room__art idea-room__art--failed">
        <DoorOpenIcon size={14} aria-hidden /> Scene art unavailable
      </div>
    );
  }
  return (
    <figure className="idea-room__art">
      <img
        src={art}
        alt={`${title} scene`}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setFailed(art)}
      />
      <button
        tabIndex={0}
        type="button"
        className="idea-room__expand"
        aria-label={`Expand ${title} art`}
        title="Expand"
        onClick={(event) => {
          event.stopPropagation();
          setLightbox(note.id);
        }}
      >
        <Maximize2Icon size={12} aria-hidden />
      </button>
    </figure>
  );
}

function RoomBodyContent(props: IdeaNodeBodyProps & { variantLocked?: boolean }) {
  const { note, board, env, editing, far, onStage = true } = props;
  // The host's "hide hints" setting: the hall's art, its place and its cue name
  // the pattern, so a candidate gets none of them (as on the problem card).
  const hintsHidden = candidatePolicy(env).hideHints || props.variantLocked === true;
  // Fetch the palace chunk and the art once the card is seen up close, then keep them.
  const visible = !far && onStage;
  const [seen, setSeen] = useState(visible);
  if (visible && !seen) setSeen(true);
  const { view } = useRoom(note, seen);
  const expanded = useLightboxOpen(note.id);
  // Read-only viewers can peek without clearing the drill for everyone.
  const [peeked, setPeeked] = useState<unknown>(null);
  const noteId = note.id;
  // Each drill run has its own key, so a peek never outlives the drill it revealed.
  const drillKey = note.meta.recallAt ?? true;
  const recall = note.meta.recall === true && peeked !== drillKey;
  useEffect(
    () => () => {
      if (lightboxId === noteId) closeLightbox();
    },
    [noteId],
  );
  // A drill started elsewhere hides the art; don't let it pop back afterwards.
  useEffect(() => {
    if (recall && lightboxId === noteId) closeLightbox();
  }, [recall, noteId]);

  const editingNotes = editing && board.canEdit;
  const notesEditor = editingNotes ? (
    <IdeaNotesEditor
      {...props}
      block="idea-room"
      label="Mnemonic notes"
      placeholder="Mnemonics, pegs, the story you walk…"
    />
  ) : null;
  // Mid-drill the editor stands alone so the scene stays hidden.
  if (editingNotes && recall)
    return <div className="idea-room idea-room--solo-editor">{notesEditor}</div>;

  const title = note.title || 'Memory room';
  const notes = note.body.trim();
  const cue = view.cue ?? view.blurb;
  const place = [view.where, view.stop].filter(Boolean).join(' · ');

  return (
    <div
      className="idea-room"
      data-testid={`idea-room-card-${note.referenceId || note.id}`}
      data-recall={recall || undefined}
      data-far={far || undefined}
      data-editing={editingNotes || undefined}
    >
      {recall ? (
        <div className="idea-room__drill" role="group" aria-label="Recall drill">
          <BrainIcon size={16} aria-hidden />
          <p>
            <strong>Recall drill</strong>
            <span>Walk the room from memory: its pattern, its cue, your pegs.</span>
          </p>
          <button
            tabIndex={0}
            type="button"
            className="idea-room__reveal"
            onClick={(event) => {
              event.stopPropagation();
              if (board.canEdit) {
                board.checkpoint();
                board.setNoteMeta(note.id, { recall: null, recallAt: null });
              } else {
                setPeeked(drillKey);
              }
            }}
          >
            <EyeIcon size={12} aria-hidden /> Reveal
          </button>
        </div>
      ) : (
        <>
          {hintsHidden ? (
            <p className="idea-room__where">
              <EyeOffIcon size={10} aria-hidden />
              <span>Pattern hidden</span>
            </p>
          ) : (
            <>
              {!far && seen && view.art ? <RoomArt note={note} art={view.art} /> : null}
              {place ? (
                <p className="idea-room__where">
                  <MapPinIcon size={10} aria-hidden />
                  <span>{place}</span>
                </p>
              ) : null}
              {cue ? (
                <p
                  className="idea-room__cue"
                  title={view.anchor ? `Anchor: ${view.anchor}` : undefined}
                >
                  <QuoteIcon size={10} aria-hidden />
                  <span>{cue}</span>
                </p>
              ) : null}
            </>
          )}
          {notesEditor ??
            (far ? null : notes ? (
              <p className="idea-room__notes">
                <NotebookPenIcon size={11} aria-hidden />
                <span>{notes}</span>
              </p>
            ) : (
              <p className="idea-room__notes idea-room__notes--empty">
                {board.canEdit
                  ? 'Double-click or press Enter to add mnemonics and pegs'
                  : 'No mnemonics yet.'}
              </p>
            ))}
        </>
      )}
      {expanded && view.art && !recall && !hintsHidden ? (
        <RoomLightbox title={title} art={view.art} caption={cue} />
      ) : null}
    </div>
  );
}

function VariantRoomBody(props: IdeaNodeBodyProps) {
  const access = useCatalogItemAccess(props.note.referenceId);
  return <RoomBodyContent {...props} variantLocked={access.state !== 'open'} />;
}

function RoomBody(props: IdeaNodeBodyProps) {
  return typeof props.note.meta.roomId === 'string' ? (
    <VariantRoomBody {...props} />
  ) : (
    <RoomBodyContent {...props} />
  );
}

function RoomBadge({ note }: IdeaNodeBodyProps) {
  // The body decides when the palace loads; the badge names it once it has.
  const { view } = useRoom(note, false);
  return view.palaceName ? (
    <span className="idea-node__chip" title={`Palace: ${view.palaceName}`}>
      {view.palaceName}
    </span>
  ) : null;
}

// ---- features ----

/** Start or end the recall drill for everyone; one undo step. */
function setRecall(note: IdeaNote, board: IdeaBoardApi, on: boolean): void {
  board.checkpoint();
  board.setNoteMeta(
    note.id,
    on ? { recall: true, recallAt: Date.now() } : { recall: null, recallAt: null },
  );
  if (on) closeLightbox();
}

function pegsLinkedFrom(note: IdeaNote, board: IdeaNodeBodyProps['board']): number {
  const targets = new Set(
    board.links.filter((link) => link.source === note.id).map((link) => link.target),
  );
  return board.notes.filter((other) => targets.has(other.id) && other.tags.includes('peg')).length;
}

function roomActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const canEdit = board.canEdit;
  const { view, locus } = roomNow(note);
  const title = note.title || 'Memory room';
  const recall = note.meta.recall === true;
  const href = roomHref(note, view, env.roomsStudioEnabled?.() !== false);
  // A candidate whose host hides hints gets neither the art nor the cue from the menus.
  const hintsHidden = candidatePolicy(env).hideHints;
  const cue = hintsHidden ? null : (view.cue ?? view.blurb);
  const practice = practiceProblemFor(view, getLiveCatalog());
  const practiceCard = practice
    ? board.notes.find((other) => other.kind === 'problem' && other.referenceId === practice.id)
    : undefined;
  const startRecall = () => setRecall(note, board, true);

  const actions: IdeaNodeAction[] = [
    {
      id: 'notes',
      label: note.body.trim() ? 'Edit mnemonic notes' : 'Add mnemonic notes',
      icon: NotebookPenIcon,
      group: 'edit',
      shortcut: 'Enter',
      disabled: !canEdit,
      run: () => setEditing(true),
    },
    {
      id: 'recall',
      label: recall ? 'End recall drill' : 'Recall drill',
      icon: BrainIcon,
      group: 'edit',
      primary: true,
      active: recall,
      disabled: !canEdit,
      run: () => {
        setRecall(note, board, !recall);
      },
    },
    {
      id: 'expand',
      label: 'Expand scene art',
      icon: Maximize2Icon,
      group: 'edit',
      disabled: !view.art || recall || hintsHidden,
      run: () => setLightbox(note.id),
    },
    {
      id: 'peg',
      label: 'Add peg card',
      icon: TagIcon,
      group: 'create',
      primary: true,
      disabled: !canEdit,
      run: () =>
        env.addLinked(
          note.id,
          { kind: 'idea', title: `Peg ${pegsLinkedFrom(note, board) + 1}`, tags: ['peg'] },
          { side: 'bottom', label: 'peg' },
        ),
    },
    {
      id: 'practice',
      label: practiceCard
        ? 'Show practice problem'
        : practice
          ? `Practice: ${practice.title}`
          : 'No practice problem mapped',
      icon: PuzzleIcon,
      group: 'create',
      disabled: !practice || (!practiceCard && !canEdit),
      run: () => {
        if (practiceCard) {
          env.select(practiceCard.id);
          env.reveal(practiceCard.id);
        } else if (practice) {
          env.addLinked(
            note.id,
            {
              kind: 'problem',
              title: practice.title.slice(0, 100),
              referenceId: practice.id,
              color: 'sky',
            },
            { side: 'left', label: 'practice' },
          );
        }
      },
    },
  ];

  // The quiz, the sprint and agenda lines (shared with the room) and the room
  // page itself all name the room or its cue: none of them for a candidate.
  if (hintsHidden) return actions;

  actions.push(
    {
      id: 'sprint',
      label: `Recall sprint · ${SPRINT_MINUTES} min`,
      icon: HourglassIcon,
      group: 'session',
      primary: true,
      run: () => {
        env.sendToToolkit(
          {
            intents: [
              { type: 'timebox', name: `Recall: ${title}`, minutes: SPRINT_MINUTES, start: true },
            ],
          },
          `Recall sprint: ${SPRINT_MINUTES} min on “${title}”`,
        );
        if (canEdit && !recall) startRecall();
      },
    },
    {
      id: 'quiz',
      label: 'Quiz the room',
      icon: VoteIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [roomQuizIntent(note, view, locus)], open: 'polls' },
          'Room quiz started',
        ),
    },
    {
      id: 'agenda',
      label: 'Add to agenda',
      icon: ClipboardListIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'note', list: 'agenda', text: `Walk the room: ${title}` }] },
          'Added to the session agenda',
        ),
    },
  );

  if (href) {
    actions.push({
      id: 'enter',
      label: 'Enter room',
      icon: SquareArrowOutUpRightIcon,
      group: 'app',
      run: () => openInNewTab(href),
    });
  }
  if (cue) {
    actions.push({
      id: 'copy-cue',
      label: 'Copy recall cue',
      icon: ClipboardCopyIcon,
      group: 'share',
      run: () => {
        void copyTextToClipboard(`${title}: ${cue}`).then((ok) =>
          env.notify(ok ? 'Recall cue copied' : 'Could not reach the clipboard'),
        );
      },
    });
  }
  return actions;
}

function RoomSettings({ note, board }: IdeaNodeBodyProps) {
  const recall = note.meta.recall === true;
  const at = note.meta.recallAt;
  // An out-of-range stamp makes an invalid Date, whose toISOString throws.
  const date = recall && typeof at === 'number' ? new Date(at) : null;
  const since = date && !Number.isNaN(date.getTime()) ? relativeTime(date.toISOString()) : '';
  return (
    <SettingsRow
      label="Recall drill"
      hint={
        recall
          ? `Hiding the scene, cue and notes${since ? ` · started ${since}` : ''}`
          : 'Hide the room until someone walks it from memory'
      }
    >
      <SettingsSwitch
        label="Recall drill"
        checked={recall}
        disabled={!board.canEdit}
        onChange={(on) => setRecall(note, board, on)}
      />
    </SettingsRow>
  );
}

export const ROOM_NODE: IdeaNodeKindModule = {
  kind: 'room',
  label: 'Memory room',
  icon: DoorOpenIcon,
  size: { width: 320, height: 272 },
  minSize: { width: 220, height: 160 },
  Body: RoomBody,
  Badge: RoomBadge,
  Settings: RoomSettings,
  actions: roomActions,
  edit: 'inline',
  // Palace rooms link straight to their chamber; only other rooms need the lookup.
  href: (note, env) => {
    // The room page shows the scene, cue and place the host's "hide hints" withholds.
    if (env && candidatePolicy(env).hideHints) return null;
    const roomsStudio = env?.roomsStudioEnabled?.() !== false;
    return ideaNoteUrl(note, roomsStudio) ?? roomHref(note, roomNow(note).view, roomsStudio);
  },
  summary: (note) => {
    // The outline and exports must not give the room away mid-drill.
    if (note.meta.recall === true) return 'Recall drill: hidden until the room is revealed';
    const { view } = roomNow(note);
    return [
      view.cue ? `Cue: ${view.cue}` : (view.blurb ?? ''),
      [view.where, view.stop].filter(Boolean).join(' · '),
      note.body.trim(),
    ]
      .filter(Boolean)
      .join('\n');
  },
  skin: () => 'notebook',
};
