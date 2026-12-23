import {
  CirclePlayIcon,
  CircleCheckIcon,
  CircleDotIcon,
  FileOutputIcon,
  ClockIcon,
  SkipForwardIcon,
  ClipboardCopyIcon,
  CopyIcon,
  GitBranchPlusIcon,
  LayoutGridIcon,
  LinkIcon,
  LockIcon,
  LockOpenIcon,
  Maximize2Icon,
  MessageSquareIcon,
  Minimize2Icon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  ScalingIcon,
  Settings2Icon,
  StarIcon,
  ThumbsUpIcon,
  UserRoundCheckIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { copyTextToClipboard } from '../interviewControls';
import { IDEA_CARD_MIN_SIZE, type IdeaKind, type IdeaNote } from './ideaBoardDocument';
import { TEXT_NOTE_KINDS } from './ideaNoteFamily';
import { familyOf, nodeTypeActionId, switchNodeType, type NodeType } from './ideaNodeFamilies';
import { resolveCollisions } from './ideaBoardGeometry';
import { cardSummary, nodeKind, referenceCodeHidden, storedNoteSize } from './ideaNodeKinds';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import { requestCardComments } from './ideaBoardComments';
import { STUDIO_ACTION_IDS, candidatePolicy } from './ideaBoardViewer';
import { layerActions } from './ideaLayerActions';
import { LOCK_META_KEY, PIN_META_KEY, isLocked, isPinned } from './ideaBoardNavigation';
import { boardCardUrl } from './ideaBoardLinks';

const NOTE_MIN_WIDTH = 160;
const NOTE_MAX_WIDTH = 1200;
const NOTE_MIN_HEIGHT = 100;
const NOTE_MAX_HEIGHT = 960;

export type NodeResizePreset = 'fit' | 's' | 'm' | 'l' | 'wide' | 'tall' | 'max';
/** The presets that set a fixed size (fit measures, max toggles). */
export type NodeSizePreset = Extract<NodeResizePreset, 's' | 'm' | 'l' | 'wide' | 'tall'>;

/** Width and height factors over the kind's default size. */
const PRESET_SCALE: Readonly<Record<NodeSizePreset, readonly [number, number]>> = {
  s: [0.8, 0.8],
  m: [1, 1],
  l: [1.35, 1.35],
  wide: [1.6, 0.85],
  tall: [0.85, 1.6],
};

/** The smallest and largest size a card of this kind may take. */
export function nodeSizeBounds(note: Pick<IdeaNote, 'kind'>): {
  min: { width: number; height: number };
  max: { width: number; height: number };
} {
  const spec = nodeKind(note.kind);
  // The document never stores less than IDEA_CARD_MIN_SIZE either way.
  return {
    min: {
      width: Math.max(IDEA_CARD_MIN_SIZE, spec.minSize?.width ?? NOTE_MIN_WIDTH),
      height: Math.max(IDEA_CARD_MIN_SIZE, spec.minSize?.height ?? NOTE_MIN_HEIGHT),
    },
    max: { width: NOTE_MAX_WIDTH, height: NOTE_MAX_HEIGHT },
  };
}

const clampTo = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

/** The size a fixed preset gives this card (its kind's default, scaled, within bounds). */
export function presetNodeSize(
  note: Pick<IdeaNote, 'kind'>,
  preset: NodeSizePreset,
): { width: number; height: number } {
  const { size } = nodeKind(note.kind);
  const { min, max } = nodeSizeBounds(note);
  const [sw, sh] = PRESET_SCALE[preset];
  return {
    width: clampTo(size.width * sw, min.width, max.width),
    height: clampTo(size.height * sh, min.height, max.height),
  };
}

/**
 * Set a card's width and/or height exactly (the size fields), within its
 * kind's bounds. Leaves maximize behind: the typed size is the card's size.
 */
export function resizeNodeTo(
  { note, board }: Pick<IdeaNodeBodyProps, 'note' | 'board'>,
  next: { width?: number | undefined; height?: number | undefined },
): void {
  if (!board.canEdit || isLocked(note)) return;
  const { min, max } = nodeSizeBounds(note);
  const current = storedNoteSize(note);
  const width =
    next.width === undefined ? current.width : clampTo(next.width, min.width, max.width);
  const height =
    next.height === undefined ? current.height : clampTo(next.height, min.height, max.height);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return;
  if (width === current.width && height === current.height) return;
  board.checkpoint();
  // A typed size is the size the card shows: no longer maximized or folded up.
  if (note.meta?.maximized === true || note.meta?.collapsed === true)
    board.setNoteMeta(note.id, {
      maximized: null,
      prevWidth: null,
      prevHeight: null,
      collapsed: null,
    });
  board.updateNote(note.id, { width, height });
}

/**
 * After a card changes type, its size follows: one still at its old type's
 * default size takes the new type's (an interview panel, a view the spread
 * laid out at its default); any other keeps its size, grown to the new kind's
 * minimum where it falls short (a 160 × 60 sticky turned into code would clip
 * its editor). Part of the switch's undo step.
 */
function fitToType(
  note: IdeaNote,
  board: IdeaNodeBodyProps['board'],
  from: NodeType,
  to: NodeType,
) {
  const was = from.size ?? nodeKind(from.kind).size;
  const next = to.size ?? nodeKind(to.kind).size;
  const atDefault = note.width === was.width && note.height === was.height;
  if (atDefault && (next.width !== was.width || next.height !== was.height)) {
    board.updateNote(note.id, { width: next.width, height: next.height });
    return;
  }
  const { minSize } = nodeKind(to.kind);
  const width = note.width != null && note.width < minSize.width ? minSize.width : undefined;
  const height = note.height != null && note.height < minSize.height ? minSize.height : undefined;
  if (width !== undefined || height !== undefined)
    board.updateNote(note.id, {
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
    });
}

/**
 * Resize or maximize/restore a card on the board.
 */
export function resizeNodePreset(
  { note, board, env }: Pick<IdeaNodeBodyProps, 'note' | 'board'> & { env?: IdeaNodeEnv },
  preset: NodeResizePreset,
): void {
  if (!board.canEdit || isLocked(note)) return;
  const spec = nodeKind(note.kind);
  const defaultW = spec.size.width;
  const defaultH = spec.size.height;
  const minH = spec.minSize?.height ?? NOTE_MIN_HEIGHT;
  const cardEl =
    typeof document !== 'undefined'
      ? document.querySelector<HTMLElement>(`[data-note-id="${note.id}"]`)
      : null;
  const bodyEl = cardEl?.querySelector<HTMLElement>('.idea-node__body');
  const measuredBodyH = bodyEl && bodyEl.scrollHeight > 40 ? bodyEl.scrollHeight + 48 : 0;

  board.checkpoint?.();

  if (preset === 'max') {
    if (note.meta?.maximized === true) {
      const prevW = typeof note.meta?.prevWidth === 'number' ? note.meta.prevWidth : defaultW;
      const prevH =
        typeof note.meta?.prevHeight === 'number' && note.meta.prevHeight > 0
          ? note.meta.prevHeight
          : undefined;
      board.updateNote?.(note.id, { width: prevW, height: prevH });
      board.setNoteMeta?.(note.id, {
        maximized: null,
        prevWidth: null,
        prevHeight: null,
      });
      env?.notify?.('Restored card size');
      return;
    }
    const prevWidth = note.width ?? defaultW;
    const prevHeight = note.height ?? 0;
    const targetW = Math.min(NOTE_MAX_WIDTH, Math.max(560, Math.round(defaultW * 1.55)));
    const targetH = Math.min(
      NOTE_MAX_HEIGHT,
      Math.max(380, measuredBodyH, Math.round(defaultH * 1.5)),
    );
    board.setNoteMeta?.(note.id, {
      collapsed: null,
      maximized: true,
      prevWidth,
      prevHeight,
    });
    board.updateNote?.(note.id, { width: targetW, height: targetH });
    env?.notify?.('Maximized card');
    return;
  }

  board.setNoteMeta?.(note.id, {
    collapsed: null,
    maximized: null,
    prevWidth: null,
    prevHeight: null,
  });

  if (preset === 'fit') {
    const fittedH =
      measuredBodyH > 0
        ? Math.min(NOTE_MAX_HEIGHT, Math.max(minH, Math.round(measuredBodyH)))
        : defaultH;
    board.updateNote?.(note.id, { width: note.width ?? defaultW, height: fittedH });
    env?.notify?.('Fitted card to content');
    return;
  }

  board.updateNote?.(note.id, presetNodeSize(note, preset));
}

/**
 * Arrange the connected subgraph of a card (or loose cards on the board) into a
 * clean layered flow or collision-free layout.
 */
export function arrangeFromNode(
  { note, board, env }: Pick<IdeaNodeBodyProps, 'note' | 'board'> & { env?: IdeaNodeEnv },
  mode: 'LR' | 'TB' | 'spread' = 'LR',
): number {
  if (!board.canEdit) return 0;
  const allNotes = board.notes ?? [];
  const allLinks = board.links ?? [];
  if (allNotes.length === 0) return 0;

  const byId = new Map(allNotes.map((n) => [n.id, n]));
  const connectedIds = new Set<string>([note.id]);
  const queue: string[] = [note.id];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const link of allLinks) {
      if (link.source === cur && byId.has(link.target) && !connectedIds.has(link.target)) {
        connectedIds.add(link.target);
        queue.push(link.target);
      } else if (link.target === cur && byId.has(link.source) && !connectedIds.has(link.source)) {
        connectedIds.add(link.source);
        queue.push(link.source);
      }
    }
  }

  let targetNotes: IdeaNote[];
  if (connectedIds.size >= 2) {
    targetNotes = allNotes.filter((n) => connectedIds.has(n.id) && !isLocked(n));
  } else if (note.sectionId) {
    targetNotes = allNotes.filter((n) => n.sectionId === note.sectionId && !isLocked(n));
  } else {
    targetNotes = allNotes.filter((n) => !n.sectionId && !isLocked(n));
  }

  if (targetNotes.length < 2) {
    env?.notify?.('Connect or add another card to arrange');
    return 0;
  }

  const sizeOf = (n: IdeaNote) => storedNoteSize(n);

  if (mode === 'spread') {
    const items = targetNotes.map((n) => {
      const s = sizeOf(n);
      return { id: n.id, rect: { x: n.x, y: n.y, width: s.width, height: s.height } };
    });
    const resolved = resolveCollisions(items);
    if (resolved.size === 0) return 0;
    board.checkpoint?.();
    board.moveNotes?.(
      [...resolved.entries()].map(([id, pt]) => ({
        id,
        x: pt.x,
        y: pt.y,
        sectionId: byId.get(id)?.sectionId ?? null,
      })),
    );
    env?.notify?.(`Spread ${resolved.size} cards`);
    return resolved.size;
  }

  const targetSet = new Set(targetNotes.map((n) => n.id));
  const subLinks = allLinks.filter((l) => targetSet.has(l.source) && targetSet.has(l.target));
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  for (const n of targetNotes) {
    inDegree.set(n.id, 0);
    outgoing.set(n.id, []);
  }
  for (const l of subLinks) {
    inDegree.set(l.target, (inDegree.get(l.target) ?? 0) + 1);
    outgoing.get(l.source)?.push(l.target);
  }

  const rank = new Map<string, number>();
  const roots = targetNotes
    .filter((n) => (inDegree.get(n.id) ?? 0) === 0)
    .sort((a, b) => (a.id === note.id ? -1 : b.id === note.id ? 1 : a.x - b.x || a.y - b.y));
  const fallbackRootId = targetSet.has(note.id) ? note.id : targetNotes[0]!.id;
  const bfsQueue = roots.length > 0 ? roots.map((r) => r.id) : [fallbackRootId];
  for (const rId of bfsQueue) rank.set(rId, 0);

  const maxRank = Math.max(0, targetNotes.length - 1);
  while (bfsQueue.length > 0) {
    const cur = bfsQueue.shift()!;
    const curRank = rank.get(cur) ?? 0;
    for (const nextId of outgoing.get(cur) ?? []) {
      const prevRank = rank.get(nextId);
      if ((prevRank === undefined || prevRank < curRank + 1) && curRank + 1 <= maxRank) {
        rank.set(nextId, curRank + 1);
        bfsQueue.push(nextId);
      }
    }
  }

  // Any unranked nodes get appended in grid/flow order
  let fallbackRank = Math.max(0, ...rank.values());
  for (const n of targetNotes) {
    if (!rank.has(n.id)) {
      rank.set(n.id, subLinks.length > 0 ? ++fallbackRank : Math.floor(rank.size / 3));
    }
  }

  const layers = new Map<number, IdeaNote[]>();
  for (const n of targetNotes) {
    const r = rank.get(n.id) ?? 0;
    const list = layers.get(r) ?? [];
    list.push(n);
    layers.set(r, list);
  }
  const sortedRanks = [...layers.keys()].sort((a, b) => a - b);

  const noteIsRoot = targetSet.has(note.id) && (inDegree.get(note.id) ?? 0) === 0;
  const originX = noteIsRoot ? note.x : Math.min(...targetNotes.map((n) => n.x));
  const originY = noteIsRoot ? note.y : Math.min(...targetNotes.map((n) => n.y));

  const moves: { id: string; x: number; y: number; sectionId: string | null }[] = [];
  const gapX = 56;
  const gapY = 36;

  if (mode === 'LR') {
    let curX = originX;
    for (const r of sortedRanks) {
      const layerNotes = (layers.get(r) ?? []).sort((a, b) => a.y - b.y || a.x - b.x);
      let curY = originY;
      let maxW = 0;
      for (const item of layerNotes) {
        const s = sizeOf(item);
        moves.push({
          id: item.id,
          x: Math.round(curX),
          y: Math.round(curY),
          sectionId: item.sectionId,
        });
        curY += s.height + gapY;
        if (s.width > maxW) maxW = s.width;
      }
      curX += maxW + gapX;
    }
  } else {
    let curY = originY;
    for (const r of sortedRanks) {
      const layerNotes = (layers.get(r) ?? []).sort((a, b) => a.x - b.x || a.y - b.y);
      let curX = originX;
      let maxH = 0;
      for (const item of layerNotes) {
        const s = sizeOf(item);
        moves.push({
          id: item.id,
          x: Math.round(curX),
          y: Math.round(curY),
          sectionId: item.sectionId,
        });
        curX += s.width + gapX;
        if (s.height > maxH) maxH = s.height;
      }
      curY += maxH + gapY;
    }
  }

  board.checkpoint?.();
  board.moveNotes?.(moves);
  env?.notify?.(`Arranged ${countLabel(moves.length, 'card')}`);
  return moves.length;
}

/**
 * "Turn into" for every other type of the card's family (ideaNodeFamilies):
 * locked like any edit, and per type when the family says it cannot be had.
 */
function turnIntoActions(
  { note, board, env }: Pick<IdeaNodeBodyProps, 'note' | 'board' | 'env'>,
  locked: boolean,
): IdeaNodeAction[] {
  const family = familyOf(note);
  const current = family?.typeOf(note);
  if (!family || !current) return [];
  return family.types
    .filter((type) => type.id !== current.id)
    .map((type) => ({
      id: nodeTypeActionId(type),
      label: type.label,
      icon: type.icon,
      group: 'convert' as const,
      disabled: locked || family.blocked?.(note, env, type) != null,
      run: () => {
        if (switchNodeType({ note, board, env }, type)) fitToType(note, board, current, type);
      },
    }));
}

/** Plain-text/Markdown rendering of one card, for the clipboard and Session Notes. */
function nodeMarkdown(note: IdeaNote, env: IdeaNodeEnv): string {
  const module = nodeKind(note.kind);
  // A memory room under hidden hints: its name and cue give the pattern away.
  const masked = note.kind === 'room' && candidatePolicy(env).hideHints;
  const title = masked ? 'Memory room' : note.title || 'Untitled';
  const lines = [`**${title}** (${module.label.toLowerCase()})`];
  const summary = masked ? '' : cardSummary(note).trim();
  if (summary) lines.push('', summary);
  const facts = [
    note.status !== 'open' ? `status: ${note.status}` : '',
    note.assignee ? `owner: @${note.assignee}` : '',
    note.tags.length ? `tags: ${note.tags.map((tag) => `#${tag}`).join(' ')}` : '',
    note.votes.length ? `votes: ${note.votes.length}` : '',
  ].filter(Boolean);
  if (facts.length) lines.push('', facts.join(' · '));
  return lines.join('\n');
}

/** Open the card's comment thread (card toolbar overflow and right-click menu). */
function commentNodeAction(noteId: string): IdeaNodeAction {
  return {
    id: 'comment',
    label: 'Comment',
    icon: MessageSquareIcon,
    group: 'team',
    run: () => requestCardComments(noteId),
  };
}

function canEditCard(
  note: IdeaNote,
  board: IdeaNodeBodyProps['board'],
  env?: IdeaNodeEnv,
): boolean {
  const isMaskedRoom = note.kind === 'room' && Boolean(env && candidatePolicy(env).hideHints);
  return board.canEdit && (board.mayEditNote?.(note.id) ?? true) && !isMaskedRoom;
}

/** Done / reopen (D) and pin / unpin (X): in the toolbar overflow and the right-click menu. */
function progressNodeActions({
  note,
  board,
  env,
}: Pick<IdeaNodeBodyProps, 'note' | 'board'> & { env?: IdeaNodeEnv }): IdeaNodeAction[] {
  const canEdit = canEditCard(note, board, env);
  const pinned = isPinned(note);
  return [
    {
      id: 'status',
      label: note.status === 'done' ? 'Reopen' : 'Mark done',
      icon: note.status === 'done' ? CircleDotIcon : CircleCheckIcon,
      group: 'edit',
      shortcut: 'D',
      active: note.status === 'done',
      disabled: !canEdit,
      run: () => {
        board.checkpoint();
        board.updateNote(note.id, { status: note.status === 'done' ? 'open' : 'done' });
      },
    },
    {
      id: 'pin',
      label: pinned ? 'Unpin' : 'Pin',
      icon: pinned ? PinOffIcon : PinIcon,
      group: 'edit',
      shortcut: 'X',
      active: pinned,
      disabled: !canEdit,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { [PIN_META_KEY]: pinned ? null : Date.now() });
      },
    },
  ];
}

/**
 * Features every card shares, whatever its kind. The card's own module adds
 * the kind-specific ones; both land in the toolbar overflow and the
 * right-click menu.
 */
function commonNodeActions(
  { note, board, env }: IdeaNodeBodyProps,
  handlers: { rename: () => void; duplicate: (id: string) => void },
): IdeaNodeAction[] {
  const canEdit = canEditCard(note, board, env);
  const self = env.selfName();
  const mine = !!self && note.assignee === self;
  const voted = !!board.voterId && note.votes.includes(board.voterId);
  const linkedKind: IdeaKind = TEXT_NOTE_KINDS.includes(note.kind) ? note.kind : 'idea';
  // Turning a reference solution this viewer may not read into a text card
  // would show its code as text: it stays a gated code card.
  const conversionLocked =
    !canEdit ||
    board.mayEditNote?.(note.id) === false ||
    referenceCodeHidden(note) ||
    (note.kind === 'code' &&
      env.role?.() === 'guest' &&
      (note.meta.locked === true || !candidatePolicy(env).codeEditable));
  const actions: IdeaNodeAction[] = [
    {
      id: 'rename',
      label: 'Rename',
      icon: PencilIcon,
      group: 'edit',
      shortcut: 'F2',
      disabled: !canEdit,
      run: handlers.rename,
    },
    ...progressNodeActions({ note, board, env }),
    {
      id: 'lock',
      label: isLocked(note) ? 'Unlock' : 'Lock position',
      icon: isLocked(note) ? LockOpenIcon : LockIcon,
      group: 'edit',
      shortcut: '⇧L',
      active: isLocked(note),
      disabled: !canEdit,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { [LOCK_META_KEY]: isLocked(note) ? null : true });
      },
    },
    {
      id: 'maximize',
      label: note.meta?.maximized === true ? 'Restore card size' : 'Maximize card',
      icon: note.meta?.maximized === true ? Minimize2Icon : Maximize2Icon,
      group: 'edit',
      active: note.meta?.maximized === true,
      disabled: !canEdit || isLocked(note),
      run: () => resizeNodePreset({ note, board, env }, 'max'),
    },
    {
      id: 'resize-fit',
      label: 'Fit to content',
      icon: ScalingIcon,
      group: 'edit',
      disabled: !canEdit || isLocked(note),
      run: () => resizeNodePreset({ note, board, env }, 'fit'),
    },
    {
      id: 'arrange-connected',
      label: 'Arrange connected cards',
      icon: LayoutGridIcon,
      group: 'edit',
      disabled: !canEdit,
      run: () => {
        arrangeFromNode({ note, board, env }, 'LR');
      },
    },
    {
      id: 'settings',
      label: 'Card settings',
      icon: Settings2Icon,
      group: 'edit',
      shortcut: '⌘,',
      disabled: !env.openSettings,
      run: () => env.openSettings?.(note.id),
    },
    {
      id: 'focus',
      label: note.priority ? 'Remove focus' : 'Mark as focus',
      icon: StarIcon,
      group: 'team',
      active: note.priority,
      disabled: !canEdit,
      run: () => {
        board.checkpoint();
        board.updateNote(note.id, { priority: !note.priority });
      },
    },
    {
      id: 'vote',
      label: voted ? 'Remove my vote' : 'Vote',
      icon: ThumbsUpIcon,
      group: 'team',
      active: voted,
      disabled: !canEdit || !board.voterId,
      run: () => board.toggleVote(note.id),
    },
    {
      id: 'assign-me',
      label: mine ? 'Unassign me' : 'Assign to me',
      icon: UserRoundCheckIcon,
      group: 'team',
      active: mine,
      disabled: !canEdit || !self,
      run: () => {
        board.checkpoint();
        board.updateNote(note.id, { assignee: mine ? '' : self });
      },
    },
    ...turnIntoActions({ note, board, env }, conversionLocked),
    ...(env.run
      ? [
          {
            id: 'run-from-here',
            label: 'Run from here',
            icon: CirclePlayIcon,
            group: 'session' as const,
            disabled: !canEdit,
            run: () => env.run?.start(note.id),
          },
          {
            id: 'run-skip',
            label: env.run.isMuted(note.id) ? 'Include in run' : 'Skip in run',
            icon: SkipForwardIcon,
            group: 'session' as const,
            active: env.run.isMuted(note.id),
            disabled: !canEdit,
            run: () => env.run?.toggleMute(note.id),
          },
          {
            id: 'run-minutes',
            label: `Planned time: ${env.run.minutesFor(note.id)} min`,
            icon: ClockIcon,
            group: 'session' as const,
            disabled: !canEdit,
            run: () => {
              const steps = [2, 3, 5, 10, 15, 20, 30, 45];
              const current = env.run?.minutesFor(note.id) ?? 5;
              const next = steps.find((value) => value > current) ?? steps[0]!;
              env.run?.setMinutes(note.id, next);
            },
          },
        ]
      : []),
    {
      id: 'add-linked',
      label: 'Add linked card',
      icon: GitBranchPlusIcon,
      group: 'create',
      shortcut: '⌥→',
      disabled: !canEdit,
      run: () => env.addLinked(note.id, { kind: linkedKind, color: note.color, title: 'Note' }),
    },
    {
      id: 'duplicate',
      label: 'Duplicate',
      icon: CopyIcon,
      group: 'create',
      shortcut: '⌘D',
      disabled: !canEdit,
      run: () => handlers.duplicate(note.id),
    },
    commentNodeAction(note.id),
    {
      id: 'copy-markdown',
      label: 'Copy as Markdown',
      icon: ClipboardCopyIcon,
      group: 'share',
      run: () => {
        void copyTextToClipboard(nodeMarkdown(note, env)).then((ok) =>
          env.notify(ok ? 'Card copied as Markdown' : 'Could not reach the clipboard'),
        );
      },
    },
    {
      id: 'copy-card-link',
      label: 'Copy link to card',
      icon: LinkIcon,
      group: 'share',
      run: () => {
        void copyTextToClipboard(boardCardUrl(note.id)).then((ok) =>
          env.notify(ok ? 'Link to this card copied' : 'Could not reach the clipboard'),
        );
      },
    },
    ...layerActions(board, { notes: [note.id] }, note.id, env.notify),
    ...(env.pages && env.moveToPage
      ? env
          .pages()
          .filter((page) => page.id !== env.activePage?.())
          .slice(0, 8)
          .map((page): IdeaNodeAction => ({
            id: `move-to-page-${page.id}`,
            label: page.title,
            icon: FileOutputIcon,
            group: 'page',
            disabled: !canEdit || isLocked(note),
            run: () => env.moveToPage?.(note.id, page.id),
          }))
      : []),
  ];
  return actions;
}

/** A card's full action list: its kind's features, then the shared ones. */
export function allNodeActions(
  props: IdeaNodeBodyProps,
  handlers: { rename: () => void; duplicate: (id: string) => void },
): IdeaNodeAction[] {
  const canEdit = canEditCard(props.note, props.board, props.env);
  const effectiveProps: IdeaNodeBodyProps =
    canEdit === props.board.canEdit ? props : { ...props, board: { ...props.board, canEdit } };
  const actions = [
    ...(nodeKind(props.note.kind).actions?.(effectiveProps) ?? []),
    ...commonNodeActions(effectiveProps, handlers),
  ];
  return candidatePolicy(props.env).hideSolutions
    ? actions.filter((action) => !STUDIO_ACTION_IDS.has(action.id))
    : actions;
}
