import {
  CheckCheckIcon,
  ClipboardListIcon,
  DicesIcon,
  FileTextIcon,
  GaugeIcon,
  GitForkIcon,
  HelpCircleIcon,
  LightbulbIcon,
  ListChecksIcon,
  ListPlusIcon,
  ListTreeIcon,
  MessageSquareReplyIcon,
  MicIcon,
  NotebookPenIcon,
  ParkingSquareIcon,
  PlusIcon,
  ScaleIcon,
  StickyNoteIcon,
  TimerIcon,
  VoteIcon,
  XIcon,
} from 'lucide-react';
import { copyTextToClipboard } from '../interviewControls';
import {
  checklistBlocksFromNote,
  checklistOf,
  checklistProgress,
  checklistRichFromNote,
} from './ideaChecklist';
import type { IdeaNodeAction, IdeaNodeBodyProps } from './ideaNodeTypes';
import {
  bodyLines,
  decisionChoice,
  decisionOptions,
  hasBlockContent,
  setChecklist,
} from './ideaTextHelpers';

/** Toolkit actions every text card offers, worded per kind. */
function sessionActions(
  { note, env, board }: IdeaNodeBodyProps,
  options: { discuss: string; minutes: number },
): IdeaNodeAction[] {
  const title = note.title || 'Untitled';
  return [
    {
      id: 'timebox',
      label: `Timebox ${options.minutes} min`,
      icon: TimerIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              {
                type: 'timebox',
                name: `${options.discuss}: ${title}`,
                minutes: options.minutes,
                start: true,
              },
            ],
          },
          `Timer running: ${options.minutes} min on “${title}”`,
        ),
    },
    {
      id: 'agenda',
      label: 'Add to agenda',
      icon: ClipboardListIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'note', list: 'agenda', text: title }] },
          'Added to the session agenda',
        ),
    },
    {
      id: 'park',
      label: 'Park for later',
      icon: ParkingSquareIcon,
      group: 'session',
      disabled: !board.canEdit,
      run: () => {
        env.sendToToolkit(
          { intents: [{ type: 'note', list: 'parking', text: title }] },
          'Parked in Session Notes',
        );
        board.checkpoint();
        board.updateNote(note.id, { status: 'open', priority: false });
      },
    },
  ];
}

export function ideaActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const title = note.title || 'Untitled';
  const lines = bodyLines(note);
  return [
    {
      id: 'edit',
      label: board.canEdit ? 'Edit text' : 'Read text',
      icon: NotebookPenIcon,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      run: () => (board.canEdit ? setEditing(true) : env.openEditor(note.id)),
    },
    {
      id: 'open-editor',
      label: 'Open in editor',
      icon: FileTextIcon,
      group: 'edit',
      run: () => env.openEditor(note.id),
    },
    {
      id: 'break-down',
      label:
        lines.length > 1
          ? `Split ${Math.min(lines.length, 8)} lines into cards`
          : 'Break down into 3 steps',
      icon: ListTreeIcon,
      group: 'create',
      primary: true,
      disabled: !board.canEdit,
      run: () => {
        const parts = lines.length > 1 ? lines.slice(0, 8) : ['Step 1', 'Step 2', 'Step 3'];
        env.addLinkedMany(
          note.id,
          parts.map((part) => ({
            preset: { kind: 'idea', title: part.slice(0, 100), color: note.color },
          })),
          'right',
        );
      },
    },
    ...(checklistOf(note).items.length
      ? [
          {
            id: 'check-all',
            label:
              checklistProgress(checklistOf(note).items).ratio === 1 ? 'Uncheck all' : 'Check all',
            icon: ListChecksIcon,
            group: 'edit' as const,
            disabled: !board.canEdit,
            run: () =>
              setChecklist(props, null, checklistProgress(checklistOf(note).items).ratio !== 1),
          },
        ]
      : [
          {
            id: 'make-checklist',
            label: 'Make a checklist',
            icon: ListChecksIcon,
            group: 'edit' as const,
            disabled: !board.canEdit,
            run: () => {
              board.checkpoint();
              // Cards edited in the block editor keep their blocks; everything
              // else becomes a Draft document of `- [ ]` lines.
              if (checklistOf(note).source === 'blocks' || hasBlockContent(note))
                board.updateNoteBlocks(note.id, checklistBlocksFromNote(note), note.blocksJson);
              else board.updateNoteRich(note.id, checklistRichFromNote(note));
            },
          },
        ]),
    {
      id: 'ask-about',
      label: 'Ask a question about it',
      icon: HelpCircleIcon,
      group: 'create',
      disabled: !board.canEdit,
      run: () =>
        env.addLinked(
          note.id,
          { kind: 'question', title: `What about ${title}?`.slice(0, 100), color: 'sky' },
          { side: 'bottom', label: 'asks' },
        ),
    },
    ...sessionActions(props, { discuss: 'Discuss', minutes: 5 }),
    {
      id: 'thumbs',
      label: 'Thumbs poll',
      icon: VoteIcon,
      group: 'session',
      primary: true,
      run: () =>
        env.sendToToolkit(
          {
            intents: [{ type: 'poll', kind: 'thumbs', question: `Thumbs on: ${title}?` }],
            open: 'polls',
          },
          'Poll started',
        ),
    },
    {
      id: 'retro',
      label: 'Send to retro',
      icon: StickyNoteIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              {
                type: 'retro-card',
                text: note.body.trim() ? `${title} — ${note.body.trim()}` : title,
              },
            ],
          },
          'Added to the retro board',
        ),
    },
  ];
}

export function questionActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const title = note.title || 'Untitled question';
  const answered = note.status === 'done';
  return [
    {
      id: 'ask-now',
      label: 'Ask now',
      icon: MicIcon,
      group: 'session',
      primary: true,
      disabled: !board.canEdit,
      run: () => {
        env.sendToToolkit(
          { intents: [{ type: 'ask', text: title }] },
          'Logged as asked in Session Notes',
        );
        board.checkpoint();
        board.setNoteMeta(note.id, { askedAt: Date.now() });
        if (note.status === 'open') board.updateNote(note.id, { status: 'working' });
      },
    },
    {
      id: 'answered',
      label: answered ? 'Mark unanswered' : 'Mark answered',
      icon: CheckCheckIcon,
      group: 'edit',
      primary: true,
      active: answered,
      disabled: !board.canEdit,
      run: () => {
        board.checkpoint();
        board.updateNote(note.id, { status: answered ? 'working' : 'done' });
      },
    },
    {
      id: 'edit',
      label: board.canEdit ? 'Write answer' : 'Read answer',
      icon: NotebookPenIcon,
      group: 'edit',
      shortcut: 'Enter',
      run: () => (board.canEdit ? setEditing(true) : env.openEditor(note.id)),
    },
    {
      id: 'open-editor',
      label: 'Open in editor',
      icon: FileTextIcon,
      group: 'edit',
      run: () => env.openEditor(note.id),
    },
    {
      id: 'answer-card',
      label: 'Add answer card',
      icon: MessageSquareReplyIcon,
      group: 'create',
      primary: true,
      disabled: !board.canEdit,
      run: () =>
        env.addLinked(
          note.id,
          { kind: 'idea', title: 'Answer', color: 'mint' },
          { side: 'right', label: 'answer' },
        ),
    },
    {
      id: 'follow-up',
      label: 'Follow-up question',
      icon: GitForkIcon,
      group: 'create',
      disabled: !board.canEdit,
      run: () =>
        env.addLinked(
          note.id,
          { kind: 'question', title: 'Follow-up', color: note.color },
          { side: 'bottom', label: 'follow-up' },
        ),
    },
    {
      id: 'poll-yesno',
      label: 'Poll the room',
      icon: VoteIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'poll', kind: 'yesno', question: title }], open: 'polls' },
          'Poll started',
        ),
    },
    {
      id: 'confidence',
      label: 'Confidence check',
      icon: GaugeIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              { type: 'poll', kind: 'confidence', question: `How confident are we: ${title}` },
            ],
            open: 'polls',
          },
          'Confidence poll started',
        ),
    },
    {
      id: 'picker',
      label: 'Pick who answers',
      icon: DicesIcon,
      group: 'session',
      run: () => env.openTool('picker'),
    },
    ...sessionActions(props, { discuss: 'Answer', minutes: 3 }),
    {
      id: 'bank',
      label: 'Open Question Bank',
      icon: ListChecksIcon,
      group: 'app',
      run: () => env.openTool('questions'),
    },
  ];
}

export function decisionActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const title = note.title || 'Untitled decision';
  const options = decisionOptions(note);
  const choice = decisionChoice(note);
  return [
    {
      id: 'edit-options',
      label: options.length ? 'Edit options' : 'Add options',
      icon: ListPlusIcon,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      disabled: !board.canEdit,
      run: () => setEditing(true),
    },
    {
      id: 'vote-options',
      label: options.length >= 2 ? 'Vote on the options' : 'Yes / no poll',
      icon: VoteIcon,
      group: 'session',
      primary: true,
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              options.length >= 2
                ? { type: 'poll', kind: 'custom', question: title, options }
                : { type: 'poll', kind: 'yesno', question: title },
            ],
            open: 'polls',
          },
          'Poll started',
        ),
    },
    {
      id: 'log',
      label: 'Log the decision',
      icon: ScaleIcon,
      group: 'session',
      primary: true,
      disabled: !choice,
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'note', list: 'decisions', text: `${title}: ${choice}` }] },
          'Logged in Session Notes → Decisions',
        ),
    },
    {
      id: 'rationale',
      label: board.canEdit ? 'Write rationale' : 'Read rationale',
      icon: NotebookPenIcon,
      group: 'edit',
      run: () => (board.canEdit ? setEditing(true) : env.openEditor(note.id)),
    },
    {
      id: 'open-editor',
      label: 'Open in editor',
      icon: FileTextIcon,
      group: 'edit',
      run: () => env.openEditor(note.id),
    },
    {
      id: 'clear-choice',
      label: 'Reopen decision',
      icon: XIcon,
      group: 'edit',
      disabled: !board.canEdit || !choice,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { choice: null, decidedAt: null });
        board.updateNote(note.id, { status: 'open' });
      },
    },
    {
      id: 'pros-cons',
      label: 'Pros and cons',
      icon: LightbulbIcon,
      group: 'create',
      disabled: !board.canEdit,
      run: () =>
        env.addLinkedMany(
          note.id,
          [
            { preset: { kind: 'idea', title: 'Pros', color: 'mint' }, label: 'pro' },
            { preset: { kind: 'idea', title: 'Cons', color: 'rose' }, label: 'con' },
          ],
          'bottom',
        ),
    },
    {
      id: 'action-item',
      label: 'Create action item',
      icon: PlusIcon,
      group: 'session',
      disabled: !choice,
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              {
                type: 'note',
                list: 'actions',
                text: `Follow through: ${title} → ${choice}`,
                ownerName: note.assignee || undefined,
              },
            ],
          },
          'Action item added',
        ),
    },
    {
      id: 'fist',
      label: 'Fist of five',
      icon: GaugeIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              { type: 'poll', kind: 'fist', question: `How confident are you in: ${title}?` },
            ],
            open: 'polls',
          },
          'Fist-of-five poll started',
        ),
    },
    ...sessionActions(props, { discuss: 'Decide', minutes: 5 }).filter(
      (action) => action.id === 'timebox',
    ),
    {
      id: 'adr',
      label: 'Copy as decision record',
      icon: FileTextIcon,
      group: 'share',
      run: () => {
        const record = [
          `# ${title}`,
          '',
          '## Context',
          note.body.trim() || '_Not written yet._',
          '',
          '## Options',
          ...(options.length
            ? options.map((option) => `- ${option}${option === choice ? ' ✅' : ''}`)
            : ['- _None listed_']),
          '',
          '## Decision',
          choice || '_Undecided_',
        ].join('\n');
        void copyTextToClipboard(record).then((ok) =>
          env.notify(ok ? 'Decision record copied' : 'Could not reach the clipboard'),
        );
      },
    },
  ];
}
