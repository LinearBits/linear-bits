/**
 * Code node kind — a Type-along card at rest; double-click / Enter opens the
 * inline source editor (a transparent textarea over highlighted rows).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Code2Icon,
  EyeOffIcon,
  Loader2Icon,
  LogInIcon,
  PencilIcon,
  PencilOffIcon,
  PlayIcon,
  SparklesIcon,
  SquareIcon,
} from 'lucide-react';
import type { RunDenial } from '@/lib/run/runnerTypes';
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  PROGRAMMING_LANGUAGE_LABELS,
} from '@/lib/programmingLanguage';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import {
  mergeCatalogItemAccess,
  usePracticeAccess,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import { lockedLine } from './appEntities/appEntityAccess';
import { candidatePolicy } from './ideaBoardViewer';
import { useSharedNoteMeta } from './ideaCardBodyKit';
import { problemStudioUrl } from './ideaBoardLinks';
import type { IdeaNote } from './ideaBoardDocument';
import { holdReferenceCard, referenceProblemOf } from './ideaReferenceAccess';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { cachedReferenceCode, useReferenceCode } from './ideaReferenceCode';
import { IdeaTypeAlongNode } from './IdeaTypeAlongNode';
import { ProSolutionLanguageGate } from '@/surfaces/learning/learn/premium/ProSolutionLanguageGate';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import {
  CODE_CARD_UNMOUNTED,
  CODE_LANGUAGES,
  LAST_RUN_OUTPUT_LIMIT,
  backspaceEdit,
  bigO,
  codeFileName,
  codeLanguageOf,
  commentEdit,
  complexityLine,
  countLines,
  detectCodeLanguage,
  firstLines,
  highlightCode,
  indentEdit,
  languageInfo,
  lastRunMeta,
  lineNumbersOn,
  linkedProblemId,
  metaString,
  metaText,
  newlineEdit,
  pairEdit,
  parseLastRun,
  runCodeCard,
  tabSizeOf,
  textSizeOf,
  tidyCode,
  type CodeToken,
} from './ideaCodeCardHelpers';
import {
  FAR_LINES,
  REFERENCE_SOLUTION_LINE,
  isProgrammingLanguage,
  lockedFor,
  referenceHidden,
  referenceSelectionOf,
  referenceView,
  runRequestsOf,
  withReferenceCode,
} from './ideaCodeShared';
import { CodeEditor, CodeRows } from './IdeaCodeEditor';
import { CodeRunConsole, expectedVerdict } from './IdeaCodeConsole';
import { codeActions } from './IdeaCodeActions';
import { CodeSettings } from './IdeaCodeSettings';
import './idea-node-code.css';

export {
  LAST_RUN_OUTPUT_LIMIT,
  backspaceEdit,
  codeFileName,
  codeLanguageOf,
  commentEdit,
  detectCodeLanguage,
  highlightCode,
  indentEdit,
  lastRunMeta,
  newlineEdit,
  pairEdit,
  tidyCode,
};

function CodeView({
  note,
  board,
  env,
  far,
  onStage = true,
  setEditing,
  referenceControls,
  canRun = false,
  running = false,
  onRun,
  onCancel,
}: IdeaNodeBodyProps & {
  referenceControls?: ReactNode;
  canRun?: boolean;
  running?: boolean;
  onRun?: () => void;
  onCancel?: () => void;
}) {
  const code = note.body;
  const language = codeLanguageOf(note);
  const [lineNumbersOverride, setLineNumbersOverride] = useState<boolean | null>(null);
  const wasOnStage = useRef(onStage);
  useEffect(() => {
    if (onStage) wasOnStage.current = true;
  }, [onStage]);
  const lines = useMemo(
    () =>
      far
        ? firstLines(code, FAR_LINES)
            .split('\n')
            .map((text): CodeToken[] => (text ? [{ t: 'txt', v: text }] : []))
        : [],
    [code, far],
  );

  if (!code.trim()) {
    return (
      <p className="idea-code__empty">
        {board.canEdit ? 'Double-click or press Enter to write or paste code' : 'No code yet.'}
      </p>
    );
  }
  if (!far && (onStage || wasOnStage.current)) {
    const reference = note.meta.reference === true;
    const problemId = reference ? referenceProblemOf(note) : linkedProblemId(note, board);
    const time = metaText(note, 'time');
    const space = metaText(note, 'space');
    const stdin = metaString(note, 'stdin');
    const expectedOutput = metaString(note, 'expectedOutput');
    const canEdit = board.canEdit && !reference && !lockedFor(note, env);
    const lineNumbers = canEdit
      ? lineNumbersOn(note)
      : (lineNumbersOverride ?? lineNumbersOn(note));
    const changeLineNumbers = (enabled: boolean) => {
      if (!canEdit) {
        setLineNumbersOverride(enabled);
        return;
      }
      board.checkpoint();
      board.setNoteMeta(note.id, { numbers: enabled ? null : false });
    };
    return (
      <IdeaTypeAlongNode
        className="idea-code__view idea-code__view--typealong"
        code={code}
        lang={language}
        itemId={reference && problemId ? `ref-${problemId}` : `board-code-${note.id}`}
        {...(reference && problemId ? { curriculumItemId: problemId } : { saveProgress: false })}
        lineNumbers={lineNumbers}
        onLineNumbersChange={changeLineNumbers}
        codeShape={!!problemId}
        {...(stdin || expectedOutput ? { run: { stdin, expectedStdout: expectedOutput } } : {})}
        dock={
          <div className="idea-code__node-dock">
            {reference ? (
              <>
                <span>Reference solution</span>
                {referenceControls}
              </>
            ) : canEdit ? (
              <select
                className="idea-code__dock-language nodrag nopan"
                aria-label="Code language"
                value={language}
                onPointerDown={(event) => event.stopPropagation()}
                onChange={(event) => {
                  board.checkpoint();
                  board.updateNote(note.id, { language: event.target.value });
                }}
              >
                {CODE_LANGUAGES.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.label}
                  </option>
                ))}
              </select>
            ) : null}
            {time ? <span title={`Time complexity: ${bigO(time)}`}>T {bigO(time)}</span> : null}
            {space ? <span title={`Space complexity: ${bigO(space)}`}>S {bigO(space)}</span> : null}
            {canRun && !reference && onRun ? (
              running ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-code__dock-run"
                  aria-label="Cancel execution"
                  onClick={onCancel}
                >
                  <Loader2Icon size={11} className="idea-code__spin" aria-hidden />
                  <SquareIcon size={9} aria-hidden /> Stop
                </button>
              ) : (
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-code__dock-run"
                  aria-label="Run code"
                  onClick={onRun}
                >
                  <PlayIcon size={11} aria-hidden /> Run
                </button>
              )
            ) : null}
            {canEdit ? (
              <button tabIndex={0} type="button" onClick={() => setEditing(true)}>
                <PencilIcon size={12} aria-hidden /> Edit source
              </button>
            ) : null}
          </div>
        }
      />
    );
  }
  return (
    <div className="idea-code__view">
      <pre className="idea-code__pre">
        <CodeRows lines={lines} />
      </pre>
    </div>
  );
}

/**
 * A reference solution's code shows only with the problem's own access verdict
 * open (as the problem card's solution) and not to a candidate whose host hides
 * solutions; whoever added it may have seen it, the rest of the room may not.
 */
function ReferenceGate(props: IdeaNodeBodyProps) {
  const runtime = useAppRuntime();
  const { note, board, env } = props;
  const itemId = referenceProblemOf(note);
  const access = mergeCatalogItemAccess(usePracticeAccess(), useCatalogItemAccess(itemId));
  const hostHides = candidatePolicy(env).hideSolutions;
  const open = !!itemId && !hostHides && access.state === 'open';
  const onStage = props.onStage !== false;
  const loadReference =
    open && (onStage || cachedReferenceCode(itemId, undefined, runtime) !== undefined);
  const [wanted, setWanted] = useSharedNoteMeta(
    note,
    board,
    'referenceLanguage',
    DEFAULT_PROGRAMMING_LANGUAGE,
    isProgrammingLanguage,
  );
  useEffect(() => {
    const selection = referenceSelectionOf(runtime);
    selection?.set(note.id, wanted);
    return () => {
      selection?.delete(note.id);
    };
  }, [note.id, wanted, runtime]);
  // This card's own verdict; the board's probe keeps the per-problem one for
  // cards that are not mounted (IdeaReferenceAccessProbe).
  useEffect(() => holdReferenceCard(note.id, open, runtime), [note.id, open, runtime]);
  const reference = useReferenceCode(loadReference ? itemId : '', wanted);
  // Boards from before the code stayed out of the doc: an entitled editor strips it.
  const embedded = note.body !== '';
  useEffect(() => {
    if (open && embedded && board.canEdit) board.updateNote(note.id, { body: '' });
  }, [open, embedded, board, note.id]);
  if (open) {
    if (!loadReference) return <p className="idea-code__empty">Reference solution</p>;
    if (reference.status === 'ready')
      return (
        <CodeCardBody
          {...props}
          note={withReferenceCode(note, reference.code)}
          editing={false}
          referenceControls={
            <span className="idea-code__reference-languages">
              {reference.languages.length > 1 ? (
                <span
                  className="idea-code__language-buttons"
                  role="group"
                  aria-label="Source language"
                >
                  {reference.languages.map((language) => (
                    <button
                      tabIndex={0}
                      key={language}
                      type="button"
                      aria-pressed={reference.code.lang === language}
                      onClick={(event) => {
                        event.stopPropagation();
                        referenceSelectionOf(runtime)?.set(note.id, language);
                        setWanted(language);
                      }}
                    >
                      {PROGRAMMING_LANGUAGE_LABELS[language]}
                    </button>
                  ))}
                </span>
              ) : (
                <span>{PROGRAMMING_LANGUAGE_LABELS[reference.code.lang]}</span>
              )}
              {reference.proLanguages.length > 0 ? (
                <ProSolutionLanguageGate languages={reference.proLanguages} />
              ) : null}
            </span>
          }
        />
      );
    if (reference.status === 'loading')
      return (
        <p className="idea-code__empty" role="status">
          Loading the reference solution…
        </p>
      );
    return (
      <p className="idea-code__empty">
        {reference.status === 'none'
          ? 'This problem ships no reference solution yet.'
          : 'Could not load the reference solution.'}
      </p>
    );
  }
  if (hostHides)
    return (
      <p className="idea-code__empty" data-lock="host">
        <EyeOffIcon size={12} aria-hidden /> The host hid solutions for this session.
      </p>
    );
  if (!itemId) return <p className="idea-code__empty">This solution names no problem.</p>;
  if (access.state === 'resolving')
    return (
      <p className="idea-code__empty" role="status">
        Checking access…
      </p>
    );
  const reason = access.state === 'locked' ? access.reason : 'plan';
  const Icon = reason === 'sign-in' ? LogInIcon : SparklesIcon;
  return (
    <p className="idea-code__empty" data-lock={reason}>
      <Icon size={12} aria-hidden /> {lockedLine(reason, 'solution')}
    </p>
  );
}

export function IdeaCodeCardBody(props: IdeaNodeBodyProps) {
  return props.note.meta.reference === true ? (
    <ReferenceGate {...props} />
  ) : (
    <CodeCardBody {...props} />
  );
}

/** Body of a code card: Type-along at rest, inline source editor while editing. */
function CodeCardBody(props: IdeaNodeBodyProps & { referenceControls?: ReactNode }) {
  const runtime = useAppRuntime();
  const { note, board, env, editing } = props;
  const locked = lockedFor(note, env);
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  // Closing the console is personal: it hides this result, and the next run shows again.
  const [dismissedRun, setDismissedRun] = useState<string | null>(null);
  const [consoleTab, setConsoleTab] = useState<'output' | 'stdin' | 'tests'>('output');

  // A lock arriving drops this viewer's undo steps, so ⌘Z cannot retype the code.
  useEffect(() => {
    if (locked) board.clearHistory?.();
  }, [locked, board]);

  const active = editing && board.canEdit && !locked;
  const canRun = board.canEdit && note.body.trim().length > 0;
  const text = textSizeOf(note);
  const wrap = note.meta.wrap === true;
  const tab = tabSizeOf(note);
  const numbers = lineNumbersOn(note);
  const time = metaText(note, 'time');
  const space = metaText(note, 'space');
  const stdin = metaString(note, 'stdin');
  const expected = metaString(note, 'expectedOutput');
  const digits = Math.max(2, String(Math.max(1, countLines(note.body))).length);

  const lastRunRaw = typeof note.meta.lastRun === 'string' ? note.meta.lastRun : '';
  // Only editors run, and every run is shared, so the console reads the card.
  const lastRun = useMemo(() => parseLastRun(lastRunRaw), [lastRunRaw]);

  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);
  const { promptLockedAccess } = useLockedAccessPrompt();
  const onRunDenied = (denial: RunDenial) => {
    if (denial.reason === 'signin') {
      promptLockedAccess({ reason: 'sign-in', feature: 'running code', source: 'board-code-run' });
    } else if (denial.reason === 'pro' && !denial.usageLimit) {
      promptLockedAccess({ reason: 'plan', feature: 'running code', source: 'board-code-run' });
    } else {
      // A spent allowance or wallet names its own limit and refill.
      env.notify(denial.message);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort(CODE_CARD_UNMOUNTED);
    };
  }, []);

  const handleRun = async () => {
    if (!board.canEdit || !note.body.trim() || runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    try {
      await runCodeCard(note, board, env, controller.signal, onRunDenied);
      if (!isMountedRef.current) return;
      setDismissedRun(null);
      setConsoleTab('output');
    } finally {
      if (isMountedRef.current) {
        runningRef.current = false;
        setRunning(false);
        abortControllerRef.current = null;
      }
    }
  };

  const handleCancelRun = () => {
    abortControllerRef.current?.abort();
  };
  const runRef = useRef(handleRun);
  runRef.current = handleRun;
  const noteId = note.id;
  useEffect(() => {
    const fire = () => void runRef.current();
    const runRequests = runRequestsOf(runtime);
    runRequests?.set(noteId, fire);
    return () => {
      if (runRequests?.get(noteId) === fire) runRequests.delete(noteId);
    };
  }, [noteId, runtime]);

  const showConsole = lastRun != null && lastRunRaw !== dismissedRun && !props.far;
  const verdict = lastRun ? expectedVerdict(lastRun, expected) : null;

  return (
    <div
      className="idea-code"
      data-wrap={wrap || undefined}
      data-editing={active || undefined}
      data-numbers={numbers ? undefined : 'off'}
      style={{
        ['--ic-digits' as string]: String(digits),
        ...(tab ? { ['--ic-tab' as string]: String(tab) } : {}),
        ...(text.id === 'sm'
          ? {}
          : { ['--ic-size' as string]: text.size, ['--ic-line' as string]: text.line }),
      }}
    >
      {active ? (
        <CodeEditor
          {...props}
          running={running}
          onRun={() => {
            void handleRun();
          }}
          onCancel={handleCancelRun}
        />
      ) : (
        <CodeView
          {...props}
          canRun={canRun && !locked}
          running={running}
          onRun={() => {
            void handleRun();
          }}
          onCancel={handleCancelRun}
        />
      )}
      {!active && props.far && (time || space) ? (
        <span className="idea-code__chips">
          {time ? (
            <span className="idea-code__chip" title={`Time complexity: ${bigO(time)}`}>
              <b>T</b>
              {bigO(time)}
            </span>
          ) : null}
          {space ? (
            <span className="idea-code__chip" title={`Space complexity: ${bigO(space)}`}>
              <b>S</b>
              {bigO(space)}
            </span>
          ) : null}
        </span>
      ) : null}
      {showConsole && lastRun ? (
        <CodeRunConsole
          note={note}
          board={board}
          locked={locked}
          canRun={canRun}
          running={running}
          stdin={stdin}
          expected={expected}
          lastRun={lastRun}
          lastRunRaw={lastRunRaw}
          verdict={verdict}
          consoleTab={consoleTab}
          setConsoleTab={setConsoleTab}
          handleRun={handleRun}
          handleCancelRun={handleCancelRun}
          setDismissedRun={setDismissedRun}
        />
      ) : null}
    </div>
  );
}

function CodeBadge(props: IdeaNodeBodyProps) {
  const note =
    props.note.meta.reference === true ? referenceView(props.note, props.env.runtime) : props.note;
  const lang = languageInfo(codeLanguageOf(note));
  const lines = countLines(note.body);
  return (
    <>
      <span
        className="idea-node__chip idea-code-badge"
        title={`${lang.label} · ${lines} ${lines === 1 ? 'line' : 'lines'}`}
      >
        {lang.short}
      </span>
      {note.meta.locked === true ? (
        <span
          className="idea-node__chip idea-code-badge"
          title="Read-only for guests"
          aria-label="Read-only for guests"
        >
          <PencilOffIcon size={10} aria-hidden />
        </span>
      ) : null}
    </>
  );
}

/** Fenced Markdown (plus the complexity line) for search, export and Copy as Markdown. */
function codeSummary(note: IdeaNote, runtime: AppRuntime = currentAppRuntime()): string {
  if (referenceHidden(note, runtime)) return REFERENCE_SOLUTION_LINE;
  const shown = note.meta.reference === true ? referenceView(note, runtime) : note;
  const code = shown.body.replace(/\s+$/, '');
  if (!code) return shown === note ? '' : REFERENCE_SOLUTION_LINE;
  const fence = code.includes('```') ? '~~~' : '```';
  const lang = languageInfo(codeLanguageOf(shown));
  return [`${fence}${lang.id === 'text' ? '' : lang.ext}`, code, fence, complexityLine(note)]
    .filter(Boolean)
    .join('\n');
}

export const CODE_NODE: IdeaNodeKindModule = {
  kind: 'code',
  label: 'Code',
  icon: Code2Icon,
  size: { width: 380, height: 240 },
  minSize: { width: 220, height: 120 },
  Body: IdeaCodeCardBody,
  Badge: CodeBadge,
  Settings: CodeSettings,
  actions: codeActions,
  edit: 'inline',
  href: (note) =>
    typeof note.meta.problem === 'string' && note.meta.problem
      ? problemStudioUrl(note.meta.problem)
      : null,
  summary: codeSummary,
  skin: () => 'typealong',
};
