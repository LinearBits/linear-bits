import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlignLeftIcon,
  ArrowDownWideNarrowIcon,
  CheckCheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  ClipboardCopyIcon,
  ClipboardListIcon,
  ClockIcon,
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
  ThumbsUpIcon,
  TimerIcon,
  Trash2Icon,
  UnfoldVerticalIcon,
  VoteIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { IdeaLayerBadge } from './IdeaLayerBadge';
import { layerActions } from './ideaLayerActions';
import { copyTextToClipboard } from '../interviewControls';
import type {
  IdeaColor,
  IdeaKind,
  IdeaNote,
  IdeaNotePreset,
  IdeaSection,
} from './ideaBoardDocument';
import { batchBoardWrites, inOneTransaction } from './ideaBoardPresets';
import { requestBoardPresentation } from './ideaBoardPresentation';
import { cardSummary, nodeDefaultSize, nodeKind, storedNoteSize } from './ideaNodeKinds';
import type { IdeaNodeAction, IdeaNodeEnv } from './ideaNodeTypes';
import { boardNoRoomNotice } from './boardCapNotices';
import { OWNER_META_KEY } from './boardSharePolicy';
import { PIN_META_KEY } from './ideaBoardNavigation';
import {
  DEFAULT_CARD_MINUTES,
  SECTION_COMPACT_WIDTH,
  SECTION_MAX,
  SECTION_SEND_CAP,
  SECTION_WIDE_WIDTH,
  agendaIntents,
  arrangeInGrid,
  cardLabel,
  copyTitle,
  descriptionTokens,
  duplicatePlacement,
  fitToMembers,
  focusPlan,
  formatMinutes,
  internalLinks,
  kindCounts,
  pickPollIntent,
  plannedMinutes,
  readingOrder,
  retroIntents,
  sameRect,
  sectionMarkdown,
  sectionMembers,
  sectionProgress,
  sectionStatus,
  sortMembers,
  timeboxIntent,
  timeboxMinutes,
  topVoted,
  type CardSize,
} from './ideaSectionActions';
import { IdeaSectionTopPanel, type SectionAddKind } from './IdeaSectionTopPanel';
import './idea-node-section.css';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';

/** A folded section is just its header (38px + the 1px border). */
export const SECTION_COLLAPSED_H = 40;
/** Controls own their presses; everything else on a frame starts a move. */
const NO_DRAG =
  'button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="toolbar"], .nodrag';

const STATUS_WORD = { open: 'not started', working: 'in progress', done: 'all done' } as const;
/** Kinds shown as icons in the header's flow summary before "+N". */
const FLOW_KINDS_SHOWN = 4;

/** Card kinds the "Add card" menu offers, with the same presets as the board's add menus. */
const ADD_KINDS: readonly {
  kind: IdeaKind;
  title: string;
  color?: IdeaColor;
  language?: string;
}[] = [
  { kind: 'idea', title: 'Idea' },
  { kind: 'question', title: 'Question' },
  { kind: 'decision', title: 'Decision' },
  { kind: 'code', title: 'Code solution', color: 'sky', language: 'java' },
  { kind: 'whiteboard', title: 'Sketch board', color: 'lavender' },
  { kind: 'image', title: 'Image', color: 'mint' },
];

type Draft = { id: string; x: number; y: number; width?: number; height?: number };

/** A card's footprint on the board (its own size, else its kind's default). */
function sectionCardSize(note: IdeaNote): CardSize {
  if (typeof storedNoteSize === 'function') {
    return storedNoteSize(note);
  }
  const size = nodeDefaultSize(note.kind);
  return { width: note.width ?? size.width, height: note.height ?? size.height };
}

/** One-line plain summary from the card's kind module (search/export wording). */
function summarize(note: IdeaNote): string {
  return cardSummary(note);
}

interface SectionActionContext {
  section: IdeaSection;
  board: IdeaBoardApi;
  /** The frame's cards and the same cards in reading order (precomputed by the frame). */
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

/**
 * Copy the frame (title, tag, description, colour, size) and its cards with
 * their relative positions and the links between them, as one undo step and
 * one Yjs transaction.
 */
function duplicateSection({
  section,
  board,
  env,
  members,
  onSelect,
}: Pick<SectionActionContext, 'section' | 'board' | 'env' | 'members' | 'onSelect'>): void {
  // The caps are the whole board's (every page), as the document counts them.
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
  // Each copy stays in its original's layer: a private or host-only frame or
  // card copied into the room's document reached every guest.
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
      // A copy is the copier's and is not pinned (as a card's duplicate is).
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
  // One transaction per document: the local layer's copies land together too.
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

/**
 * Every section feature as card-style actions. The toolbar shows the
 * `primary` ones, its ⋯ overflow lists them all; exported so the right-click
 * menu can offer the same list.
 */
function sectionActions({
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
  // What the section sends or copies (poll, agenda, retro, Markdown) leaves out
  // memory rooms while the host hides hints from this candidate: a room's name
  // and cue give its pattern away.
  const shared = candidatePolicy(env).hideHints
    ? ordered.filter((note) => note.kind !== 'room')
    : ordered;
  // The room's agenda, retro and polls never get this viewer's private or
  // host-only cards; only the local Markdown copy keeps them.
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
        env.notify('Section deleted, its cards stay. Undo with ⌘Z');
      },
    },
    ...layerActions(board, { sections: [section.id] }, section.id, env.notify),
  ];
}

/** Description text with `**bold**` and `` `code` `` runs, as React nodes (no HTML). */
function DescriptionText({ text }: { text: string }) {
  return (
    <>
      {descriptionTokens(text).map((token, index) => {
        const key = `${index}-${token.type}`;
        if (token.type === 'bold') return <strong key={key}>{token.text}</strong>;
        if (token.type === 'code') return <code key={key}>{token.text}</code>;
        return <Fragment key={key}>{token.text}</Fragment>;
      })}
    </>
  );
}

/** Calls `onDone` once per edit, whichever of Enter / Esc / blur gets there first. */
function useFinishOnce<T>(onDone: (value: T | null, refocus: boolean) => void) {
  const done = useRef(false);
  return (value: T | null, refocus: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(value, refocus);
  };
}

/** Inline editor for the phase tag: Enter, Esc or blur saves (⌘Z reverts). */
function SectionTagEditor({
  initial,
  onDone,
}: {
  initial: string;
  onDone: (value: string | null, refocus: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const finish = useFinishOnce(onDone);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <input
      ref={ref}
      className="idea-section__tag idea-section__tag-input nodrag"
      value={value}
      maxLength={32}
      aria-label="Phase tag"
      placeholder="Phase tag"
      spellCheck={false}
      size={Math.max(8, value.length + 1)}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value, false)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        finish(value, true);
      }}
    />
  );
}

/** Inline editor for the title: Enter, Esc or blur saves (one undo step; ⌘Z reverts). */
function SectionTitleEditor({
  initial,
  onDone,
}: {
  initial: string;
  onDone: (value: string | null, refocus: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const finish = useFinishOnce(onDone);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <input
      ref={ref}
      className="idea-section__title-input"
      value={value}
      maxLength={100}
      aria-label="Section title"
      placeholder="Section title"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value, false)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        finish(value, true);
      }}
    />
  );
}

/** Inline editor for the description: ⌘⏎, Esc or blur saves. */
function SectionDescriptionEditor({
  initial,
  onDone,
}: {
  initial: string;
  onDone: (value: string | null, refocus: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  const finish = useFinishOnce(onDone);
  useEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  }, []);
  return (
    <textarea
      ref={ref}
      className="idea-section__desc-input nodrag"
      value={value}
      maxLength={600}
      rows={3}
      aria-label="Section description"
      placeholder="What happens here? **bold** and `code` work"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value, false)}
      onKeyDown={(event) => {
        const save =
          event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey));
        if (!save) return;
        event.preventDefault();
        event.stopPropagation();
        finish(value, true);
      }}
    />
  );
}

export const IdeaSectionFrame = memo(function IdeaSectionFrame({
  section,
  board,
  env,
  draft,
  selected,
  grouped = false,
  dragging,
  onSelect,
  onDrag,
  onResize,
  onAddNote,
  onSelectNotes,
  onRunSection,
  members: membersProp,
  stackHeight,
  revision,
}: {
  section: IdeaSection;
  board: IdeaBoardApi;
  /** Board services shared with cards: toolkit bridge, notices, reveal. */
  env: IdeaNodeEnv;
  draft: Draft | undefined;
  selected: boolean;
  /** Part of a multi-selection (⌘A): highlighted, without its own toolbar. */
  grouped?: boolean | undefined;
  dragging: boolean;
  onSelect: (id: string) => void;
  onDrag: (event: PointerEvent<HTMLElement>, id: string, x: number, y: number) => void;
  onResize: (event: PointerEvent<HTMLElement>, section: IdeaSection) => void;
  onAddNote: (section: IdeaSection, preset?: IdeaNotePreset) => void;
  /** Select these cards (multi-selection). */
  onSelectNotes: (ids: string[]) => void;
  /** Run the section's cards in the flow runner; the "Run section" action shows only when set. */
  onRunSection?: ((sectionId: string) => void) | undefined;
  /**
   * The frame's cards, precomputed by the board (one pass for every frame) and
   * stable across drag and pan frames. Read from `board.notes` when absent.
   */
  members?: readonly IdeaNote[] | undefined;
  /** Drawn height while the group's cards are stacked (the board computes the deck). */
  stackHeight?: number | undefined;
  /** Extra key for the derived header data (counts, order, top vote); change it to recompute. */
  revision?: unknown;
}) {
  const [field, setField] = useState<'title' | 'tag' | 'description' | null>(null);
  const frameRef = useRef<HTMLElement>(null);
  const [world, setWorld] = useState<HTMLElement | null>(null);
  const [accent, setAccent] = useState('');
  useEffect(() => {
    const frame = frameRef.current;
    if (!selected || !frame) return;
    setWorld(frame.closest<HTMLElement>('.idea-board__world'));
    // The portalled toolbar sits outside the frame, so it carries the frame's colour.
    setAccent(getComputedStyle(frame).getPropertyValue('--idea-accent').trim());
  }, [selected, section.color]);
  const x = draft?.x ?? section.x;
  const y = draft?.y ?? section.y;
  const width = draft?.width ?? section.width;
  const height = section.collapsed
    ? SECTION_COLLAPSED_H
    : (stackHeight ?? draft?.height ?? section.height);
  const stacked = !!stackHeight && !section.collapsed;
  const name = section.title.trim() || 'Untitled section';
  const label = section.label.trim();
  const description = section.description.trim();
  // Header data only changes with the cards, never with a drag or pan frame.
  const notes = board.notes;
  const members = useMemo(
    () => membersProp ?? sectionMembers(notes, section.id),
    [membersProp, notes, section.id],
  );
  const { ordered, progress, status, top, kinds, planned } = useMemo(() => {
    void revision;
    const inOrder = readingOrder(members, sectionCardSize);
    const counts = sectionProgress(members);
    return {
      ordered: inOrder,
      progress: counts,
      status: sectionStatus(counts),
      top: topVoted(members),
      kinds: kindCounts(inOrder),
      planned: plannedMinutes(members),
    };
  }, [members, revision]);
  const editing = board.canEdit ? field : null;
  const size =
    width < SECTION_COMPACT_WIDTH ? 'compact' : width >= SECTION_WIDE_WIDTH ? 'wide' : undefined;
  const tagShown = !!label || editing === 'tag' || (selected && board.canEdit);

  const startRename = useCallback(() => {
    if (board.canEdit) setField('title');
  }, [board.canEdit]);
  const startTag = useCallback(() => {
    if (board.canEdit) setField('tag');
  }, [board.canEdit]);
  const startDescribe = useCallback(() => {
    if (board.canEdit && !section.collapsed) setField('description');
  }, [board.canEdit, section.collapsed]);
  const stopEditing = (refocus: boolean) => {
    setField(null);
    if (refocus) frameRef.current?.focus();
  };
  const saveTitle = (value: string | null, refocus: boolean) => {
    stopEditing(refocus);
    if (value === null || value === section.title) return;
    board.checkpoint();
    board.updateSection(section.id, { title: value });
  };
  const saveTag = (value: string | null, refocus: boolean) => {
    stopEditing(refocus);
    const next = value?.trim();
    if (next === undefined || next === label) return;
    board.checkpoint();
    board.updateSection(section.id, { label: next });
  };
  const saveDescription = (value: string | null, refocus: boolean) => {
    stopEditing(refocus);
    const next = value?.trim();
    if (next === undefined || next === description) return;
    board.checkpoint();
    board.updateSection(section.id, { description: next });
  };

  const addKinds: SectionAddKind[] = useMemo(
    () =>
      ADD_KINDS.map((item) => {
        const module = nodeKind(item.kind);
        return {
          kind: item.kind,
          label: module.label,
          icon: module.icon,
          run: () =>
            onAddNote(section, {
              kind: item.kind,
              title: item.title,
              ...(item.color ? { color: item.color } : {}),
              ...(item.language ? { language: item.language } : {}),
            }),
        };
      }),
    [section, onAddNote],
  );

  const currentActions = useMemo(
    () =>
      selected
        ? sectionActions({
            section,
            board,
            env,
            members,
            ordered,
            onAddNote,
            onSelectNotes,
            onSelect,
            onRunSection,
            rename: startRename,
            editTag: startTag,
            editDescription: startDescribe,
          })
        : [],
    [
      selected,
      section,
      board,
      env,
      members,
      ordered,
      onAddNote,
      onSelectNotes,
      onSelect,
      onRunSection,
      startRename,
      startTag,
      startDescribe,
    ],
  );

  const toolbar = selected ? (
    <IdeaSectionTopPanel
      section={section}
      board={board}
      actions={currentActions}
      addKinds={addKinds}
    />
  ) : null;

  const kindWords = kinds.map(({ kind, count }) => `${count} ${nodeKind(kind).label}`).join(', ');

  return (
    <section
      ref={frameRef}
      className="idea-board__section idea-section"
      data-section-id={section.id}
      data-color={section.color}
      data-status={progress.total ? status : undefined}
      data-collapsed={section.collapsed || undefined}
      data-stacked={stacked || undefined}
      data-selected={selected || grouped || undefined}
      data-dragging={dragging || undefined}
      data-size={size}
      data-tagged={tagShown || undefined}
      data-board-layer={section.visibility}
      tabIndex={0}
      style={{ transform: `translate(${x}px, ${y}px)`, width, height }}
      aria-label={`Section: ${section.title || 'Untitled'}`}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest(NO_DRAG)) return;
        onDrag(event, section.id, x, y);
      }}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(section.id);
      }}
      onDoubleClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest(NO_DRAG)) return;
        event.stopPropagation();
        // Description: edit it. Header: rename. Empty frame: drop a card right here.
        if (target.closest('.idea-section__desc')) startDescribe();
        else if (target.closest('.idea-section__head')) startRename();
        else if (board.canEdit && !section.collapsed)
          onAddNote(section, { kind: 'idea', title: 'Note' });
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'F2' && board.canEdit) {
          event.preventDefault();
          startRename();
        }
      }}
      onFocus={(event) => {
        if (event.target === event.currentTarget) onSelect(section.id);
      }}
    >
      {selected && !world ? toolbar : null}
      {selected && world
        ? createPortal(
            // Above every card: the group stays behind its cards when selected,
            // so its toolbar rides a world-level anchor the same size and place.
            <div
              className="idea-section-bar-anchor"
              data-tagged={tagShown || undefined}
              style={{
                transform: `translate(${x}px, ${y}px)`,
                width,
                height,
                ...(accent ? { ['--idea-accent' as string]: accent } : {}),
              }}
            >
              {toolbar}
            </div>,
            world,
          )
        : null}
      {editing === 'tag' ? (
        <SectionTagEditor initial={label} onDone={saveTag} />
      ) : label ? (
        board.canEdit ? (
          <button
            tabIndex={0}
            type="button"
            className="idea-section__tag"
            aria-label={`Edit phase tag ${label}`}
            title="Phase tag — click to edit"
            onClick={startTag}
          >
            {label}
          </button>
        ) : (
          <span className="idea-section__tag" title="Phase">
            {label}
          </span>
        )
      ) : board.canEdit ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-section__tag idea-section__tag--add"
          aria-label="Add phase tag"
          title="Add a phase tag (Input data, Coding, Went well…)"
          onClick={startTag}
        >
          <PlusIcon size={10} aria-hidden />
          tag
        </button>
      ) : null}
      <IdeaLayerBadge layer={section.visibility} className="idea-layer-badge--card" />
      <header className="idea-section__head">
        <div className="idea-section__row">
          <button
            tabIndex={!board.canEdit ? -1 : 0}
            type="button"
            className="idea-section__icon idea-board__section-fold"
            aria-label={`${section.collapsed ? 'Expand' : 'Collapse'} section ${section.title}`}
            aria-expanded={!section.collapsed}
            title={section.collapsed ? 'Expand section' : 'Collapse section'}
            disabled={!board.canEdit}
            onClick={(event) => {
              event.stopPropagation();
              board.checkpoint();
              board.updateSection(section.id, { collapsed: !section.collapsed });
            }}
          >
            {section.collapsed ? <ChevronRightIcon size={14} /> : <ChevronDownIcon size={14} />}
          </button>
          {!section.collapsed && (section.stacked || members.length > 1) ? (
            <button
              tabIndex={!board.canEdit ? -1 : 0}
              type="button"
              className="idea-section__icon idea-section__stack-toggle"
              aria-label={
                section.stacked ? `Spread the cards of ${name}` : `Stack the cards of ${name}`
              }
              aria-pressed={!!section.stacked}
              title={section.stacked ? 'Spread cards' : 'Stack cards — every title stays readable'}
              disabled={!board.canEdit}
              onClick={(event) => {
                event.stopPropagation();
                board.checkpoint();
                board.updateSection(section.id, { stacked: !section.stacked });
              }}
            >
              {section.stacked ? <LayoutGridIcon size={13} /> : <LayersIcon size={13} />}
            </button>
          ) : null}
          {editing === 'title' ? (
            <SectionTitleEditor initial={section.title} onDone={saveTitle} />
          ) : (
            <h3
              className="idea-section__title"
              data-empty={!section.title.trim() || undefined}
              title={board.canEdit ? `${name} — double-click to rename` : name}
            >
              {name}
            </h3>
          )}
          {kinds.length ? (
            <span
              className="idea-section__flow"
              role="img"
              aria-label={`Cards by kind: ${kindWords}`}
              title={kindWords}
            >
              {kinds.slice(0, FLOW_KINDS_SHOWN).map(({ kind, count }) => {
                const Icon = nodeKind(kind).icon;
                return (
                  <span key={kind} className="idea-section__flow-item">
                    <Icon size={11} aria-hidden />
                    {count}
                  </span>
                );
              })}
              {kinds.length > FLOW_KINDS_SHOWN ? (
                <span className="idea-section__flow-item">+{kinds.length - FLOW_KINDS_SHOWN}</span>
              ) : null}
            </span>
          ) : null}
          {progress.total ? (
            <span
              className="idea-section__chip idea-section__time"
              title={`Planned time: ${formatMinutes(planned)} (cards without their own minutes count ${DEFAULT_CARD_MINUTES})`}
            >
              <ClockIcon size={10} aria-hidden />
              {`≈ ${formatMinutes(planned)}`}
            </span>
          ) : null}
          {top ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-section__chip idea-section__top"
              aria-label={`Top voted in ${name}: ${cardLabel(top, summarize)}, ${top.votes.length} ${
                top.votes.length === 1 ? 'vote' : 'votes'
              }`}
              title={`Top voted: ${cardLabel(top, summarize)}`}
              onClick={(event) => {
                event.stopPropagation();
                onSelectNotes([top.id]);
                env.reveal(top.id);
              }}
            >
              <ThumbsUpIcon size={10} aria-hidden />
              <span className="idea-section__top-votes">{top.votes.length}</span>
              <span className="idea-section__top-title">{cardLabel(top, summarize)}</span>
            </button>
          ) : null}
          <span
            className="idea-section__chip idea-section__count"
            title={`${progress.total} ${progress.total === 1 ? 'card' : 'cards'} · ${progress.done} done · ${progress.working} in progress`}
          >
            {progress.done ? `${progress.done}/${progress.total}` : progress.total}
          </span>
          {progress.total ? (
            <span
              className="idea-section__status"
              data-status={status}
              role="img"
              aria-label={`Section status: ${STATUS_WORD[status]}`}
              title={STATUS_WORD[status]}
            />
          ) : null}
          <button
            tabIndex={!board.canEdit ? -1 : 0}
            type="button"
            className="idea-section__icon idea-section__add"
            title="Add a card (or double-click the frame)"
            aria-label={`Add note to ${section.title}`}
            disabled={!board.canEdit}
            onClick={(event) => {
              event.stopPropagation();
              onAddNote(section);
            }}
          >
            <PlusIcon size={14} />
          </button>
        </div>
        {section.collapsed ? null : editing === 'description' ? (
          <SectionDescriptionEditor initial={section.description} onDone={saveDescription} />
        ) : description ? (
          <p
            className="idea-section__desc"
            title={board.canEdit ? 'Double-click to edit the description' : undefined}
          >
            <DescriptionText text={description} />
          </p>
        ) : selected && board.canEdit ? (
          <button
            tabIndex={0}
            type="button"
            className="idea-section__desc-add"
            onClick={(event) => {
              event.stopPropagation();
              startDescribe();
            }}
          >
            Add a description
          </button>
        ) : null}
        {progress.total ? (
          <div
            className="idea-section__progress"
            role="progressbar"
            aria-label={`${name} progress`}
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            aria-valuetext={`${progress.done} of ${progress.total} done`}
          >
            <span
              className="idea-section__progress-done"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
            <span
              className="idea-section__progress-working"
              style={{ width: `${(progress.working / progress.total) * 100}%` }}
            />
          </div>
        ) : null}
      </header>
      {section.collapsed || stacked ? null : (
        <button
          tabIndex={!board.canEdit ? -1 : 0}
          type="button"
          className="idea-board__section-resize nodrag"
          aria-label={`Resize section ${section.title}`}
          disabled={!board.canEdit}
          onPointerDown={(event) => onResize(event, section)}
        />
      )}
    </section>
  );
});
