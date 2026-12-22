import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { settleAutoFormat } from '@/lib/editor/autoFormat';
import { completionStatus } from '@codemirror/autocomplete';
import { EditorView } from '@codemirror/view';
import { recordEngagement } from '@/lib/analytics/engagement';
import type { RunResult } from '@/lib/run';
import { isMeaningfullyIndependentSource } from '@/store/study/canonicalRunEvidence';
import { readShareFromUrl, writeShareToUrl } from '@/store/navigation';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { buildRunMarkdown } from './runMarkdown';
import type { ReferencePeekTab } from './ReferencePeek';
import type { RunConsoleTab } from './RunIoSection';
import { useRunStudioEditorPrefs } from './useRunStudioEditorPrefs';
import { readRunConsoleOpen } from './runWorkspaceLayout';
import type { RunTestCase, SuiteReport } from './runStudioShared';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

const COPY_MS = 1200;

export interface UseRunStudioActionsOptions {
  itemId: string;
  pattern?: string | undefined;
  itemTitle: string;
  active: number;
  lang: string;
  reference: string;
  runnable: boolean;
  /** False for a locked viewer: no run, trace, editor, or drill workspace. */
  practiceAllowed: boolean;
  /**
   * False while entitlements are still in flight. Distinguishes "not allowed"
   * from "not known yet" for the destructive URL rewrite below.
   */
  practiceSettled: boolean;
  debugSupported: boolean;
  canonicalSuiteCurrent: boolean;
  suiteRunning: boolean;
  /** Seconds the runner asked us to wait; Run stays inert until it reaches 0. */
  cooldownSeconds: number;
  result: RunResult | null;
  suiteReport: SuiteReport | null;
  selectedCase: RunTestCase | null;
  selectedInputText: string;
  prepared: { ok: true; program: { source: string; stdin: string } } | { ok: false; error: string };
  draftRef: MutableRefObject<string>;
  independentModeRef: MutableRefObject<boolean>;
  runningRef: MutableRefObject<boolean>;
  expectedProfileId?: string;
  run: (args: {
    code: string;
    lang: string;
    stdin: string;
    meterProblemId?: string;
    expectedProfileId?: string;
  }) => void;
  beginSingleRun: (selectedCase: RunTestCase | null, independent: boolean) => void;
  triggerRunAll: () => void | Promise<void>;
  /**
   * Asked before a single run starts. Returning false cancels it: the host is
   * already showing why (an empty token wallet), and a run nobody can pay for
   * must not reach the sandbox to find that out. ⌘↵ lands here too, which is
   * the whole reason this lives in the hook and not on the toolbar button.
   */
  requestRun?: () => boolean;
  debugRecord: () => void;
  debugReset: () => void;
  debugCurrentStepLine: number | undefined;
  setWarning: (value: string | null) => void;
  /** Any answer-bearing assist permanently invalidates the current recall attempt. */
  onAnswerReveal?: () => void;
  onLockedPractice?: () => void;
}

export function useRunStudioActions({
  itemId,
  pattern,
  itemTitle,
  active,
  lang,
  reference,
  runnable,
  practiceAllowed,
  practiceSettled,
  debugSupported,
  canonicalSuiteCurrent,
  suiteRunning,
  cooldownSeconds,
  result,
  suiteReport,
  selectedCase,
  selectedInputText,
  prepared,
  draftRef,
  independentModeRef,
  runningRef,
  expectedProfileId,
  run,
  beginSingleRun,
  triggerRunAll,
  requestRun,
  debugRecord,
  debugReset,
  debugCurrentStepLine,
  setWarning,
  onAnswerReveal = () => {},
  onLockedPractice,
}: UseRunStudioActionsOptions) {
  // Run prefs (vim, ghost text, autocomplete, drills) are browser-local on every plan.
  const { canSave: savePersonalization } = usePersonalizationAccess();
  const typeAlongEnabled = useFeatureFlag('typealong');
  // The hook owns the reset timer and clears it on unmount; the hand-rolled
  // versions here each leaked one and set state after the panel closed.
  const { copied, copy: copyToClipboard } = useCopyFeedback(COPY_MS);
  const { copied: outputCopied, copy: copyOutputToClipboard } = useCopyFeedback(COPY_MS);
  const { copied: markdownCopied, copy: copyMarkdownToClipboard } = useCopyFeedback(COPY_MS);
  const [ioOpen, setIoOpen] = useState(readRunConsoleOpen);
  const [ioExpanded, setIoExpanded] = useState(false);
  const [inputOpen, setInputOpen] = useState(true);
  const [consoleTab, setConsoleTab] = useState<RunConsoleTab>('result');
  const [focusMode, setFocusMode] = useState(false);
  const [guidedTyping, setGuidedTyping] = useState(() => readShareFromUrl()?.drill === 'type');
  const [debugMode, setDebugMode] = useState(false);
  const [puzzleMode, setPuzzleMode] = useState(() => readShareFromUrl()?.drill === 'puzzle');
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [referenceTab, setReferenceTab] = useState<ReferencePeekTab>('reference');
  const [diffIgnoreSpaces, setDiffIgnoreSpaces] = useState(true);
  const [diffIgnoreNewlines, setDiffIgnoreNewlines] = useState(true);
  const [showHarness, setShowHarness] = useState(false);
  const {
    puzzleDrill,
    setPuzzleDrill,
    languageAutocompleteEnabled,
    ghostEnabled,
    setGhostEnabled,
    vimEnabled,
    setAutocomplete,
    setGhost,
    setVim,
  } = useRunStudioEditorPrefs(savePersonalization, onAnswerReveal);
  const editorViewRef = useRef<EditorView | null>(null);
  const typeAlongInstanceId = useId();
  const typeAlongSessionId = `${typeAlongInstanceId}-${itemId}-${active}`;

  /**
   * `?drill=` opens a workspace with no click, so the seed answers to the gate
   * as well: derived rather than reset, so a subscriber whose entitlements are
   * still settling keeps the drill their link asked for once they resolve.
   */
  const guidedTypingActive = guidedTyping && practiceAllowed && typeAlongEnabled;
  const puzzleModeActive = puzzleMode && practiceAllowed;

  useEffect(() => {
    if (guidedTypingActive || puzzleModeActive) onAnswerReveal();
  }, [guidedTypingActive, onAnswerReveal, puzzleModeActive]);

  useEffect(() => {
    const share = readShareFromUrl();
    if (!share || (share.tab !== 'run' && share.drill !== 'type' && share.drill !== 'puzzle')) {
      return;
    }
    const next = { ...share, tab: 'run' as const };
    // A shared link that still says `drill=` while the drill is withheld would
    // reopen the same nothing on every reload. Only strip it once the verdict
    // is SETTLED, though — rewriting during the resolve window destroys a
    // subscriber's shared link before we know they are entitled, and the URL
    // is the one piece of state a reload cannot recover.
    if (!practiceAllowed && practiceSettled) delete next.drill;
    writeShareToUrl(next);
  }, [practiceAllowed, practiceSettled]);

  /**
   * Ghost text and the reference peek both show the answer. A fresh recall
   * attempt (or the next problem) must start without them, or code typed over
   * the ghost is graded as independent recall.
   */
  const closeAnswerAssists = useCallback(() => {
    setGhostEnabled(false);
    setReferenceOpen(false);
  }, [setGhostEnabled]);

  const onMethodKeyChange = useCallback(() => {
    setDebugMode(false);
    setFocusMode(false);
    closeAnswerAssists();
    setShowHarness(false);
  }, [closeAnswerAssists]);

  /** Keep `?drill=` in step with the workspace so deep links and Back both work. */
  const writeDrillToUrl = useCallback((drill: 'type' | 'puzzle' | null) => {
    const share = readShareFromUrl();
    if (!share) return;
    // Leaving one workspace clears the param on behalf of both, so skip the
    // rewrite when the URL already says what we are about to write.
    if ((share.drill ?? null) === drill && share.tab === 'run') return;
    const next = { ...share, tab: 'run' };
    if (drill) next.drill = drill;
    else delete next.drill;
    writeShareToUrl(next);
  }, []);

  const copyCode = useCallback(async () => {
    await copyToClipboard(draftRef.current);
  }, [draftRef, copyToClipboard]);

  const setReferenceOpenWithEligibility = useCallback(
    (open: boolean) => {
      if (open) onAnswerReveal();
      setReferenceOpen(open);
    },
    [onAnswerReveal],
  );

  const setGuidedTypingMode = useCallback(
    (enabled: boolean) => {
      if (enabled && (!typeAlongEnabled || !practiceAllowed || runningRef.current || suiteRunning))
        return;
      setGuidedTyping(enabled);
      if (enabled) {
        onAnswerReveal();
        setFocusMode(false);
        setReferenceOpen(false);
        setShowHarness(false);
        setDebugMode(false);
        setPuzzleMode(false);
        debugReset();
      }
      writeDrillToUrl(enabled ? 'type' : null);
    },
    [
      debugReset,
      onAnswerReveal,
      practiceAllowed,
      runningRef,
      suiteRunning,
      typeAlongEnabled,
      writeDrillToUrl,
    ],
  );

  const setPuzzleModeEnabled = useCallback(
    (enabled: boolean) => {
      if (enabled && (!practiceAllowed || runningRef.current || suiteRunning)) return;
      setPuzzleMode(enabled);
      if (enabled) {
        onAnswerReveal();
        setGuidedTyping(false);
        setDebugMode(false);
        setFocusMode(false);
        setReferenceOpen(false);
        setShowHarness(false);
        // A puzzle is still worked against this problem's testcases; keep the
        // console open so the learner can read them while assembling.
        setIoOpen(true);
        debugReset();
      }
      writeDrillToUrl(enabled ? 'puzzle' : null);
    },
    [debugReset, onAnswerReveal, practiceAllowed, runningRef, suiteRunning, writeDrillToUrl],
  );

  const enterPuzzleMode = useCallback(() => setPuzzleModeEnabled(true), [setPuzzleModeEnabled]);

  const enterDebugMode = useCallback(() => {
    // Recording a trace executes the learner's own code, so it is practice too.
    if (!practiceAllowed) return;
    if (runningRef.current || suiteRunning || !runnable || !debugSupported) return;
    setGuidedTypingMode(false);
    setPuzzleModeEnabled(false);
    setDebugMode(true);
    setFocusMode(false);
    setShowHarness(false);
    // The trace is a console tab now, so debugging keeps the testcases in view
    // instead of replacing the whole second column.
    setIoOpen(true);
    setConsoleTab('debug');
    debugRecord();
  }, [
    debugRecord,
    debugSupported,
    practiceAllowed,
    runnable,
    runningRef,
    setGuidedTypingMode,
    setPuzzleModeEnabled,
    suiteRunning,
  ]);

  const exitDebugMode = useCallback(() => {
    setDebugMode(false);
    debugReset();
    setIoOpen(true);
    setConsoleTab('result');
  }, [debugReset]);

  const copyOutput = useCallback(async () => {
    const perCase = suiteReport?.measurement === 'per-case';
    const suiteText = suiteReport?.cases
      .map(
        ({ testCase, result: suiteResult, passed }) =>
          `${passed ? 'PASS' : 'FAIL'} ${testCase.label}${
            perCase ? ` · ${Math.round(suiteResult.timeMs)}ms` : ''
          }${suiteResult.stdout ? `\n${suiteResult.stdout.trim()}` : ''}${
            suiteResult.stderr ? `\n${suiteResult.stderr.trim()}` : ''
          }`,
      )
      .join('\n\n');
    const singleText = result
      ? [
          result.stdout && `stdout\n${result.stdout.trim()}`,
          result.stderr && `stderr\n${result.stderr.trim()}`,
          result.error && `error\n${result.error}`,
        ]
          .filter(Boolean)
          .join('\n\n')
      : '';
    const text = suiteText || singleText;
    if (!text) return;
    await copyOutputToClipboard(text);
  }, [result, suiteReport, copyOutputToClipboard]);

  const copyMarkdown = useCallback(async () => {
    const text = buildRunMarkdown({
      title: itemTitle,
      lang,
      code: draftRef.current,
      inputText: selectedInputText,
      caseLabel: selectedCase?.label ?? 'Custom',
      result,
      suiteReport,
    });
    await copyMarkdownToClipboard(text);
  }, [
    draftRef,
    itemTitle,
    lang,
    result,
    selectedCase,
    selectedInputText,
    suiteReport,
    copyMarkdownToClipboard,
  ]);

  const triggerRun = useCallback(() => {
    // ⌘↵ reaches this without passing the toolbar, so the gate lives here too.
    if (!practiceAllowed) {
      onLockedPractice?.();
      return;
    }
    if (!runnable || runningRef.current || suiteRunning || cooldownSeconds > 0) return;
    if (requestRun && !requestRun()) return;
    setIoOpen(true);
    if (!prepared.ok) {
      setWarning(prepared.error);
      return;
    }
    const independent = isMeaningfullyIndependentSource(
      draftRef.current,
      reference,
      independentModeRef.current,
    );
    setWarning(
      !canonicalSuiteCurrent
        ? 'This problem changed after its bundled tests were published. You can run code, but completion evidence is paused until the canonical test suite is updated.'
        : independent
          ? null
          : // "Start fresh" is hidden once it has been taken, so pointing back at
            // it there would send the learner after a button that is not there.
            independentModeRef.current
            ? 'Exploration run — this draft still matches the reference solution too closely to count for completion.'
            : 'Reference-assisted run. Reset recall to the starter before authoring a mastery-eligible solution.',
    );
    beginSingleRun(selectedCase, independent);
    recordEngagement('editor_action', {
      section: 'problem',
      feature: 'code_editor',
      action: 'run',
      problemId: itemId,
      pattern,
    });
    run({
      code: prepared.program.source,
      lang,
      stdin: prepared.program.stdin,
      meterProblemId: itemId,
      ...(expectedProfileId ? { expectedProfileId } : {}),
    });
  }, [
    beginSingleRun,
    canonicalSuiteCurrent,
    cooldownSeconds,
    draftRef,
    expectedProfileId,
    independentModeRef,
    itemId,
    lang,
    onLockedPractice,
    practiceAllowed,
    prepared,
    pattern,
    reference,
    requestRun,
    run,
    runnable,
    runningRef,
    selectedCase,
    setWarning,
    suiteRunning,
  ]);

  const jumpToLine = useCallback((line: number) => {
    const view = editorViewRef.current;
    if (!view) return;
    const clamped = Math.max(1, Math.min(line, view.state.doc.lines));
    const pos = view.state.doc.line(clamped).from;
    view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: 'center' }),
    });
    view.focus();
  }, []);

  // The trace is reachable two ways — entering the Debug workspace, or just
  // opening the console's Debug tab. The editor must follow the step either way,
  // or scrubbing from the tab highlights nothing.
  const viewingTrace = debugMode || consoleTab === 'debug';

  useEffect(() => {
    if (!viewingTrace) return;
    const line = debugCurrentStepLine;
    const view = editorViewRef.current;
    if (!view || !line || line < 1 || line > view.state.doc.lines) return;
    view.dispatch({
      effects: EditorView.scrollIntoView(view.state.doc.line(line).from, { y: 'center' }),
    });
  }, [debugCurrentStepLine, viewingTrace]);

  const onKeyDownCapture = useCallback(
    (event: React.KeyboardEvent) => {
      if (guidedTypingActive) return;
      if (
        event.target instanceof Element &&
        event.target.closest('[data-code-shape-overlay="true"], [data-run-studio-sheet]')
      ) {
        // Portaled layers bubble through React: their keys are their own (an
        // Escape closes the sheet, ⌘↵ inside it must not start a charged run).
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        // A held chord auto-repeats keydown, and every repeat that lands after
        // the previous run settled would start another metered run, suite or
        // trace. One press is one action; the repeat is still swallowed so the
        // editor does not take it as a newline.
        if (event.repeat) return;
        // A keyboard run never blurs the editor: drop the pending auto-format,
        // or the next click would reformat the code and retire this result.
        settleAutoFormat(editorViewRef.current);
        // Access can be revoked while Debug is already open (session expiry,
        // plan/config refresh). In that state `debugMode` is still true, so the
        // shortcut must gate before calling the raw trace recorder.
        if (!practiceAllowed) {
          onLockedPractice?.();
          return;
        }
        if (debugMode) debugRecord();
        else if (event.shiftKey) void triggerRunAll();
        else triggerRun();
      } else if (event.key === 'Escape' && focusMode) {
        const view = editorViewRef.current;
        if (view && completionStatus(view.state) === 'active') return;
        event.preventDefault();
        setFocusMode(false);
      }
    },
    [
      debugMode,
      debugRecord,
      focusMode,
      guidedTypingActive,
      onLockedPractice,
      practiceAllowed,
      triggerRun,
      triggerRunAll,
    ],
  );

  const onEnterCodeMode = useCallback(() => {
    setGuidedTypingMode(false);
    setPuzzleModeEnabled(false);
    if (debugMode) exitDebugMode();
  }, [debugMode, exitDebugMode, setGuidedTypingMode, setPuzzleModeEnabled]);

  const onEnterGuidedTyping = useCallback(() => {
    if (debugMode) exitDebugMode();
    setPuzzleModeEnabled(false);
    setGuidedTypingMode(true);
  }, [debugMode, exitDebugMode, setGuidedTypingMode, setPuzzleModeEnabled]);

  const onToggleFocusMode = useCallback(() => {
    setFocusMode((focused) => {
      const next = !focused;
      if (next) {
        setIoOpen(false);
        setShowHarness(false);
        setReferenceOpen(false);
      } else setIoOpen(readRunConsoleOpen());
      return next;
    });
  }, []);

  return useMemo(
    () => ({
      copied,
      outputCopied,
      markdownCopied,
      ioOpen,
      setIoOpen,
      ioExpanded,
      setIoExpanded,
      inputOpen,
      setInputOpen,
      consoleTab,
      setConsoleTab,
      focusMode,
      guidedTyping: guidedTypingActive,
      debugMode,
      viewingTrace,
      puzzleMode: puzzleModeActive,
      puzzleDrill,
      setPuzzleDrill,
      enterPuzzleMode,
      referenceOpen,
      setReferenceOpen: setReferenceOpenWithEligibility,
      referenceTab,
      setReferenceTab,
      diffIgnoreSpaces,
      setDiffIgnoreSpaces,
      diffIgnoreNewlines,
      setDiffIgnoreNewlines,
      showHarness,
      setShowHarness,
      languageAutocompleteEnabled,
      ghostEnabled,
      vimEnabled,
      editorViewRef,
      typeAlongSessionId,
      onMethodKeyChange,
      closeAnswerAssists,
      copyCode,
      setAutocomplete,
      setGhost,
      setVim,
      setGuidedTypingMode,
      enterDebugMode,
      exitDebugMode,
      copyOutput,
      copyMarkdown,
      triggerRun,
      jumpToLine,
      onKeyDownCapture,
      onEnterCodeMode,
      onEnterGuidedTyping,
      onToggleFocusMode,
    }),
    [
      copied,
      outputCopied,
      markdownCopied,
      ioOpen,
      ioExpanded,
      inputOpen,
      consoleTab,
      focusMode,
      guidedTypingActive,
      debugMode,
      viewingTrace,
      puzzleModeActive,
      puzzleDrill,
      setPuzzleDrill,
      enterPuzzleMode,
      referenceOpen,
      setReferenceOpenWithEligibility,
      referenceTab,
      diffIgnoreSpaces,
      diffIgnoreNewlines,
      showHarness,
      languageAutocompleteEnabled,
      ghostEnabled,
      vimEnabled,
      typeAlongSessionId,
      onMethodKeyChange,
      closeAnswerAssists,
      copyCode,
      setAutocomplete,
      setGhost,
      setVim,
      setGuidedTypingMode,
      enterDebugMode,
      exitDebugMode,
      copyOutput,
      copyMarkdown,
      triggerRun,
      jumpToLine,
      onKeyDownCapture,
      onEnterCodeMode,
      onEnterGuidedTyping,
      onToggleFocusMode,
    ],
  );
}
