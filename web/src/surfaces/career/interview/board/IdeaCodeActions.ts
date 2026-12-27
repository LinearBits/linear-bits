import { countLabel } from '@/lib/utils/plural';
import {
  ALargeSmallIcon,
  ClipboardListIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FlaskConicalIcon,
  GaugeIcon,
  HelpCircleIcon,
  LanguagesIcon,
  NotebookPenIcon,
  PencilIcon,
  PencilOffIcon,
  PlayIcon,
  ScanSearchIcon,
  SquarePenIcon,
  TimerIcon,
  VoteIcon,
  WandSparklesIcon,
  WrapTextIcon,
} from 'lucide-react';
import { openQuickScratch } from '@/store/learn/quickScratchStore';
import { isScratchLang } from '@/store/persistence/scratchTemplates';
import { copyTextToClipboard } from '../interviewControls';
import { downloadText } from '../toolkit/shared';
import { ideaBodyLimit } from './ideaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';
import { problemStudioUrl } from './ideaBoardLinks';
import { problemScratchCode } from './problemScratchCode';
import type { IdeaNodeAction, IdeaNodeBodyProps } from './ideaNodeTypes';
import {
  TEXT_SIZES,
  codeFileName,
  codeLanguageOf,
  codeSignature,
  complexityLine,
  countLines,
  detectCodeLanguage,
  languageInfo,
  linkedProblemId,
  runCodeCard,
  syncProblemMeta,
  tabSizeOf,
  textSizeOf,
  tidyCode,
} from './ideaCodeCardHelpers';
import {
  REFERENCE_CODE_WRITES,
  lockedFor,
  pendingFocusOf,
  referenceHidden,
  referenceView,
  runRequestsOf,
  type FocusTarget,
} from './ideaCodeShared';

export function codeActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, env } = props;
  if (note.meta.reference !== true) return snippetActions(props);
  if (referenceHidden(note, env.runtime) || candidatePolicy(env).hideSolutions) return [];
  return snippetActions({ ...props, note: referenceView(note, props.env.runtime) }).filter(
    (action) => !REFERENCE_CODE_WRITES.has(action.id),
  );
}

function snippetActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const canEdit = board.canEdit;
  const title = note.title || 'Untitled snippet';
  const code = note.body;
  const hasCode = code.trim().length > 0;
  const language = codeLanguageOf(note);
  const lang = languageInfo(language);
  const wrap = note.meta.wrap === true;
  const problemId = linkedProblemId(note, board);
  const editAt = (target: FocusTarget) => {
    pendingFocusOf(env.runtime)?.set(note.id, target);
    setEditing(true);
  };

  const locked = note.meta.locked === true;
  const lockedForMe = lockedFor(note, env);
  const text = textSizeOf(note);
  const actions: IdeaNodeAction[] = [
    {
      id: 'edit-code',
      label: lockedForMe ? 'Read-only for guests' : 'Edit code',
      icon: lockedForMe ? PencilOffIcon : SquarePenIcon,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      disabled: !canEdit || lockedForMe,
      run: () => editAt('code'),
    },
    {
      id: 'copy-code',
      label: 'Copy code',
      icon: CopyIcon,
      group: 'share',
      primary: true,
      disabled: !hasCode,
      run: () =>
        void copyTextToClipboard(code).then((ok) =>
          env.notify(ok ? 'Code copied' : 'Could not reach the clipboard'),
        ),
    },
    {
      id: 'add-test',
      label: 'Add test case',
      icon: FlaskConicalIcon,
      group: 'create',
      primary: true,
      disabled: !canEdit,
      run: () =>
        env.addLinked(
          note.id,
          {
            kind: 'idea',
            title: `Test: ${title}`.slice(0, 100),
            body: 'Input: \nExpected: \nWhy it matters: ',
            color: 'mint',
            tags: ['test'],
          },
          { side: 'bottom', label: 'tests' },
        ),
    },
    {
      id: 'run-code',
      label: 'Run code (Piston)',
      icon: PlayIcon,
      group: 'edit',
      shortcut: '⌘⏎',
      disabled: !hasCode || !canEdit,
      run: () => {
        // The mounted card runs it (spinner, console); a card off screen runs headless.
        const fire = runRequestsOf(env.runtime)?.get(note.id);
        if (fire) fire();
        else void runCodeCard(note, board, env);
      },
    },
    {
      id: 'language',
      label: `Language: ${lang.label}`,
      icon: LanguagesIcon,
      group: 'edit',
      disabled: !canEdit || lockedForMe,
      run: () => editAt('lang'),
    },
    {
      id: 'detect-language',
      label: 'Detect language',
      icon: ScanSearchIcon,
      group: 'edit',
      disabled: !canEdit || !hasCode || lockedForMe,
      run: () => {
        const guess = detectCodeLanguage(code);
        if (!guess) env.notify('Could not tell the language');
        else if (guess === language) env.notify(`Looks like ${lang.label} already`);
        else {
          board.checkpoint();
          board.updateNote(note.id, { language: guess });
          env.notify(`Switched to ${languageInfo(guess).label}`);
        }
      },
    },
    {
      id: 'complexity',
      label: complexityLine(note) ? 'Edit time & space complexity' : 'Add time & space complexity',
      icon: GaugeIcon,
      group: 'edit',
      disabled: !canEdit || lockedForMe,
      run: () => editAt('time'),
    },
    {
      id: 'text-size',
      label: `Text size: ${text.label}`,
      icon: ALargeSmallIcon,
      group: 'edit',
      disabled: !canEdit || lockedForMe,
      run: () => {
        const next = TEXT_SIZES[(TEXT_SIZES.indexOf(text) + 1) % TEXT_SIZES.length]!;
        board.checkpoint();
        board.setNoteMeta(note.id, { font: next.id === 'sm' ? null : next.id });
      },
    },
    {
      id: 'wrap',
      label: 'Word wrap',
      icon: WrapTextIcon,
      group: 'edit',
      active: wrap,
      disabled: !canEdit || lockedForMe,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { wrap: wrap ? null : true });
      },
    },
    {
      id: 'tidy',
      label: 'Tidy whitespace',
      icon: WandSparklesIcon,
      group: 'edit',
      disabled: !canEdit || !hasCode || lockedForMe,
      run: () => {
        const next = tidyCode(code, language, tabSizeOf(note));
        if (next === code) {
          env.notify('Already tidy');
          return;
        }
        board.checkpoint();
        board.updateNote(note.id, { body: next });
        board.checkpoint();
        env.notify('Tidied whitespace');
      },
    },
    {
      id: 'ask-code',
      label: 'Ask about this code',
      icon: HelpCircleIcon,
      group: 'create',
      disabled: !canEdit,
      run: () => {
        const signature = codeSignature(code, language);
        env.addLinked(
          note.id,
          {
            kind: 'question',
            title: `Question about ${title}`.slice(0, 100),
            body: signature ? `Re: ${signature}` : '',
            color: 'sky',
          },
          { side: 'right', label: 'asks' },
        );
      },
    },
    {
      id: 'lock-code',
      label: locked ? 'Let guests edit' : 'Make read-only for guests',
      icon: locked ? PencilIcon : PencilOffIcon,
      group: 'session',
      active: locked,
      disabled: !canEdit || env.role?.() === 'guest',
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { locked: locked ? null : true });
        env.notify(locked ? 'Guests can edit the code again' : 'Code is read-only for guests');
      },
    },
    {
      id: 'timebox',
      label: 'Timebox implementation · 15 min',
      icon: TimerIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'timebox', name: `Implement: ${title}`, minutes: 15, start: true }] },
          `Timer running: 15 min on “${title}”`,
        ),
    },
    {
      id: 'share-notes',
      label: 'Share in Session Notes',
      icon: ClipboardListIcon,
      group: 'session',
      run: () => {
        const facts = [lang.label, countLabel(countLines(code), 'line'), complexityLine(note)]
          .filter(Boolean)
          .join(' · ');
        const signature = codeSignature(code, language);
        env.sendToToolkit(
          {
            intents: [
              {
                type: 'note',
                list: 'decisions',
                text: `Code “${title}” (${facts})${signature ? ` — ${signature}` : ''}`.slice(
                  0,
                  280,
                ),
              },
            ],
          },
          'Shared in Session Notes → Decisions',
        );
      },
    },
    {
      id: 'review-poll',
      label: 'Review poll',
      icon: VoteIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              { type: 'poll', kind: 'thumbs', question: `Code review: is “${title}” ready?` },
            ],
            open: 'polls',
          },
          'Review poll started',
        ),
    },
  ];

  if (problemId) {
    actions.push({
      id: 'open-problem',
      label: 'Open problem in Studio',
      icon: ExternalLinkIcon,
      group: 'app',
      run: () => {
        syncProblemMeta(note, board);
        window.open(problemStudioUrl(problemId), '_blank', 'noopener,noreferrer');
      },
    });
  }

  // A study canvas's scratch card trades code with the learner's own Scratch pad.
  if (note.meta.scratch === true && problemId) {
    if (env.scratchEnabled?.() !== false) {
      actions.push({
        id: 'open-scratch',
        label: 'Open my Scratch for this problem',
        icon: NotebookPenIcon,
        group: 'app',
        run: () =>
          openQuickScratch(
            {
              problemId,
              problemTitle: title,
              initialType: 'code',
              // The card's own language; a legacy card without one takes the app default.
              ...(note.language && isScratchLang(language) ? { codeLang: language } : {}),
            },
            env.runtime,
          ),
      });
    }
    actions.push({
      id: 'pull-scratch',
      label: 'Bring in my Scratch code',
      icon: DownloadIcon,
      group: 'edit',
      disabled: !canEdit,
      run: () => {
        const scratch = problemScratchCode(problemId);
        if (!scratch) {
          env.notify('Your Scratch has no code for this problem yet');
          return;
        }
        board.checkpoint();
        board.updateNote(note.id, {
          body: scratch.code.slice(0, ideaBodyLimit('code')),
          language: scratch.language,
        });
        env.notify('Brought in your Scratch code');
      },
    });
  }

  actions.push({
    id: 'download',
    label: `Download .${lang.ext} file`,
    icon: DownloadIcon,
    group: 'share',
    disabled: !hasCode,
    run: () => {
      const name = codeFileName(note);
      downloadText(name, code.endsWith('\n') ? code : `${code}\n`, 'text/plain;charset=utf-8');
      env.notify(`Downloaded ${name}`);
    },
  });

  return actions;
}
