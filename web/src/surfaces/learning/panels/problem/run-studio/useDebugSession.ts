import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildRunnableProgram,
  newRunNonce,
  reuseRunChargeNonce,
  runCode,
  type RunDenial,
  type RunQuotaInfo,
  type RunResult,
} from '@/lib/run';
import { extractDebugTrace, instrumentDebugSource, type DebugStep } from '@/lib/run/debugTrace';

type DebugStatus = 'idle' | 'recording' | 'ready' | 'error' | 'stale';

export type DebugSpeed = 0.5 | 1 | 2 | 4;

export interface DebugSessionState {
  status: DebugStatus;
  /** Instrumentation/run failure shown to the learner. */
  error: string | null;
  steps: DebugStep[];
  truncated: boolean;
  /** Program stdout with trace lines removed. */
  cleanStdout: string;
  /** Compile/runtime stderr from the debug run, when the program failed. */
  programStderr: string;
  index: number;
  setIndex: (index: number) => void;
  currentStep: DebugStep | null;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  speed: DebugSpeed;
  setSpeed: (speed: DebugSpeed) => void;
  /** When set, transport moves only between visits of this source line. */
  lineFilter: number | null;
  setLineFilter: (line: number | null) => void;
  visibleIndices: number[];
  stepBy: (delta: 1 | -1) => void;
  jumpToEdge: (edge: 'first' | 'last') => void;
  record: () => void;
  /** Marks a ready trace out of date (draft or input changed). */
  invalidate: () => void;
  reset: () => void;
  /**
   * Abandon a recording in flight and return to idle.
   *
   * The runner request is aborted, its result is discarded, and the re-record lock
   * is released — without this, a slow or hung run left the Record button disabled
   * with nothing the learner could do about it.
   */
  cancel: () => void;
}

const BASE_INTERVAL_MS = 600;

/**
 * Owns one debug-trace recording: instruments the draft, runs it, parses the step
 * timeline, and manages scrub/playback state. Completely separate from the normal run
 * pipeline so debug runs never count as completion evidence.
 */
export function useDebugSession({
  draft,
  lang,
  input,
  inputError,
  slug,
  expectedProfileId,
  onCharged,
  onDenied,
}: {
  draft: string;
  lang: string;
  /** Parsed testcase input for the debug run. */
  input: unknown;
  /** Set when the current input cannot be parsed — blocks recording with a clear reason. */
  inputError: string | null;
  /** Problem slug — breaks entrypoint-scoring ties in the harness. */
  slug?: string;
  /** Expected authenticated profile ID for cross-tab account-switch protection. */
  expectedProfileId?: string;
  /** Post-debit balance and/or quota update from a trace that reached the runner. */
  onCharged?: (balance?: number, quota?: RunQuotaInfo, action?: 'code_run' | 'debug_trace') => void;
  /** A trace the wallet or the session refused before the sandbox ran. */
  onDenied?: (denial: RunDenial) => void;
}): DebugSessionState {
  const [status, setStatus] = useState<DebugStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<DebugStep[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [cleanStdout, setCleanStdout] = useState('');
  const [programStderr, setProgramStderr] = useState('');
  const [index, setIndexState] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<DebugSpeed>(1);
  const [lineFilter, setLineFilterState] = useState<number | null>(null);
  const runIdRef = useRef(0);
  const onChargedRef = useRef(onCharged);
  const onDeniedRef = useRef(onDenied);
  onChargedRef.current = onCharged;
  onDeniedRef.current = onDenied;
  const statusRef = useRef<DebugStatus>('idle');
  statusRef.current = status;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const inputRef = useRef(input);
  inputRef.current = input;

  const visibleIndices = useMemo(() => {
    if (lineFilter == null) return steps.map((_, stepIndex) => stepIndex);
    return steps.flatMap((step, stepIndex) => (step.line === lineFilter ? [stepIndex] : []));
  }, [lineFilter, steps]);

  const setIndex = useCallback(
    (next: number) => {
      setPlaying(false);
      setIndexState(Math.max(0, Math.min(next, steps.length - 1)));
    },
    [steps.length],
  );

  const stepBy = useCallback(
    (delta: 1 | -1) => {
      setPlaying(false);
      setIndexState((current) => {
        if (visibleIndices.length === 0) return current;
        const position = visibleIndices.findIndex((stepIndex) => stepIndex >= current);
        if (delta === 1) {
          const at =
            position < 0
              ? visibleIndices.length - 1
              : visibleIndices[position] === current
                ? Math.min(position + 1, visibleIndices.length - 1)
                : position;
          return visibleIndices[at] ?? current;
        }
        const at = position < 0 ? visibleIndices.length - 1 : Math.max(position - 1, 0);
        return visibleIndices[at] ?? current;
      });
    },
    [visibleIndices],
  );

  const jumpToEdge = useCallback(
    (edge: 'first' | 'last') => {
      setPlaying(false);
      const target =
        edge === 'first' ? visibleIndices[0] : visibleIndices[visibleIndices.length - 1];
      if (target !== undefined) setIndexState(target);
    },
    [visibleIndices],
  );

  const setLineFilter = useCallback(
    (line: number | null) => {
      setPlaying(false);
      setLineFilterState(line);
      if (line == null) return;
      // Land on a visit of the filtered line so the transport has a real position.
      setIndexState((current) => {
        if (steps[current]?.line === line) return current;
        const first = steps.findIndex((step) => step.line === line);
        return first >= 0 ? first : current;
      });
    },
    [steps],
  );

  /** Run id of the recording currently awaiting the runner, or null when idle. */
  const inFlightRunIdRef = useRef<number | null>(null);
  /**
   * The charge key of a trace that never reached the sandbox, held for the next
   * attempt. A trace is the dearest action on the sheet, so being billed for
   * one our own proxy dropped is the worst version of this.
   */
  const retryAttemptRef = useRef<string | null>(null);
  /** Aborts the in-flight recording so an abandoned run stops holding a sandbox slot. */
  const abortRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    // Release the lock as well as bumping the id: the abandoned promise's handler
    // already no-ops on the stale id, and leaving the lock set kept Record disabled
    // until a request the learner had given up on finally settled.
    inFlightRunIdRef.current = null;
    setStatus('idle');
    setError(null);
    setSteps([]);
    setTruncated(false);
    setCleanStdout('');
    setProgramStderr('');
    setIndexState(0);
    setPlaying(false);
    setLineFilterState(null);
  }, []);

  const invalidate = useCallback(() => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRunIdRef.current = null;
    setPlaying(false);
    setStatus((current) => (current === 'ready' || current === 'recording' ? 'stale' : current));
  }, []);

  const record = useCallback(() => {
    // The ⌘↵ shortcut can fire while a recording is in flight; latest-wins restarts
    // would burn runner requests, so ignore until the current one settles — including
    // after invalidate() flips UI status to `stale` while the promise is still open.
    if (statusRef.current === 'recording' || inFlightRunIdRef.current !== null) return;
    const runId = ++runIdRef.current;
    setPlaying(false);
    setLineFilterState(null);
    if (inputError) {
      setStatus('error');
      setError(inputError);
      return;
    }
    const source = draftRef.current;
    const base = buildRunnableProgram(source, lang, inputRef.current, slug);
    if (!base.ok) {
      setStatus('error');
      setError(base.error);
      return;
    }
    const instrumented = instrumentDebugSource(source, lang, base.program.entrypoint);
    if (!instrumented.ok) {
      setStatus('error');
      setError(instrumented.error);
      return;
    }
    const program = buildRunnableProgram(
      instrumented.instrumented.code,
      lang,
      inputRef.current,
      slug,
    );
    if (!program.ok) {
      setStatus('error');
      setError(program.error);
      return;
    }
    if (program.program.entrypoint !== base.program.entrypoint) {
      setStatus('error');
      setError('Tracing changed which function would run — try simplifying the draft.');
      return;
    }
    inFlightRunIdRef.current = runId;
    const abortController = new AbortController();
    abortRef.current = abortController;
    setStatus('recording');
    setError(null);
    const meterAttempt = retryAttemptRef.current ?? newRunNonce();
    retryAttemptRef.current = null;
    void runCode({
      code: program.program.source,
      lang,
      stdin: program.program.stdin,
      signal: abortController.signal,
      // A trace runs the instrumented program in the same sandbox a plain run
      // uses, and records every step on top, so it is priced as its own action.
      meterAction: 'debug',
      meterAttempt,
      ...(slug ? { meterProblemId: slug } : {}),
      ...(expectedProfileId ? { expectedProfileId } : {}),
    })
      .then((result: RunResult) => {
        // The charge or daily debug-trace allowance happened whether or not this trace is still wanted.
        const chargedBalance =
          result.charged && !result.charged.unlimited ? result.charged.balance : undefined;
        if (result.quota) {
          onChargedRef.current?.(chargedBalance, result.quota, 'debug_trace');
        } else if (chargedBalance !== undefined) {
          onChargedRef.current?.(chargedBalance);
        } else if (!result.denied && !result.error) {
          onChargedRef.current?.(undefined, undefined, 'debug_trace');
        }
        if (reuseRunChargeNonce(result)) {
          retryAttemptRef.current = meterAttempt;
        }
        if (runId !== runIdRef.current) return;
        if (result.denied) {
          // A refusal is not a broken trace. The wallet notice is the answer,
          // and printing the paywall sentence as a debug error reads as the
          // learner's own code having failed. The key goes back for a free retry
          // unless the refusal is the API closing this run's paid window.
          if (reuseRunChargeNonce(result)) retryAttemptRef.current = meterAttempt;
          onDeniedRef.current?.(result.denied);
          setStatus('idle');
          setError(null);
          return;
        }
        if (result.error) {
          // A proxy outage or a timeout hands the charge key back: the server
          // debits once per key, so that retry is free. A token the proxy spent
          // (409) or would not verify (401), or an output cap, means this nonce
          // is finished — the next trace pays.
          if (reuseRunChargeNonce(result)) retryAttemptRef.current = meterAttempt;
          setStatus('error');
          setError(result.error);
          return;
        }
        let trace: ReturnType<typeof extractDebugTrace>;
        try {
          trace = extractDebugTrace(result.stdout, instrumented.instrumented.lineOffset);
        } catch (err) {
          setStatus('error');
          setError(
            err instanceof Error
              ? `Trace failed to parse: ${err.message}`
              : 'Trace failed to parse.',
          );
          return;
        }
        setSteps(trace.steps);
        setTruncated(trace.truncated);
        setCleanStdout(trace.cleanStdout);
        setProgramStderr(result.ok ? '' : result.stderr.trim());
        setIndexState(0);
        if (!result.ok && trace.steps.length === 0) {
          setStatus('error');
          setError(result.stderr.trim() || 'The debug run failed before any steps were recorded.');
          return;
        }
        setStatus('ready');
      })
      .catch((err: unknown) => {
        // Without this, a throw anywhere in .then() above (or from runCode itself)
        // left status stuck on 'recording' forever — an endless spinner with no
        // error shown, and no way out except noticing Record had become Cancel.
        if (runId !== runIdRef.current) return;
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Debug run failed.');
      })
      .finally(() => {
        // Only release the lock if this run still owns it — a cancel already handed
        // it to whatever the learner does next.
        if (inFlightRunIdRef.current === runId) inFlightRunIdRef.current = null;
        if (abortRef.current === abortController) abortRef.current = null;
      });
  }, [expectedProfileId, inputError, lang, slug]);

  // Unmounting mid-recording (closing the panel, navigating away) must free the
  // sandbox slot too, not just orphan the promise.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      abortRef.current = null;
    },
    [],
  );

  const cancel = useCallback(() => {
    if (inFlightRunIdRef.current === null && statusRef.current !== 'recording') return;
    reset();
  }, [reset]);

  // Autoplay: advance through visible steps; pause at the end.
  useEffect(() => {
    if (!playing || status !== 'ready') return;
    const interval = window.setInterval(() => {
      setIndexState((current) => {
        const position = visibleIndices.findIndex((stepIndex) => stepIndex > current);
        if (position < 0) {
          setPlaying(false);
          return current;
        }
        return visibleIndices[position] ?? current;
      });
    }, BASE_INTERVAL_MS / speed);
    return () => window.clearInterval(interval);
  }, [playing, speed, status, visibleIndices]);

  // A stable session object lets the Run studio's guarded wrapper memo hold, so the
  // memoised trace panel skips renders (timer ticks) that change nothing here.
  return useMemo(
    () => ({
      status,
      error,
      steps,
      truncated,
      cleanStdout,
      programStderr,
      index,
      setIndex,
      currentStep: steps[index] ?? null,
      playing,
      setPlaying,
      speed,
      setSpeed,
      lineFilter,
      setLineFilter,
      visibleIndices,
      stepBy,
      jumpToEdge,
      record,
      invalidate,
      reset,
      cancel,
    }),
    [
      status,
      error,
      steps,
      truncated,
      cleanStdout,
      programStderr,
      index,
      setIndex,
      playing,
      speed,
      lineFilter,
      setLineFilter,
      visibleIndices,
      stepBy,
      jumpToEdge,
      record,
      invalidate,
      reset,
      cancel,
    ],
  );
}
