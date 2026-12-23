import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  BookmarkPlusIcon,
  BugIcon,
  CheckIcon,
  CopyIcon,
  LightbulbIcon,
  PlayIcon,
  RotateCcwIcon,
  SquareIcon,
  Trash2Icon,
  ZapIcon,
} from 'lucide-react';
import { nodeText } from '@linearbits/design/ui/typography';
import {
  PasteLanguageSuggestion,
  usePasteLanguageSuggestion,
} from '@/components/code/pasteLanguageSuggestion';
import { debugTraceSupported } from '@/lib/run/debugTrace';
import {
  runEngineFor,
  runWarning,
  snippetUsesHarness,
  useRunnableLang,
  type RunResult,
} from '@/lib/run';
import { cn } from '@/lib/utils/cn';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { useCodeLanguageDetector } from '@/hooks/useCodeLanguageDetector';
import { ensureTypeAlongCssLoaded } from '@/styles/ensureWorkspaceCss';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { PracticeLockedNotice } from '@/surfaces/learning/learn/premium/PracticeLockedNotice';
import { CodeRunLockNotice } from '@/surfaces/learning/learn/premium/CodeRunLockNotice';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import {
  OutOfTokensNotice,
  RUN_PLAN_UNCONFIRMED,
  RunWalletPendingNotice,
  tokenCostLabel,
  useRunMeter,
} from '@/surfaces/learning/learn/studio/components/runner/runMeter';
import {
  activeRunView,
  expectedOutputMatch,
  pickDefaultTraceable,
  runDisabledReason,
} from '@/surfaces/learning/learn/studio/components/runner/lessonRunnerDialogModel';
import {
  formatRunClock,
  traceableFunctions,
} from '@/surfaces/learning/learn/studio/components/runner/lessonRunnerModel';
import { useLessonRunnerStorage } from '@/surfaces/learning/learn/studio/components/runner/useLessonRunnerStorage';
import { useLessonRunSession } from '@/surfaces/learning/learn/studio/components/runner/useLessonRunSession';
import { CodeInsightPopover } from '@/surfaces/learning/panels/problem/run-studio/CodeInsightPopover';
import type { RunCaseStatus } from '@/surfaces/learning/panels/problem/run-studio/RunCaseConsole';
import { type ScratchItem, updateScratch } from '@/store/persistence/multiScratchStore';
import type { ScratchLang } from '@/store/persistence/scratchTemplates';
import { useWorkspaceAppearance } from '@/store/workspace';
import { useToast } from '@/shell/ToastProvider';
import { ScratchRunConsole, type ScratchConsoleView } from '../runner/ScratchRunConsole';
import {
  SCRATCH_CUSTOM_CASE_ID,
  prepareScratchRun,
  scratchCaseRows,
  scratchCaseStatus,
  scratchConsoleCases,
  scratchSettledState,
} from '../runner/scratchConsoleModel';
import { useScratchProblemExamples } from '../runner/useScratchProblemExamples';
import { ScratchBindingChips } from './ScratchBindingChips';
/* The step trace, diff, and run history keep the lesson runner's styles. */
import '@/surfaces/learning/learn/studio/lesson-surface.css';
import './scratch-run.css';

// The editor (CodeMirror and its language packs) loads with the first code pad
// on screen, not with every scratch workspace.
const CodeMirrorEditor = lazy(() =>
  import('@/components/code/CodeMirrorEditor').then((module) => ({
    default: module.CodeMirrorEditor,
  })),
);

const SCRATCH_LANGS: readonly { id: ScratchLang; label: string }[] = [
  { id: 'java', label: 'Java' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'javascript', label: 'JavaScript' },
];

/**
 * A code scratch: the one place a learner edits and runs a snippet. Every run
 * goes through the lesson run session — `prepareSnippetRun`, the wallet's
 * pre-flight, history, traces — so a lesson snippet, a problem's scratch and a
 * blank tab run the same way, and none of them has a way around the allowance.
 */
export function ScratchCodeWorkspace({ scratch }: { scratch: ScratchItem }) {
  useEffect(() => {
    void ensureTypeAlongCssLoaded();
  }, []);
  const { theme, themePreset } = useWorkspaceAppearance();
  const { snippet } = scratch;
  // A snippet is certified in its authored language, so it runs in that one.
  const lang = snippet?.lang ?? scratch.codeLang;
  const draft = scratch.content;
  const { runnable, disabledReason: languageDisabledReason } = useRunnableLang(lang);
  const debugTraceEnabled = useFeatureFlag('debug_trace');
  const meter = useRunMeter('hosted Scratch runs', 'scratch', lang);
  // Run history, restore points and runner preferences are kept in this
  // browser for guests and Free accounts.
  const { canSave: savePersonalization } = usePersonalizationAccess();
  const storage = useLessonRunnerStorage(
    snippet?.itemId ?? `scratch-${scratch.id}`,
    lang,
    snippet?.stdin ?? '',
    savePersonalization,
  );
  const { copied: codeCopied, copy: copyCode } = useCopyFeedback();
  // A pasted snippet that reads as another language gets a Switch/Dismiss offer.
  // Lesson snippets are pinned to their authored language, so they never ask.
  const detectLanguage = useCodeLanguageDetector();
  const pasteLanguage = usePasteLanguageSuggestion({
    lang,
    languages: SCRATCH_LANGS,
    detect: snippet ? null : detectLanguage,
    onSwitch: (id) => updateScratch(scratch.id, { codeLang: id as ScratchLang }),
  });
  const outputCopy = useCopyFeedback();
  const seqRef = useRef(0);

  // The practice gate asks about a catalog item, never a prefixed snippet key.
  const gateId = snippet?.gateItemId ?? scratch.problemId ?? null;
  const practiceAccess = useCatalogItemAccess(gateId ?? '');
  const gate = gateId ? practiceAccess.state : 'open';

  // A locked problem's examples are its practice cases (expected outputs
  // included): the Run page withholds them, so a scratch bound to it must too.
  const problemExamples = useScratchProblemExamples(
    gate === 'open' ? scratch.problemId : undefined,
  );
  const cases = useMemo(
    () =>
      scratchConsoleCases({
        snippet,
        examples: scratch.examples,
        problemExamples,
        customStdin: storage.stdin,
      }),
    [problemExamples, scratch.examples, snippet, storage.stdin],
  );
  const [caseId, setCaseId] = useState<string>(() => cases[0]?.id ?? SCRATCH_CUSTOM_CASE_ID);
  // A problem's examples load after the first paint; until the learner picks a
  // row, the selection follows the first one rather than staying on their input.
  const pickedRef = useRef(false);
  const firstCaseId = cases[0]?.id ?? SCRATCH_CUSTOM_CASE_ID;
  useEffect(() => {
    if (!pickedRef.current) setCaseId(firstCaseId);
  }, [firstCaseId]);
  const selected = cases.find((kase) => kase.id === caseId) ?? cases[cases.length - 1]!;
  const prepare = useCallback(
    (code: string, runLang: string, stdin: string) =>
      prepareScratchRun(code, runLang, { args: selected.args, stdin }),
    [selected.args],
  );

  const chargesSandbox = runEngineFor(lang) === 'piston';
  const emptyDraft = !draft.trim();
  const harnessed = !emptyDraft && snippetUsesHarness(draft, lang);
  const disabledReason =
    gate === 'locked'
      ? 'This item is locked, so its code cannot run here.'
      : gate === 'resolving'
        ? 'Checking access…'
        : runDisabledReason({
            runnerAvailable: runnable,
            languageDisabledReason,
            chargesSandbox,
            planUnconfirmed: meter.planUnconfirmed,
            planPending: meter.planPending,
            walletPending: meter.walletPending,
            emptyDraft,
          });
  const runCost = chargesSandbox ? tokenCostLabel(meter.runCost) : null;
  const debugCost = chargesSandbox ? tokenCostLabel(meter.debugCost) : null;

  const runScopeKey = `${scratch.id}:${scratch.problemId ?? ''}:${snippet?.itemId ?? ''}`;
  const session = useLessonRunSession({
    draft,
    lang,
    scopeKey: runScopeKey,
    stdin: selected.stdin,
    flushStdin: storage.flushStdin,
    expectedStdout: selected.expectedStdout,
    runnerAvailable: runnable && gate === 'open',
    debugTraceEnabled,
    autoRun: storage.prefs.autoRun && !chargesSandbox && gate === 'open',
    autoRunOnStdin: selected.source === 'custom',
    meter,
    recordRun: storage.recordRun,
    seqRef,
    prepare,
  });
  const { running, result, replay, debug, stopped, ranCode, ranStdin, ranLang } = session;

  // Which row the in-flight run belongs to, so its settled result marks that row.
  const runCaseRef = useRef<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, RunCaseStatus>>({});
  const [settledForCase, setSettledForCase] = useState<{ id: string; result: RunResult } | null>(
    null,
  );
  const prevRunScopeRef = useRef(runScopeKey);
  useEffect(() => {
    if (prevRunScopeRef.current === runScopeKey) return;
    prevRunScopeRef.current = runScopeKey;
    runCaseRef.current = null;
    setStatuses({});
    setSettledForCase(null);
  }, [runScopeKey]);
  const visibleResult =
    settledForCase?.result === result && settledForCase.id === selected.id ? result : null;
  const selectedRunning = running && runCaseRef.current === selected.id;
  const view = activeRunView(replay, visibleResult);
  const activeExpectedStdout = replay ? replay.expectedStdout : selected.expectedStdout;
  const expectedMatch = expectedOutputMatch(activeExpectedStdout, view.ok, view.error, view.stdout);
  const markedRef = useRef(result);
  useEffect(() => {
    if (!result || running || markedRef.current === result) return;
    markedRef.current = result;
    const ranId = runCaseRef.current;
    if (!ranId || session.modeRef.current === 'debug') return;
    const ranCase = cases.find((kase) => kase.id === ranId);
    const match = expectedOutputMatch(
      ranCase?.expectedStdout,
      result.ok,
      result.error,
      result.stdout,
    );
    setSettledForCase({ id: ranId, result });
    setStatuses((current) => ({ ...current, [ranId]: scratchCaseStatus(result, match) }));
  }, [cases, result, running, session.modeRef]);

  // The output pane and the case marks are one result. Clear drops both, so a
  // passed row does not stay green after the console is empty.
  const clearConsole = useCallback(() => {
    session.clearOutput();
    setStatuses({});
    setSettledForCase(null);
  }, [session]);

  const runSelected = useCallback(() => {
    if (gate !== 'open') return;
    runCaseRef.current = selected.id;
    session.triggerRun();
  }, [gate, selected.id, session]);

  const traceable = useMemo(() => traceableFunctions(draft, lang), [draft, lang]);
  const debugOffered = debugTraceEnabled && debugTraceSupported(lang) && traceable.length > 0;
  // The function a trace steps through: the learner's pick while it still
  // exists, else the one last traced, else the first the draft defines.
  const [tracePick, setTracePick] = useState<string | null>(null);
  const traceTarget =
    tracePick && traceable.includes(tracePick)
      ? tracePick
      : pickDefaultTraceable(traceable, session.lastTracedRef.current);
  const runDebug = useCallback(() => {
    if (gate !== 'open' || !traceTarget) return;
    runCaseRef.current = selected.id;
    session.triggerDebugRun(traceTarget);
  }, [gate, selected.id, session, traceTarget]);

  const { keepSnapshot, snapshots } = storage;
  const keepPoint = useCallback(
    (code: string) => {
      seqRef.current += 1;
      const at = Date.now();
      keepSnapshot({
        id: `snap-${at}-${seqRef.current}`,
        label: formatRunClock(at) || `#${seqRef.current}`,
        code,
        at,
      });
    },
    [keepSnapshot],
  );
  const saveSnapshot = useCallback(() => keepPoint(draft), [draft, keepPoint]);
  const toast = useToast();
  // Clear, Restore, Reset and loading a past run swap the whole draft in one
  // click. The code they replace becomes a restore point, and Undo puts it back.
  const replaceDraft = (next: string, message: string) => {
    const previous = draft;
    if (previous === next) return;
    updateScratch(scratch.id, { content: next });
    if (!previous.trim()) return;
    keepPoint(previous);
    toast.push(message, 'info', {
      label: 'Undo',
      onClick: () => updateScratch(scratch.id, { content: previous }),
    });
  };
  const restoreSnapshot = (id: string) => {
    const snapshot = snapshots.find((entry) => entry.id === id);
    if (snapshot) replaceDraft(snapshot.code, 'Restored a saved point.');
  };

  // ⌘/Ctrl+Enter runs only the scratch that has focus — the drawer and the page
  // (or any other editor on screen) never both fire on one keystroke. A held
  // chord repeats keydown; Run toggles to Stop, so repeats are swallowed.
  const onWorkspaceKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.metaKey || event.ctrlKey) || event.key !== 'Enter') return;
    event.preventDefault();
    if (event.repeat) return;
    if (session.runningRef.current) session.stopRun();
    else runSelected();
  };

  const selectCase = (id: string) => {
    pickedRef.current = true;
    storage.flushStdin();
    session.setReplay(null);
    setCaseId(id);
  };

  const resetDraft = () => {
    if (!snippet) return;
    replaceDraft(snippet.source, "Reset to the lesson's code.");
    storage.updateStdin(snippet.stdin ?? '');
  };

  const debugStep = debug
    ? (debug.steps[Math.min(session.debugIndex, debug.steps.length - 1)] ?? null)
    : null;
  const debugDecorations = useMemo(
    () =>
      debugStep
        ? new Map([[debugStep.line, 'lesson-runner__debug-line']])
        : new Map<number, string>(),
    [debugStep],
  );

  const settled = replay ? null : visibleResult;
  const stale =
    ranCode !== null &&
    (ranCode !== draft || ranStdin !== selected.stdin || (ranLang !== null && ranLang !== lang)) &&
    Boolean(visibleResult) &&
    !selectedRunning &&
    !replay &&
    !debug;
  const outputText = [view.stdout, view.stderr, view.error].filter(Boolean).join('\n');
  const consoleView: ScratchConsoleView = (() => {
    if (selectedRunning) {
      return {
        state: {
          kind: 'running',
          title:
            session.modeRef.current === 'debug'
              ? 'Recording every step…'
              : `Running ${selected.label.toLowerCase()}…`,
        },
        actual: null,
        diff: null,
        timeMs: null,
        stale: false,
      };
    }
    if (!settled && !replay) {
      return {
        state: stopped
          ? { kind: 'stopped', title: 'Stopped before it finished' }
          : disabledReason
            ? { kind: 'unavailable', title: disabledReason }
            : {
                kind: 'ready',
                title: 'Run this case',
                detail: `⌘/Ctrl+Enter${runCost ? ` · each run ${runCost}` : ''}`,
              },
        actual: null,
        diff: null,
        timeMs: null,
        stale: false,
      };
    }
    const state = settled
      ? scratchSettledState(settled, expectedMatch)
      : {
          // A replay was checked if it says so, even when its expected output
          // was too long to keep.
          kind:
            replay?.outcome === 'pass' &&
            (typeof replay.checked === 'boolean'
              ? replay.checked
              : activeExpectedStdout !== undefined)
              ? 'passed'
              : 'ran',
          title: 'Earlier run',
          verdict: null,
        };
    const printed = view.stdout || view.stderr || view.error || 'No output';
    return {
      state: { kind: state.kind as ScratchConsoleView['state']['kind'], title: state.title },
      actual: {
        label: view.error
          ? 'Runner'
          : view.stdout
            ? 'Your output'
            : view.stderr
              ? 'stderr'
              : 'Your output',
        text: printed,
        tone:
          expectedMatch === true
            ? 'good'
            : !view.ok || view.error || expectedMatch === false
              ? 'bad'
              : 'neutral',
      },
      diff:
        expectedMatch === false && activeExpectedStdout !== undefined
          ? { actual: view.stdout, expected: activeExpectedStdout }
          : null,
      timeMs: view.timeMs || null,
      stale,
    };
  })();

  const rows = scratchCaseRows(cases, statuses, {
    caseId: running && session.modeRef.current === 'run' ? runCaseRef.current : null,
  });

  const notices = (
    <>
      <SaveToAccountHint
        source="scratch-run-save"
        what="run history and restore points"
        className={cn('tal-run__practice-note', nodeText['2xs'])}
      />
      {gate === 'locked' ? (
        <PracticeAccessContext.Provider value={practiceAccess}>
          <PracticeLockedNotice drill="Running this code" className="mb-2" />
        </PracticeAccessContext.Provider>
      ) : null}
      {disabledReason === RUN_PLAN_UNCONFIRMED ? (
        <RunWalletPendingNotice message={RUN_PLAN_UNCONFIRMED} className="mb-2" />
      ) : null}
      {meter.runLocked ? (
        <CodeRunLockNotice source="scratch" className="mb-2" />
      ) : meter.denial ? (
        <OutOfTokensNotice
          denial={meter.denial}
          label="Running this scratch"
          feature="Scratch"
          source="scratch"
          onDismiss={meter.dismiss}
          className="mb-2"
        />
      ) : null}
      {session.debugError ? (
        <p className={cn('tal-run__message tal-run__message--warn', nodeText['2xs'])} role="status">
          {session.debugError}{' '}
          <button
            tabIndex={0}
            type="button"
            className="underline"
            onClick={() => session.setDebugError(null)}
          >
            Dismiss
          </button>
        </p>
      ) : null}
      {!disabledReason && !emptyDraft && runWarning(draft, lang) ? (
        <p className={cn('tal-run__practice-note', nodeText['2xs'])}>{runWarning(draft, lang)}</p>
      ) : null}
    </>
  );

  const runLabel =
    disabledReason ??
    (runCost ? `Run, ${runCost}` : meter.quotaLabel ? `Run, ${meter.quotaLabel}` : 'Run');

  return (
    <div
      onKeyDown={onWorkspaceKeyDown}
      className="scratch-code-workspace tal-run scratch-run flex h-full min-h-0 flex-1 flex-col overflow-hidden"
    >
      <header className="tal-run__bar scratch-run__bar">
        <div className="scratch-run__identity">
          <input
            type="text"
            aria-label="Scratch title"
            value={scratch.title}
            onChange={(e) => updateScratch(scratch.id, { title: e.target.value })}
            placeholder="Scratch title"
            className="scratch-run__title"
          />
          <ScratchBindingChips scratch={scratch} runPage />
        </div>
        <div className="tal-run__bar-actions" role="toolbar" aria-label="Run controls">
          <div className="tal-run__launch">
            {running ? (
              <button
                tabIndex={0}
                type="button"
                className={cn(
                  'tal-run__btn inline-flex items-center gap-1.5 font-semibold',
                  nodeText.xs,
                  'tal-run__run-button',
                )}
                aria-label="Stop the run"
                onClick={session.stopRun}
              >
                <SquareIcon className="h-3 w-3 fill-current" aria-hidden />
                Stop
              </button>
            ) : (
              <button
                tabIndex={0}
                type="button"
                className={cn(
                  'tal-run__btn inline-flex items-center gap-1.5 font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
                  nodeText.xs,
                  'tal-run__run-button',
                )}
                aria-label={meter.runLocked ? `${runLabel}${PRO_LOCK_SR_SUFFIX}` : runLabel}
                title={disabledReason ?? (runCost ? `Each run ${runCost}` : 'Run (⌘/Ctrl+Enter)')}
                disabled={Boolean(disabledReason)}
                onClick={runSelected}
              >
                <ProLockGlyph locked={meter.runLocked}>
                  <PlayIcon className="h-3.5 w-3.5 fill-current" aria-hidden />
                </ProLockGlyph>
                Run
                <kbd>⌘↵</kbd>
                {runCost ? (
                  <span className="tabular-nums opacity-80" aria-hidden>
                    {meter.runCost}
                  </span>
                ) : meter.quotaLabel && chargesSandbox ? (
                  <span className="tal-run__quota-chip tabular-nums opacity-80" aria-hidden>
                    {meter.quotaLabel.replace(/ runs? left today$/, '')}
                  </span>
                ) : null}
              </button>
            )}
            {debugOffered && !running ? (
              <button
                tabIndex={0}
                type="button"
                className={cn(
                  'tal-run__btn inline-flex items-center gap-1 font-semibold transition disabled:opacity-40',
                  nodeText['2xs'],
                )}
                disabled={Boolean(disabledReason) || !traceTarget}
                aria-label={`Trace ${traceTarget ?? 'a function'} step by step${debugCost ? `, ${debugCost}` : ''}${meter.debugLocked ? PRO_LOCK_SR_SUFFIX : ''}`}
                title={debugCost ? `A debug trace ${debugCost}` : 'Step through one call'}
                onClick={runDebug}
              >
                <ProLockGlyph locked={meter.debugLocked}>
                  <BugIcon className="h-3 w-3" aria-hidden />
                </ProLockGlyph>
                Debug
              </button>
            ) : null}
          </div>
          {debugOffered && traceable.length > 1 && !running ? (
            <label className="tal-run__select-wrap">
              <span className="sr-only">Function to trace</span>
              <select
                aria-label="Function to trace"
                value={traceTarget ?? ''}
                onChange={(event) => setTracePick(event.target.value)}
                className={cn('tal-run__select scratch-run__trace-select', nodeText['2xs'])}
              >
                {traceable.map((name) => (
                  <option key={name} value={name}>
                    {name}()
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="tal-run__bar-trail">
            {snippet ? (
              <span
                className="scratch-run__lang"
                title="Lesson snippets run in their authored language"
              >
                {SCRATCH_LANGS.find((entry) => entry.id === lang)?.label ?? lang}
              </span>
            ) : (
              <label className="tal-run__select-wrap">
                <span className="sr-only">Language</span>
                <select
                  aria-label="Language"
                  value={scratch.codeLang}
                  onChange={(e) =>
                    updateScratch(scratch.id, { codeLang: e.target.value as ScratchLang })
                  }
                  className={cn('tal-run__select', nodeText['2xs'])}
                >
                  {SCRATCH_LANGS.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                      {runEngineFor(entry.id) === null ? ' (no runner here)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!chargesSandbox && runnable ? (
              <button
                tabIndex={0}
                type="button"
                className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
                aria-pressed={storage.prefs.autoRun}
                title="Re-run a moment after you stop typing (browser languages only)"
                onClick={() => storage.savePrefs({ autoRun: !storage.prefs.autoRun })}
              >
                <ZapIcon className="h-3 w-3" aria-hidden />
                Auto
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
              aria-label="Save a restore point"
              title="Keep this version of the code to come back to"
              disabled={!draft.trim()}
              onClick={saveSnapshot}
            >
              <BookmarkPlusIcon className="h-3 w-3" aria-hidden />
              <span className="hidden sm:inline">Save point</span>
            </button>
            {snapshots.length ? (
              <label className="tal-run__select-wrap">
                <span className="sr-only">Restore a saved point</span>
                <select
                  aria-label="Restore a saved point"
                  value=""
                  onChange={(event) => restoreSnapshot(event.target.value)}
                  className={cn('tal-run__select', nodeText['2xs'])}
                >
                  <option value="" disabled>
                    Restore…
                  </option>
                  {snapshots.map((snapshot) => (
                    <option key={snapshot.id} value={snapshot.id}>
                      {snapshot.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <CodeInsightPopover
              code={draft}
              lang={lang}
              lastRunMs={result?.timeMs ?? storage.history[0]?.timeMs}
            />
            <button
              tabIndex={0}
              type="button"
              className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
              aria-label={codeCopied ? 'Copied' : 'Copy code to clipboard'}
              onClick={() => void copyCode(draft)}
            >
              {codeCopied ? (
                <CheckIcon className="h-3 w-3 text-good" />
              ) : (
                <CopyIcon className="h-3 w-3" />
              )}
              <span className="hidden sm:inline">{codeCopied ? 'Copied' : 'Copy'}</span>
            </button>
            {snippet ? (
              <button
                tabIndex={0}
                type="button"
                className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
                aria-label="Reset to the lesson's code"
                title="Reset to the lesson's code and input"
                disabled={draft === snippet.source && storage.stdin === (snippet.stdin ?? '')}
                onClick={resetDraft}
              >
                <RotateCcwIcon className="h-3 w-3" aria-hidden />
                <span className="hidden sm:inline">Reset</span>
              </button>
            ) : (
              <button
                tabIndex={0}
                type="button"
                className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
                aria-label="Clear editor code"
                title="Clear editor code"
                onClick={() => replaceDraft('', 'Cleared the editor.')}
              >
                <Trash2Icon className="h-3 w-3" aria-hidden />
              </button>
            )}
          </div>
        </div>
      </header>

      {snippet?.challenge ? (
        <p className={cn('scratch-run__goal', nodeText.xs)}>
          <LightbulbIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{snippet.challenge}</span>
        </p>
      ) : null}

      <div
        className="scratch-editor-pane relative min-h-[200px] flex-1 overflow-hidden"
        onPaste={pasteLanguage.onPaste}
      >
        <Suspense fallback={<div className="h-full w-full" aria-hidden="true" />}>
          <CodeMirrorEditor
            value={draft}
            lang={lang}
            dark={theme === 'dark'}
            themeKey={themePreset}
            lineNumbers
            languageAutocomplete
            wrap
            minHeight="100%"
            fontSize={storage.prefs.fontSize}
            lineDecorations={debugDecorations}
            {...(snippet ? { solutionGhost: true, solutionCode: snippet.source } : {})}
            className="h-full w-full"
            onChange={(value) => updateScratch(scratch.id, { content: value })}
          />
        </Suspense>
      </div>

      <PasteLanguageSuggestion
        suggestion={pasteLanguage.suggestion}
        onAccept={pasteLanguage.accept}
        onDismiss={pasteLanguage.dismiss}
        className="scratch-run__lang-hint"
        actionClassName={cn('tal-run__ctrl', nodeText['2xs'])}
      />

      <ScratchRunConsole
        rows={rows}
        selected={selected}
        onSelect={selectCase}
        harnessed={harnessed}
        stdinText={storage.stdin}
        onStdinChange={(next) => {
          // Typing here is a choice of Your input. Examples that load a moment
          // later must not switch the tab out from under that draft.
          pickedRef.current = true;
          storage.updateStdin(next);
        }}
        onStdinBlur={storage.flushStdin}
        view={consoleView}
        notices={notices}
        debug={debug}
        debugIndex={session.debugIndex}
        onDebugIndex={session.setDebugIndex}
        onExitDebug={session.exitDebug}
        history={storage.history}
        replay={replay}
        hasExpectation={selected.expectedStdout !== undefined}
        onReplay={session.setReplay}
        onLoadReplay={(entry) => {
          replaceDraft(entry.code, 'Loaded code from a past run.');
          storage.updateStdin(entry.stdin);
          // History is a program plus the input that produced it. Your input is
          // the only case that runs that pair; an example keeps its own stdin.
          selectCase(SCRATCH_CUSTOM_CASE_ID);
        }}
        onClearHistory={() => {
          storage.clearHistory();
          session.setReplay(null);
        }}
        canClear={Boolean(visibleResult || stopped || replay || debug)}
        onClear={clearConsole}
        copied={outputCopy.copied}
        onCopy={() => void outputCopy.copy(outputText)}
      />
    </div>
  );
}
