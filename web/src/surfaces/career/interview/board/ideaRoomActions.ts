import {
  BrainIcon,
  ClipboardCopyIcon,
  ClipboardListIcon,
  HourglassIcon,
  Maximize2Icon,
  NotebookPenIcon,
  PuzzleIcon,
  SquareArrowOutUpRightIcon,
  TagIcon,
  VoteIcon,
} from 'lucide-react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { getLiveCatalog } from '@/content/catalogStore';
import { copyTextToClipboard } from '../interviewControls';
import type { IdeaNote } from './ideaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';
import {
  cachedRoomPalaces,
  describeRoom,
  findLocus,
  practiceProblemFor,
  roomHref,
  roomQuizIntent,
  type RoomLocus,
  type RoomView,
} from './ideaRoomNode';
import type { IdeaNodeAction, IdeaNodeBodyProps } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const SPRINT_MINUTES = 2;

/** Same lookup without hooks, for actions, links and summaries. */
export function roomNow(
  note: IdeaNote,
  runtime: AppRuntime = currentAppRuntime(),
): { view: RoomView; locus: RoomLocus | null } {
  const locus = findLocus(cachedRoomPalaces(runtime), note);
  return { locus, view: describeRoom(note, locus, (id) => getLiveCatalog().getItem(id)) };
}

function openInNewTab(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Start or end the recall drill for everyone; one undo step. */
export function setRoomRecall(
  note: IdeaNote,
  board: IdeaBoardApi,
  on: boolean,
  onCloseLightbox: () => void,
): void {
  board.checkpoint();
  board.setNoteMeta(
    note.id,
    on ? { recall: true, recallAt: Date.now() } : { recall: null, recallAt: null },
  );
  if (on) onCloseLightbox();
}

function pegsLinkedFrom(note: IdeaNote, board: IdeaNodeBodyProps['board']): number {
  const targets = new Set(
    board.links.filter((link) => link.source === note.id).map((link) => link.target),
  );
  return board.notes.filter((other) => targets.has(other.id) && other.tags.includes('peg')).length;
}

export function buildRoomActions(
  props: IdeaNodeBodyProps,
  lightbox: { open: (id: string) => void; close: () => void },
): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const canEdit = board.canEdit;
  const { view, locus } = roomNow(note, env.runtime);
  const title = note.title || 'Memory room';
  const recall = note.meta.recall === true;
  const href = roomHref(note, view, env.roomsStudioEnabled?.() !== false);
  const hintsHidden = candidatePolicy(env).hideHints;
  const cue = hintsHidden ? null : (view.cue ?? view.blurb);
  const practice = practiceProblemFor(view, getLiveCatalog());
  const practiceCard = practice
    ? board.notes.find((other) => other.kind === 'problem' && other.referenceId === practice.id)
    : undefined;
  const startRecall = () => setRoomRecall(note, board, true, lightbox.close);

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
        setRoomRecall(note, board, !recall, lightbox.close);
      },
    },
    {
      id: 'expand',
      label: 'Expand scene art',
      icon: Maximize2Icon,
      group: 'edit',
      disabled: !view.art || recall || hintsHidden,
      run: () => lightbox.open(note.id),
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
