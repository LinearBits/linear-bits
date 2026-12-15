import { useCallback, useEffect, useRef, useState } from 'react';
import { reuseRunChargeNonce } from './runChargeNonce';
import { runCode } from './runCode';
import { newRunNonce } from './runToken';
import type { RunRequest, RunResult } from './runnerTypes';

export interface CodeRunnerState {
  running: boolean;
  result: RunResult | null;
  run: (request: RunRequest) => void;
  clear: () => void;
}

/** React hook that runs snippets via runCode; latest run wins, stale results are dropped. */
export function useCodeRunner(scopeKey?: string | null): CodeRunnerState {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [stateScopeKey, setStateScopeKey] = useState(scopeKey);
  const scopeChanged = stateScopeKey !== scopeKey;
  const scopeRef = useRef(scopeKey);
  scopeRef.current = scopeKey;
  const runIdRef = useRef(0);
  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  // Held across clicks so a sandbox that never started does not bill twice.
  // Callers that pass their own meterAttempt own this themselves.
  const retryAttemptRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const run = useCallback(
    (request: RunRequest) => {
      if (scopeChanged || scopeRef.current !== scopeKey) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const id = ++runIdRef.current;
      const ownsAttempt = request.meterAttempt === undefined;
      const meterAttempt = request.meterAttempt ?? retryAttemptRef.current ?? newRunNonce();
      if (ownsAttempt) retryAttemptRef.current = null;
      setRunning(true);

      const callerSignal = request.signal;
      let unlinkCallerSignal: (() => void) | undefined;
      let signal: AbortSignal = controller.signal;
      if (callerSignal) {
        if (typeof AbortSignal.any === 'function') {
          signal = AbortSignal.any([controller.signal, callerSignal]);
        } else if (callerSignal.aborted) {
          controller.abort();
        } else {
          const onCallerAbort = () => controller.abort();
          callerSignal.addEventListener('abort', onCallerAbort, { once: true });
          unlinkCallerSignal = () => callerSignal.removeEventListener('abort', onCallerAbort);
        }
      }

      void runCode({ ...request, meterAttempt, signal })
        .then((res) => {
          unlinkCallerSignal?.();
          if (!mountedRef.current || id !== runIdRef.current) return;
          if (ownsAttempt) retryAttemptRef.current = reuseRunChargeNonce(res) ? meterAttempt : null;
          setResult(res);
          setRunning(false);
        })
        .catch((err) => {
          unlinkCallerSignal?.();
          if (!mountedRef.current || id !== runIdRef.current) return;
          if (ownsAttempt) retryAttemptRef.current = meterAttempt;
          setResult({
            ok: false,
            stdout: '',
            stderr: '',
            exitCode: null,
            timeMs: 0,
            engine: 'worker',
            error: err instanceof Error ? err.message : 'Run failed',
          });
          setRunning(false);
        });
    },
    [scopeChanged, scopeKey],
  );

  const clear = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    runIdRef.current += 1;
    setRunning(false);
    setResult(null);
  }, []);

  useEffect(() => {
    if (!scopeChanged) return;
    clear();
    retryAttemptRef.current = null;
    setStateScopeKey(scopeKey);
  }, [clear, scopeChanged, scopeKey]);

  return {
    running: scopeChanged ? false : running,
    result: scopeChanged ? null : result,
    run,
    clear,
  };
}
