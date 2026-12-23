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
import { copyTextToClipboard } from '../interviewControls';
import type { IdeaKind, IdeaNote } from './ideaBoardDocument';
import { TEXT_NOTE_KINDS } from './ideaNoteFamily';
import { familyOf, nodeTypeActionId, switchNodeType, type NodeType } from './ideaNodeFamilies';
import { cardSummary, nodeKind, referenceCodeHidden } from './ideaNodeKinds';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import { requestCardComments } from './ideaBoardComments';
import { STUDIO_ACTION_IDS, candidatePolicy } from './ideaBoardViewer';
import { layerActions } from './ideaLayerActions';
import { LOCK_META_KEY, PIN_META_KEY, isLocked, isPinned } from './ideaBoardNavigation';
import { boardCardUrl } from './ideaBoardLinks';
import { arrangeFromNode, resizeNodePreset } from './ideaNodeLayoutActions';

export {
  arrangeFromNode,
  nodeSizeBounds,
  presetNodeSize,
  resizeNodePreset,
  resizeNodeTo,
  type NodeResizePreset,
  type NodeSizePreset,
} from './ideaNodeLayoutActions';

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
  const summary = masked ? '' : cardSummary(note, env.runtime).trim();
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
    referenceCodeHidden(note, env.runtime) ||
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
    ...(nodeKind(props.note.kind, props.env.runtime).actions?.(effectiveProps) ?? []),
    ...commonNodeActions(effectiveProps, handlers),
  ];
  return candidatePolicy(props.env).hideSolutions
    ? actions.filter((action) => !STUDIO_ACTION_IDS.has(action.id))
    : actions;
}
