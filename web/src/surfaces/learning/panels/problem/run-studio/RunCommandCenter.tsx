import {
  AArrowDownIcon,
  AArrowUpIcon,
  BookOpenIcon,
  BracesIcon,
  BugIcon,
  ChevronsDownUpIcon,
  Columns2Icon,
  CopyIcon,
  EraserIcon,
  EyeIcon,
  FileDownIcon,
  FlaskConicalIcon,
  GhostIcon,
  KeyboardIcon,
  LayoutPanelLeftIcon,
  ListChecksIcon,
  Maximize2Icon,
  PanelBottomIcon,
  PanelLeftIcon,
  PlayIcon,
  PlusIcon,
  PuzzleIcon,
  RotateCcwIcon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SquareIcon,
  SquareTerminalIcon,
  TerminalSquareIcon,
  TimerIcon,
  WandSparklesIcon,
  WrapTextIcon,
} from 'lucide-react';
import { openSearchPanel } from '@codemirror/search';
import type { EditorPrefs } from '@/store/user-prefs';
import { clampRecallFontSize } from '@/lib/editor/recallEditorTheme';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import {
  codeVariantDisplayLabel,
  type CodeVariant,
} from '@/surfaces/learning/learn/problems/codeVariants';
import { RunCommandPalette } from './RunCommandPalette';
import type { RunCommand } from './runCommands';
import type { RunTestCase } from './runStudioShared';
import type { useRunStudioActions } from './useRunStudioActions';
import type { useRunStudioDerivedState } from './useRunStudioDerivedState';
import { savedCaseRowId } from './useRunSavedCases';
import type { RunWorkbench } from './useRunWorkbench';

export interface RunCommandCenterProps {
  workbench: RunWorkbench;
  actions: ReturnType<typeof useRunStudioActions>;
  quickCodeActions: ReturnType<typeof useRunStudioDerivedState>['quickCodeActions'];
  editorPrefs: EditorPrefs;
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  variants: readonly CodeVariant[];
  active: number;
  setActive: (index: number) => void;
  testCases: readonly RunTestCase[];
  /** Run, Run all and the trace are plan-held for this viewer. */
  runLocked: boolean;
  debugLocked: boolean;
  problemLocked: boolean;
  /** Something is executing, cooling down, or this language cannot run here. */
  runBlocked: boolean;
  /** A run or verification is in flight, which leaving the editor would orphan. */
  busy: boolean;
  suiteRunning: boolean;
  checkCount: number;
  hasOutput: boolean;
  debugSupported: boolean;
  puzzleSupported: boolean;
  timerRunning: boolean;
  setTimerRunning: (running: boolean) => void;
  onRun: () => void;
  onRunAll: () => void;
  onSubmit?: (() => void) | undefined;
  submitLocked: boolean;
  onCancelSuite: () => void;
  onEnterDebug: () => void;
  onEnterGuidedTyping: () => void;
  onEnterPuzzle: () => void;
  onClearOutput: () => void;
  onReset: () => void;
  onStartFresh?: (() => void) | undefined;
}

/** Turns the stage's handlers into the palette's command list. Mounted while it is open. */
export function RunCommandCenter(props: RunCommandCenterProps) {
  const { workbench, actions, quickCodeActions, editorPrefs, setEditorPrefs } = props;
  const { layout, savedCases } = workbench;
  const guideOffered = useFeatureFlag('typealong');
  const inEditor = !actions.puzzleMode;
  const inCode = inEditor && !actions.debugMode;
  const withEditor =
    (run: (view: NonNullable<typeof actions.editorViewRef.current>) => void) => () => {
      const view = actions.editorViewRef.current;
      if (view) run(view);
    };
  const setFontSize = (delta: number) =>
    setEditorPrefs({ fontSize: clampRecallFontSize(editorPrefs.fontSize + delta) });
  const showCase = (id: string) => {
    savedCases.select(id);
    workbench.setConsoleOpen(true);
  };

  const commands: RunCommand[] = [
    {
      id: 'run',
      group: 'Run',
      label: 'Run code',
      keywords: 'execute play',
      keys: ['mod', 'enter'],
      icon: PlayIcon,
      locked: props.runLocked,
      disabled: props.runBlocked || !inCode,
      run: props.onRun,
    },
    props.suiteRunning
      ? {
          id: 'stop',
          group: 'Run',
          label: 'Stop the test suite',
          keywords: 'cancel abort',
          icon: SquareIcon,
          run: props.onCancelSuite,
        }
      : {
          id: 'run-all',
          group: 'Run',
          label: 'Run all testcases',
          keywords: 'suite check tests',
          keys: ['mod', 'shift', 'enter'],
          icon: ListChecksIcon,
          locked: props.runLocked,
          disabled: props.runBlocked || !inCode || props.checkCount === 0,
          run: props.onRunAll,
        },
    ...(props.onSubmit
      ? [
          {
            id: 'submit',
            group: 'Run',
            label: 'Submit for verified grading',
            keywords: 'judge grade',
            icon: ShieldCheckIcon,
            locked: props.submitLocked,
            disabled: props.runBlocked || !inCode,
            run: props.onSubmit,
          } satisfies RunCommand,
        ]
      : []),
    ...(props.hasOutput
      ? ([
          {
            id: 'copy-output',
            group: 'Run',
            label: 'Copy output',
            keywords: 'stdout clipboard',
            icon: CopyIcon,
            run: () => void actions.copyOutput(),
          },
          {
            id: 'copy-report',
            group: 'Run',
            label: 'Copy run report as Markdown',
            keywords: 'share export',
            icon: FileDownIcon,
            run: () => void actions.copyMarkdown(),
          },
          {
            id: 'clear-output',
            group: 'Run',
            label: 'Clear output',
            icon: EraserIcon,
            run: props.onClearOutput,
          },
        ] satisfies RunCommand[])
      : []),
    {
      id: 'case-add',
      group: 'Testcases',
      label: 'Add a testcase from this input',
      keywords: 'new custom case save',
      icon: PlusIcon,
      disabled: savedCases.full,
      run: () => {
        savedCases.add();
        workbench.setConsoleOpen(true);
      },
    },
    ...props.testCases.map((testCase): RunCommand => ({
      id: `case-${testCase.id}`,
      group: 'Testcases',
      label: `Show ${testCase.label}`,
      keywords: `testcase ${testCase.detail}`,
      icon: FlaskConicalIcon,
      run: () => showCase(testCase.id),
    })),
    ...savedCases.cases.map((saved): RunCommand => ({
      id: savedCaseRowId(saved.id),
      group: 'Testcases',
      label: `Show ${saved.name || 'Untitled case'}`,
      keywords: 'testcase saved mine',
      icon: BracesIcon,
      run: () => showCase(savedCaseRowId(saved.id)),
    })),
    ...(inEditor
      ? ([
          {
            id: 'find',
            group: 'Editor',
            label: 'Find and replace',
            keywords: 'search',
            keys: ['mod', 'f'],
            icon: SearchIcon,
            run: withEditor((view) => void openSearchPanel(view)),
          },
          {
            id: 'format',
            group: 'Editor',
            label: 'Format code',
            keywords: 'pretty tidy',
            keys: ['mod', 'shift', 'f'],
            icon: WandSparklesIcon,
            run: quickCodeActions.onFormat,
          },
          {
            id: 'indent',
            group: 'Editor',
            label: 'Fix indentation',
            keys: ['mod', 'shift', 'i'],
            icon: BracesIcon,
            run: quickCodeActions.onSmartIndent,
          },
          {
            id: 'fold',
            group: 'Editor',
            label: 'Fold or unfold all',
            keywords: 'collapse expand',
            icon: ChevronsDownUpIcon,
            run: quickCodeActions.onFoldToggle,
          },
          {
            id: 'copy-code',
            group: 'Editor',
            label: 'Copy code',
            keywords: 'clipboard',
            icon: CopyIcon,
            run: quickCodeActions.onCopyCode,
          },
          {
            id: 'wrap',
            group: 'Editor',
            label: 'Wrap long lines',
            icon: WrapTextIcon,
            on: editorPrefs.wrap,
            run: () => setEditorPrefs({ wrap: !editorPrefs.wrap }),
          },
          {
            id: 'vim',
            group: 'Editor',
            label: 'Vim keys',
            keywords: 'modal',
            icon: SquareTerminalIcon,
            on: actions.vimEnabled,
            run: () => actions.setVim(!actions.vimEnabled),
          },
          {
            id: 'font-up',
            group: 'Editor',
            label: 'Larger text',
            keywords: 'font size zoom increase',
            icon: AArrowUpIcon,
            run: () => setFontSize(1),
          },
          {
            id: 'font-down',
            group: 'Editor',
            label: 'Smaller text',
            keywords: 'font size zoom decrease',
            icon: AArrowDownIcon,
            run: () => setFontSize(-1),
          },
          {
            id: 'reset',
            group: 'Editor',
            label: 'Reset to starter code',
            keywords: 'skeleton clear',
            icon: RotateCcwIcon,
            run: props.onReset,
          },
          ...(props.onStartFresh
            ? [
                {
                  id: 'start-fresh',
                  group: 'Editor',
                  label: 'Start a fresh recall attempt',
                  icon: SparklesIcon,
                  run: props.onStartFresh,
                } satisfies RunCommand,
              ]
            : []),
          {
            id: 'completions',
            group: 'Assist',
            label: 'Code completions',
            keywords: 'autocomplete suggestions',
            icon: BracesIcon,
            on: actions.languageAutocompleteEnabled,
            run: quickCodeActions.onToggleCompletions,
          },
          {
            id: 'ghost',
            group: 'Assist',
            label: 'Inline ghost of the solution',
            keywords: 'hint answer',
            icon: GhostIcon,
            on: actions.ghostEnabled,
            run: quickCodeActions.onToggleGhost,
          },
          {
            id: 'reference',
            group: 'Assist',
            label: 'Reference solution and diff',
            keywords: 'answer peek compare',
            icon: BookOpenIcon,
            locked: props.problemLocked,
            on: actions.referenceOpen,
            run: quickCodeActions.onToggleReference,
          },
          {
            id: 'harness',
            group: 'Assist',
            label: 'Generated harness',
            keywords: 'runner program',
            icon: EyeIcon,
            on: actions.showHarness,
            run: quickCodeActions.onToggleHarness,
          },
        ] satisfies RunCommand[])
      : []),
    {
      id: 'problem-column',
      group: 'View',
      label: 'Problem column',
      keywords: 'statement brief hide show',
      keys: ['mod', 'b'],
      icon: PanelLeftIcon,
      on: workbench.problemOpen,
      disabled: actions.focusMode,
      run: () => workbench.setProblemOpen(!workbench.problemOpen),
    },
    {
      id: 'console',
      group: 'View',
      label: 'Testcase console',
      keywords: 'output panel hide show',
      keys: ['mod', 'j'],
      icon: PanelBottomIcon,
      on: actions.ioOpen,
      disabled: actions.focusMode,
      run: () => workbench.setConsoleOpen((open) => !open),
    },
    {
      id: 'console-side',
      group: 'View',
      label:
        layout.placement === 'right'
          ? 'Move console below the editor'
          : 'Move console beside the editor',
      keywords: 'dock right bottom split',
      icon: Columns2Icon,
      run: () => {
        workbench.patchLayout({ placement: layout.placement === 'right' ? 'bottom' : 'right' });
        workbench.setConsoleOpen(true);
      },
    },
    ...(inCode
      ? [
          {
            id: 'focus',
            group: 'View',
            label: 'Focus mode',
            keywords: 'zen distraction free fullscreen',
            icon: Maximize2Icon,
            on: actions.focusMode,
            run: actions.onToggleFocusMode,
          } satisfies RunCommand,
        ]
      : []),
    {
      id: 'timer',
      group: 'View',
      label: props.timerRunning ? 'Pause the timer' : 'Start the timer',
      keywords: 'clock stopwatch',
      icon: TimerIcon,
      run: () => props.setTimerRunning(!props.timerRunning),
    },
    {
      id: 'reset-layout',
      group: 'View',
      label: 'Reset the layout',
      keywords: 'panes split default',
      icon: LayoutPanelLeftIcon,
      run: () => {
        workbench.resetLayout();
        workbench.setConsoleOpen(true);
      },
    },
    {
      id: 'mode-code',
      group: 'Workspace',
      label: 'Code workspace',
      icon: TerminalSquareIcon,
      on: inCode,
      run: actions.onEnterCodeMode,
    },
    ...(props.debugSupported
      ? [
          {
            id: 'mode-debug',
            group: 'Workspace',
            label: 'Debug workspace',
            keywords: 'trace step',
            icon: BugIcon,
            locked: props.debugLocked,
            on: actions.debugMode,
            disabled: props.runBlocked || actions.debugMode,
            run: props.onEnterDebug,
          } satisfies RunCommand,
        ]
      : []),
    ...(guideOffered
      ? [
          {
            id: 'mode-guide',
            group: 'Workspace',
            label: 'Guided typing workspace',
            keywords: 'type along practice',
            icon: KeyboardIcon,
            locked: props.problemLocked,
            disabled: props.busy,
            run: props.onEnterGuidedTyping,
          } satisfies RunCommand,
        ]
      : []),
    ...(props.puzzleSupported
      ? [
          {
            id: 'mode-puzzle',
            group: 'Workspace',
            label: 'Assemble puzzle workspace',
            keywords: 'parsons blocks blanks',
            icon: PuzzleIcon,
            locked: props.problemLocked,
            on: actions.puzzleMode,
            disabled: props.busy || actions.puzzleMode,
            run: props.onEnterPuzzle,
          } satisfies RunCommand,
        ]
      : []),
    ...(props.variants.length > 1
      ? props.variants.map((variant, index): RunCommand => ({
          id: `variant-${index}`,
          group: 'Language',
          label: `Use ${codeVariantDisplayLabel(variant, index)}`,
          keywords: `language method ${variant.lang}`,
          icon: BracesIcon,
          on: index === props.active,
          run: () => props.setActive(index),
        }))
      : []),
  ];

  return <RunCommandPalette commands={commands} onClose={workbench.closePalette} />;
}
