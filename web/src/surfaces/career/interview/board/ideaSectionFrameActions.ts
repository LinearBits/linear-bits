import { chordHint } from '@/lib/utils/keyboard';
import {
  AlignLeftIcon,
  ArrowDownWideNarrowIcon,
  CheckCheckIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  ClipboardCopyIcon,
  ClipboardListIcon,
  Columns3Icon,
  CopyIcon,
  FoldVerticalIcon,
  LayersIcon,
  LayoutGridIcon,
  ListChecksIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  PresentationIcon,
  RotateCcwIcon,
  ScanIcon,
  SquareDashedMousePointerIcon,
  TagIcon,
  TimerIcon,
  Trash2Icon,
  UnfoldVerticalIcon,
  VoteIcon,
} from 'lucide-react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { countLabel } from '@/lib/utils/plural';
import { layerActions } from './ideaLayerActions';
import { copyTextToClipboard } from '../interviewControls';
import type { IdeaNote, IdeaNotePreset, IdeaSection } from './ideaBoardDocument';
import { batchBoardWrites, inOneTransaction } from './ideaBoardPresets';
import { requestBoardPresentation } from './ideaBoardPresentation';
import { cardSummary, nodeDefaultSize, storedNoteSize } from './ideaNodeKinds';
import type { IdeaNodeAction, IdeaNodeEnv } from './ideaNodeTypes';
import { boardNoRoomNotice } from './boardCapNotices';
import { OWNER_META_KEY } from './boardSharePolicy';
import { PIN_META_KEY } from './ideaBoardNavigation';
import {
  SECTION_MAX,
  SECTION_SEND_CAP,
  agendaIntents,
  arrangeInGrid,
  copyTitle,
  duplicatePlacement,
  fitToMembers,
  focusPlan,
  internalLinks,
  pickPollIntent,
  retroIntents,
  sameRect,
  sectionMarkdown,
  sectionProgress,
  sortMembers,
  timeboxIntent,
  timeboxMinutes,
  type CardSize,
} from './ideaSectionActions';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';

export function sectionCardSize(note: IdeaNote): CardSize {
  if (typeof storedNoteSize === 'function') {
    return storedNoteSize(note);
  }
  const size = nodeDefaultSize(note.kind);
  return { width: note.width ?? size.width, height: note.height ?? size.height };
}

export function summarizeSectionNote(
  note: IdeaNote,
  runtime: AppRuntime = currentAppRuntime(),
): string {
  return cardSummary(note, runtime);
}

export interface SectionActionContext {
  section: IdeaSection;
  board: IdeaBoardApi;
  members: readonly IdeaNote[];
  ordered: readonly IdeaNote[];
  env: IdeaNodeEnv;
  onAddNote: (section: IdeaSection, preset?: IdeaNotePreset) => void;
  onSelectNotes: (ids: string[]) => void;
  onSelect: (id: string) => void;
  onRunSection?: ((sectionId: string) => void) | undefined;
  rename: () => void;
  editTag: () => void;
  editDescription: () => void;
}

function duplicateSection({
  section,
  board,
  env,
  members,
  onSelect,
}: Pick<SectionActionContext, 'section' | 'board' | 'env' | 'members' | 'onSelect'>): void {
  if ((board.allSections ?? board.sections).length >= SECTION_MAX) {
    env.notify(`A board holds up to ${SECTION_MAX} sections`);
    return;
  }
  const room = board.noteRoom();
  if (members.length > room) {
    env.notify(boardNoRoomNotice(members.length, room));
    return;
  }
  const at = duplicatePlacement(
    section,
    board.sections.filter((item) => item.id !== section.id),
  );
  const dx = at.x - section.x;
  const dy = at.y - section.y;
  const copies = new Map<string, string>();
  board.checkpoint();
  const write = () => {
    const id = section.visibility
      ? board.addSection(at, { like: section.id })
      : board.addSection(at);
    if (!id) return undefined;
    board.updateSection(id, {
      title: copyTitle(section.title),
      color: section.color,
      label: section.label,
      description: section.description,
      width: section.width,
      height: section.height,
      ...(section.collapsed ? { collapsed: true } : {}),
    });
    for (const note of members) {
      const { [OWNER_META_KEY]: _owner, [PIN_META_KEY]: _pin, ...meta } = note.meta;
      const point = { x: note.x + dx, y: note.y + dy };
      const preset = { ...note, meta };
      const noteId = note.visibility
        ? board.addNote(point, id, preset, { like: note.id })
        : board.addNote(point, id, preset);
      if (!noteId) continue;
      copies.set(note.id, noteId);
      board.updateNote(noteId, {
        title: note.title,
        status: note.status,
        assignee: note.assignee,
        priority: note.priority,
      });
      if (note.blocksJson && !note.rich) board.updateNoteBlocks(noteId, note.blocksJson);
    }
    for (const link of internalLinks(board.links, copies))
      board.addLink(link.source, link.target, link.style, link.label);
    return id;
  };
  const local = board.localDoc;
  const copyId = inOneTransaction(board, () => (local ? local.transact(write) : write()));
  if (!copyId) {
    env.notify('Could not duplicate the section');
    return;
  }
  onSelect(copyId);
  const name = section.title.trim() || 'Untitled section';
  env.notify(`Duplicated “${name}” with ${copies.size} ${copies.size === 1 ? 'card' : 'cards'}`);
}

export function buildSectionActions({
  section,
  board,
  env,
  members,
  ordered,
  onAddNote,
  onSelectNotes,
  onSelect,
  onRunSection,
  rename,
  editTag,
  editDescription,
}: SectionActionContext): IdeaNodeAction[] {
  const canEdit = board.canEdit;
  const shared = candidatePolicy(env).hideHints
    ? ordered.filter((note) => note.kind !== 'room')
    : ordered;
  const published = shared.filter((note) => !note.visibility);
  const progress = sectionProgress(members);
  const name = section.title.trim() || 'Untitled section';
  const empty = members.length === 0;
  const layoutOff = !canEdit || empty || section.collapsed;
  const allDone = progress.total > 0 && progress.done === progress.total;
  const sentCount = Math.min(published.length, SECTION_SEND_CAP);
  const sentWord = `${sentCount}${published.length > sentCount ? ` of ${published.length}` : ''} ${
    published.length === 1 ? 'card' : 'cards'
  }`;
  const minutes = timeboxMinutes(members);
  const summarize = (note: IdeaNote) => summarizeSectionNote(note, env.runtime);
  const poll = pickPollIntent(section, published, summarize);
  const focus = focusPlan(board.sections, section.id);

  const relayout = (order: readonly IdeaNote[], message: string) => {
    if (!order.length) return;
    const plan = arrangeInGrid(section, order, sectionCardSize);
    board.checkpoint();
    board.moveNotes(plan.moves);
    if (plan.width !== section.width || plan.height !== section.height)
      board.updateSection(section.id, { width: plan.width, height: plan.height });
    env.notify(message);
  };

  const run: IdeaNodeAction[] = onRunSection
    ? [
        {
          id: 'run',
          label: 'Run section',
          icon: PlayIcon,
          group: 'session',
          primary: true,
          disabled: !canEdit || empty,
          run: () => onRunSection(section.id),
        },
      ]
    : [];

  return [
    ...run,
    {
      id: 'present',
      label: 'Present from here',
      icon: PresentationIcon,
      group: 'share',
      run: () => requestBoardPresentation(`section:${section.id}`),
    },
    {
      id: 'rename',
      label: 'Rename',
      icon: PencilIcon,
      group: 'edit',
      shortcut: 'F2',
      disabled: !canEdit,
      run: rename,
    },
    {
      id: 'tag',
      label: 'Edit phase tag',
      icon: TagIcon,
      group: 'edit',
      disabled: !canEdit,
      run: editTag,
    },
    {
      id: 'describe',
      label: 'Edit description',
      icon: AlignLeftIcon,
      group: 'edit',
      disabled: !canEdit || section.collapsed,
      run: editDescription,
    },
    {
      id: 'stack',
      label: section.stacked ? 'Spread cards' : 'Stack cards',
      icon: section.stacked ? LayoutGridIcon : LayersIcon,
      group: 'edit',
      disabled: !canEdit || section.collapsed || (!section.stacked && members.length < 2),
      run: () => {
        board.checkpoint();
        board.updateSection(section.id, { stacked: !section.stacked });
      },
    },
    {
      id: 'fold',
      label: section.collapsed ? 'Unfold section' : 'Fold section',
      icon: section.collapsed ? UnfoldVerticalIcon : FoldVerticalIcon,
      group: 'edit',
      disabled: !canEdit,
      run: () => {
        board.checkpoint();
        board.updateSection(section.id, { collapsed: !section.collapsed });
      },
    },
    {
      id: 'focus',
      label: focus?.mode === 'unfold' ? 'Unfold other sections' : 'Fold other sections',
      icon: focus?.mode === 'unfold' ? ChevronsUpDownIcon : ChevronsDownUpIcon,
      group: 'edit',
      disabled: !canEdit || !focus,
      run: () => {
        if (!focus) return;
        board.checkpoint();
        for (const change of focus.changes)
          board.updateSection(change.id, { collapsed: change.collapsed });
        const others = focus.changes.filter((change) => change.id !== section.id).length;
        env.notify(
          focus.mode === 'fold'
            ? `Folded ${others} other ${others === 1 ? 'section' : 'sections'}`
            : `Unfolded ${others} ${others === 1 ? 'section' : 'sections'}`,
        );
      },
    },
    {
      id: 'duplicate',
      label: 'Duplicate section',
      icon: CopyIcon,
      group: 'edit',
      disabled: !canEdit,
      run: () => duplicateSection({ section, board, env, members, onSelect }),
    },
    {
      id: 'status-all',
      label: allDone ? 'Reopen all cards' : 'Mark all done',
      icon: allDone ? RotateCcwIcon : CheckCheckIcon,
      group: 'edit',
      disabled: !canEdit || empty,
      run: () => {
        board.checkpoint();
        const status = allDone ? 'open' : 'done';
        batchBoardWrites(board, () => {
          for (const note of members)
            if (note.status !== status) board.updateNote(note.id, { status });
        });
        env.notify(
          allDone ? `Reopened ${countLabel(members.length, 'card')}` : `Marked ${name} done`,
        );
      },
    },
    {
      id: 'select-all',
      label: 'Select all cards',
      icon: SquareDashedMousePointerIcon,
      group: 'edit',
      disabled: empty || section.collapsed,
      run: () => onSelectNotes(ordered.map((note) => note.id)),
    },
    {
      id: 'add-card',
      label: 'Add card',
      icon: PlusIcon,
      group: 'create',
      disabled: !canEdit,
      run: () => onAddNote(section),
    },
    {
      id: 'tidy',
      label: 'Tidy up',
      icon: LayoutGridIcon,
      group: 'create',
      primary: true,
      disabled: layoutOff,
      run: () => relayout(ordered, 'Cards tidied into a grid'),
    },
    {
      id: 'fit',
      label: 'Fit frame to cards',
      icon: ScanIcon,
      group: 'create',
      disabled: layoutOff,
      run: () => {
        const rect = fitToMembers(members, sectionCardSize, section.description);
        if (!rect || sameRect(rect, section)) return;
        board.checkpoint();
        board.updateSection(section.id, rect, { carryNotes: false });
        env.notify('Frame fitted to its cards');
      },
    },
    {
      id: 'sort-votes',
      label: 'Sort by votes',
      icon: ArrowDownWideNarrowIcon,
      group: 'create',
      disabled: layoutOff || members.length < 2,
      run: () =>
        relayout(sortMembers(members, 'votes', sectionCardSize), 'Sorted by votes, most first'),
    },
    {
      id: 'sort-status',
      label: 'Sort by status',
      icon: ListChecksIcon,
      group: 'create',
      disabled: layoutOff || members.length < 2,
      run: () =>
        relayout(sortMembers(members, 'status', sectionCardSize), 'Sorted: open, working, done'),
    },
    {
      id: 'sort-title',
      label: 'Sort by title',
      icon: ArrowDownWideNarrowIcon,
      group: 'create',
      disabled: layoutOff || members.length < 2,
      run: () => relayout(sortMembers(members, 'title', sectionCardSize), 'Sorted cards by title'),
    },
    {
      id: 'timebox',
      label: `Timebox ${minutes} min`,
      icon: TimerIcon,
      group: 'session',
      primary: true,
      run: () =>
        env.sendToToolkit(
          { intents: [timeboxIntent(section, members)] },
          `Timer running: ${minutes} min on “${name}”`,
        ),
    },
    {
      id: 'agenda',
      label: 'Send cards to agenda',
      icon: ClipboardListIcon,
      group: 'session',
      disabled: !published.length,
      run: () =>
        env.sendToToolkit(
          { intents: agendaIntents(section, published, summarize) },
          `Added ${sentWord} to the agenda`,
        ),
    },
    {
      id: 'retro',
      label: 'Send cards to retro',
      icon: Columns3Icon,
      group: 'session',
      disabled: !published.length,
      run: () =>
        env.sendToToolkit(
          { intents: retroIntents(section, published, summarize) },
          `Added ${sentWord} to the retro board`,
        ),
    },
    {
      id: 'poll',
      label: 'Poll: which card?',
      icon: VoteIcon,
      group: 'session',
      disabled: !poll,
      run: () => {
        if (poll) env.sendToToolkit({ intents: [poll], open: 'polls' }, 'Poll started');
      },
    },
    {
      id: 'copy-markdown',
      label: 'Copy as Markdown',
      icon: ClipboardCopyIcon,
      group: 'share',
      run: () => {
        void copyTextToClipboard(sectionMarkdown(section, shared, summarize)).then((ok) =>
          env.notify(ok ? 'Section copied as Markdown' : 'Could not reach the clipboard'),
        );
      },
    },
    {
      id: 'delete',
      label: 'Delete section',
      icon: Trash2Icon,
      group: 'edit',
      danger: true,
      disabled: !canEdit,
      run: () => {
        board.checkpoint();
        board.removeSection(section.id);
        env.notify(`Section deleted, its cards stay. Undo with ${chordHint('⌘Z')}`);
      },
    },
    ...layerActions(board, { sections: [section.id] }, section.id, env.notify),
  ];
}
