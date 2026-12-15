import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import {
  buildRunnableProgram,
  parseRunnableInput,
  prepareSnippetRun,
  snippetUsesHarness,
  useCodeRunner,
  type RunResult,
} from '@/lib/run';
import type { PreparedSnippetRun } from '@/lib/run/snippetRun';
import { extractDebugTrace, instrumentDebugSource } from '@/lib/run/debugTrace';
import { useAuthOptional } from '@/platform/session/authContext';
import type { RunMeter } from './runMeter';
import { prepareDebugSource, type RunHistoryEntry } from './lessonRunnerModel';
import { runHistoryEntryOf } from './lessonRunnerDialogModel';
import type { DebugTrace } from './RunnerDebugTimeline';

const AUTO_RUN_DELAY_MS = 750;

type RunRequest = Parameters<ReturnType<typeof useCodeRunner>['run']>[0];

interface LessonRunSessionInput {
  draft: string;
  lang: string;
  scopeKey?: string;
  stdin: string;
  flushStdin: () => void;
  expectedStdout: string | undefined;
  runnerAvailable: boolean;
  debugTraceEnabled: boolean;
  /** Auto-run preference, already narrowed to languages that never charge the sandbox. */
  autoRun: boolean;
  /**
   * When false, only a draft edit schedules a run. Scratch turns this off on
   * example cases so switching tabs is not treated as a typing pause. The
   * lesson dialog leaves it on, so its input box still re-runs.
   */
  autoRunOnStdin?: boolean;
  meter: RunMeter;
  recordRun: (entry: RunHistoryEntry) => void;
  /** Shared id counter, so run ids and restore-point ids never collide. */
  seqRef: MutableRefObject<number>;
  /**
   * How a plain run turns the draft and stdin into the program the engine gets.
   * Defaults to `prepareSnippetRun`; Scratch passes the Run studio's builder for
   * a problem's published example. Never a private harness.
   */
  prepare?: (draft: string, lang: string, stdin: string) => PreparedSnippetRun;
}

/**
 * The run/trace lifecycle of a snippet in Scratch: starts plain runs and step traces, reads
 * each settled result the right way (history entry vs. trace timeline vs. wallet denial),
 * drops traces the draft has outgrown, and drives auto-run for in-browser languages.
 */
export function useLessonRunSession({
  draft,
  lang,
  scopeKey,
  stdin,
  flushStdin,
  expectedStdout,
  runnerAvailable,
  debugTraceEnabled,
  autoRun,
  autoRunOnStdin = true,
  meter,
  recordRun,
  seqRef,
  prepare = prepareSnippetRun,
}: LessonRunSessionInput) {
  const auth = useAuthOptional();
  const ownerKey = JSON.stringify([auth?.profile?.id ?? null, auth?.identityEpoch ?? 0]);
  const runnerScopeKey = scopeKey ? `${ownerKey}:${scopeKey}` : ownerKey;
  const expectedProfileId = auth?.profile?.is_anonymous ? undefined : auth?.profile?.id;
  const refreshProfile = auth?.refreshProfile;
  const { running, result, run, clear } = useCodeRunner(runnerScopeKey);
  const [stopped, setStopped] = useState(false);
  const [replay, setReplay] = useState<RunHistoryEntry | null>(null);
  const [ranCode, setRanCode] = useState<string | null>(null);
  const [ranStdin, setRanStdin] = useState('');
  const [ranLang, setRanLang] = useState<string | null>(null);
  const [debug, setDebug] = useState<DebugTrace | null>(null);
  const [debugIndex, setDebugIndex] = useState(0);
  const [debugError, setDebugError] = useState<string | null>(null);

  const runningRef = useRef(running);
  runningRef.current = running;
  /** Which flavour of run the in-flight request is, so the result is read correctly. */
  const modeRef = useRef<'run' | 'debug'>('run');
  const debugLineOffsetRef = useRef(0);
  const runExpectedStdoutRef = useRef(expectedStdout);
  /** Last function the learner traced, so ⌘⇧D repeats it instead of jumping to the first. */
  const lastTracedRef = useRef<string | null>(null);
  const runOwnerRef = useRef(runnerScopeKey);
  const displayedOwnerRef = useRef(runnerScopeKey);
  const activeLangRef = useRef(lang);
  /**
   * A draft edit no run has picked up yet. Held until a run starts: an edit
   * made while a run was in flight, or followed by a case switch, used to be
   * forgotten on the next effect pass and never auto-ran.
   */
  const unranEditRef = useRef(false);

  const failPreparation = useCallback((error: string) => {
    setDebug(null);
    setDebugError(error);
  }, []);

  const startRun = useCallback(
    (mode: 'run' | 'debug', request: RunRequest) => {
      runOwnerRef.current = runnerScopeKey;
      unranEditRef.current = false;
      modeRef.current = mode;
      runExpectedStdoutRef.current = expectedStdout;
      setStopped(false);
      setReplay(null);
      setDebug(null);
      setDebugError(null);
      if (mode === 'debug') setDebugIndex(0);
      setRanCode(draft);
      setRanStdin(stdin);
      setRanLang(lang);
      run({ ...request, ...(expectedProfileId ? { expectedProfileId } : {}) });
    },
    [draft, expectedProfileId, expectedStdout, lang, runnerScopeKey, run, stdin],
  );

  const triggerRun = useCallback(() => {
    flushStdin();
    if (!runnerAvailable || runningRef.current || !draft.trim()) return;
    if (!meter.allowRun('code_run', lang)) return;
    const prepared = prepare(draft, lang, stdin);
    if (!prepared.ok) {
      setStopped(false);
      setReplay(null);
      failPreparation(prepared.error);
      return;
    }
    startRun('run', { code: prepared.code, lang, stdin: prepared.stdin });
  }, [draft, failPreparation, flushStdin, lang, meter, prepare, runnerAvailable, startRun, stdin]);

  /** Instrument one function of the draft and run it, collecting a step timeline. */
  const triggerDebugRun = useCallback(
    (entrypoint: string) => {
      flushStdin();
      if (!debugTraceEnabled || !runnerAvailable || runningRef.current || !draft.trim()) return;
      if (!meter.allowRun('debug_trace', lang)) return;

      // Solution helpers reuse the problem-studio path: instrument, then wrap with the
      // generated harness so the traced function actually runs.
      if (snippetUsesHarness(draft, lang)) {
        const parsed = parseRunnableInput(stdin);
        if (!parsed.ok) return failPreparation(parsed.error);
        const instrumented = instrumentDebugSource(draft, lang, entrypoint);
        if (!instrumented.ok) return failPreparation(instrumented.error);
        const program = buildRunnableProgram(instrumented.instrumented.code, lang, parsed.value);
        if (!program.ok) return failPreparation(program.error);
        lastTracedRef.current = entrypoint;
        debugLineOffsetRef.current = instrumented.instrumented.lineOffset;
        // A trace runs the instrumented program in the same execution engine as
        // a plain run and records each step under its own allowance.
        startRun('debug', {
          code: program.program.source,
          lang,
          stdin: program.program.stdin,
          meterAction: 'debug',
        });
        return;
      }

      const prepared = prepareDebugSource(draft, lang, entrypoint);
      if (!prepared.ok) return failPreparation(prepared.error);
      lastTracedRef.current = entrypoint;
      debugLineOffsetRef.current = 0;
      startRun('debug', { code: prepared.code, lang, stdin, meterAction: 'debug' });
    },
    [
      debugTraceEnabled,
      draft,
      failPreparation,
      flushStdin,
      lang,
      meter,
      runnerAvailable,
      startRun,
      stdin,
    ],
  );

  const exitDebug = useCallback(() => {
    setDebug(null);
    setDebugError(null);
    // The settled result belongs to the instrumented program — its stdout still carries
    // trace sentinels, so drop it rather than let it surface as the learner's output.
    clear();
  }, [clear]);

  const stopRun = useCallback(() => {
    if (!runningRef.current) return;
    clear();
    setStopped(true);
  }, [clear]);

  const clearOutput = useCallback(() => {
    clear();
    setStopped(false);
    setReplay(null);
    setDebug(null);
    setDebugError(null);
    setRanLang(null);
  }, [clear]);

  // Record every finished run once, keyed by the result object identity.
  const recordedRef = useRef<RunResult | null>(null);
  useEffect(() => {
    if (activeLangRef.current === lang) return;
    activeLangRef.current = lang;
    if (runningRef.current) {
      clear();
      setStopped(false);
      setRanLang(null);
      modeRef.current = 'run';
    }
  }, [clear, lang]);
  useEffect(() => {
    if (displayedOwnerRef.current === runnerScopeKey) return;
    displayedOwnerRef.current = runnerScopeKey;
    clear();
    setStopped(false);
    setReplay(null);
    setRanCode(null);
    setRanStdin('');
    setRanLang(null);
    setDebug(null);
    setDebugIndex(0);
    setDebugError(null);
    modeRef.current = 'run';
    runExpectedStdoutRef.current = undefined;
    lastTracedRef.current = null;
    recordedRef.current = null;
  }, [clear, runnerScopeKey]);
  useEffect(() => {
    if (!result || running || recordedRef.current === result) return;
    if (runOwnerRef.current !== runnerScopeKey) return;
    if (ranLang !== null && ranLang !== lang) return;
    recordedRef.current = result;

    // A refused run never reached the sandbox, so it is neither a failed
    // program nor a broken trace. The wallet answers it and the result is
    // dropped, because printing "Sign in to run code" as runner output reads
    // as the learner's own code having failed.
    if (result.denied) {
      if (result.denied.reason === 'account_changed') void refreshProfile?.();
      if (meter.handleDenial(result.denied)) {
        modeRef.current = 'run';
        clear();
        return;
      }
    } else if (result.charged || result.quota || modeRef.current === 'debug') {
      meter.noteCharged(
        result.charged?.balance,
        result.quota,
        modeRef.current === 'debug' ? 'debug_trace' : 'code_run',
      );
    }

    // A trace is not the learner's program, so it never lands in run history.
    if (modeRef.current === 'debug') {
      modeRef.current = 'run';
      if (result.error) {
        setDebugError(result.error);
        return;
      }
      const trace = extractDebugTrace(result.stdout, debugLineOffsetRef.current);
      if (!trace.steps.length) {
        setDebugError(
          result.stderr.trim() ||
            'The traced function never ran — make sure the program calls it before it exits.',
        );
        return;
      }
      setDebug({
        steps: trace.steps,
        truncated: trace.truncated,
        stdout: trace.cleanStdout,
        stderr: result.ok ? '' : result.stderr.trim(),
      });
      setDebugIndex(0);
      return;
    }

    seqRef.current += 1;
    const at = Date.now();
    recordRun(
      runHistoryEntryOf(result, {
        id: `run-${at}-${seqRef.current}`,
        at,
        code: ranCode ?? draft,
        stdin: ranStdin,
        expectedStdout: runExpectedStdoutRef.current,
      }),
    );
  }, [
    clear,
    draft,
    lang,
    meter,
    runnerScopeKey,
    ranCode,
    ranLang,
    ranStdin,
    recordRun,
    refreshProfile,
    result,
    running,
    seqRef,
  ]);

  // A trace indexes the exact source that produced it, so any edit invalidates its line
  // numbers — drop it rather than highlight a line the step no longer refers to.
  useEffect(() => {
    if (!debug || ranCode === null || ranCode === draft) return;
    exitDebug();
  }, [debug, draft, exitDebug, ranCode]);

  // Auto-run: re-runs a debounce after the code or stdin stops changing.
  //
  // In-browser languages only. A sandbox run is a token purchase (and sandbox
  // time we pay for), so a typing pause must never buy one. The preference is
  // one global flag, switched on for a free JavaScript snippet and then read
  // back by every later dialog; it stays inert for sandbox languages rather than
  // being cleared, so it still applies the next time a browser language opens.
  const prevAutoDraftRef = useRef(draft);
  useEffect(() => {
    if (prevAutoDraftRef.current !== draft) {
      prevAutoDraftRef.current = draft;
      unranEditRef.current = true;
    }
    if (!autoRun) return;
    if (!runnerAvailable || running || !draft.trim()) return;
    // Auto-run must not keep punching an empty wallet: once the notice is up,
    // the next attempt is a deliberate click.
    if (meter.denial) return;
    // A locked viewer clicks Run to see the Pro prompt; a typing pause must not
    // raise it on their behalf.
    if (meter.runLocked) return;
    // Example tabs change stdin without a keystroke. That is not a typing pause.
    if (!unranEditRef.current && !autoRunOnStdin) return;
    if (ranCode === draft && ranStdin === stdin) return;
    const timer = setTimeout(() => triggerRun(), AUTO_RUN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [
    autoRun,
    autoRunOnStdin,
    draft,
    meter.denial,
    meter.runLocked,
    ranCode,
    ranStdin,
    running,
    runnerAvailable,
    stdin,
    triggerRun,
  ]);

  return {
    running,
    result,
    runningRef,
    modeRef,
    lastTracedRef,
    stopped,
    replay,
    setReplay,
    ranCode,
    ranStdin,
    ranLang,
    debug,
    debugIndex,
    setDebugIndex,
    debugError,
    setDebugError,
    triggerRun,
    triggerDebugRun,
    exitDebug,
    stopRun,
    clearOutput,
  };
}
