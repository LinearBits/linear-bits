import { isExtensionLanguageEnabled } from '@/lib/editor/languageCatalog';
import { emitPlatformEvent } from '@/lib/extensions/events';
import { getInstalledLanguageAdapter } from '@/lib/extensions/installedLanguages';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { runJsInWorker } from './jsWorkerRunner';
import { runOnPiston } from './pistonRunner';
import type { RunRequest, RunResult } from './runnerTypes';
import { normalizeRunLang, runEngineFor } from './runnerTypes';
import { CODE_RUNNER_PAUSED_MESSAGE, isCodeRunnerEnabled } from './codeRunnerGate';

const DEFAULT_SCRATCH_TIMEOUT_MS = 5_000;
const MAX_SCRATCH_TIMEOUT_MS = 15_000;

/** The scratch runner of an installed extension language whose module is on. */
function activeScratchRunner(lang: string, runtime: AppRuntime = currentAppRuntime()) {
  const adapter = getInstalledLanguageAdapter(lang);
  if (typeof adapter?.executeScratch !== 'function') return null;
  if (!isExtensionLanguageEnabled(lang, runtime)) return null;
  return adapter;
}

/** True when an installed, switched-on extension supplies a local unverified scratch runner for `lang`. */
export function hasExtensionScratchRunner(
  lang?: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return Boolean(lang && activeScratchRunner(lang, runtime));
}

async function runExtensionScratch(
  langId: string,
  execute: NonNullable<ReturnType<typeof getInstalledLanguageAdapter>>['executeScratch'],
  request: RunRequest,
): Promise<RunResult> {
  const timeoutMs = Math.min(
    Math.max(request.timeoutMs ?? DEFAULT_SCRATCH_TIMEOUT_MS, 50),
    MAX_SCRATCH_TIMEOUT_MS,
  );
  const started = performance.now();
  const { signal } = request;
  const canceled = new Error('Run canceled');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  try {
    if (signal?.aborted) throw canceled;
    const outcome = await Promise.race([
      Promise.resolve().then(() => {
        if (signal?.aborted) throw canceled;
        return execute!({
          code: request.code,
          ...(request.stdin === undefined ? {} : { stdin: request.stdin }),
          timeoutMs,
        });
      }),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(canceled);
        signal?.addEventListener('abort', onAbort, { once: true });
        timer = setTimeout(
          () => reject(new Error(`${langId} scratch execution timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
    if (signal?.aborted) throw canceled;
    const result: RunResult = {
      ok: Boolean(outcome.ok),
      stdout: String(outcome.stdout ?? ''),
      stderr: String(outcome.stderr ?? ''),
      exitCode: typeof outcome.exitCode === 'number' ? outcome.exitCode : outcome.ok ? 0 : 1,
      timeMs:
        typeof outcome.timeMs === 'number' && Number.isFinite(outcome.timeMs)
          ? outcome.timeMs
          : Math.round(performance.now() - started),
      engine: 'worker',
      ...(outcome.error ? { error: String(outcome.error) } : {}),
    };
    emitPlatformEvent('run.completed', {
      problemId: null,
      language: langId,
      ok: result.ok,
      verified: false,
    });
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error !== canceled) {
      emitPlatformEvent('run.completed', {
        problemId: null,
        language: langId,
        ok: false,
        verified: false,
      });
    }
    return {
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: Math.round(performance.now() - started),
      engine: 'worker',
      error: message,
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Run a snippet on whichever engine supports its language.
 *
 * Security invariant: extension `executeScratch` adapters are consulted ONLY
 * when no built-in worker/Piston engine owns the language AND `meterProblemId`
 * is unset (unverified scratch / practice only — never attested problem runs).
 */
export async function runCode(
  request: RunRequest,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<RunResult> {
  const engine = runEngineFor(request.lang);
  if (!isCodeRunnerEnabled(runtime)) {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: 0,
      engine: engine ?? 'worker',
      error: CODE_RUNNER_PAUSED_MESSAGE,
    };
  }
  if (engine === 'worker') return runJsInWorker(request, runtime);
  if (engine === 'piston') return runOnPiston(request);

  if (!request.meterProblemId && request.lang) {
    const adapter = activeScratchRunner(request.lang, runtime);
    if (adapter?.executeScratch) {
      return runExtensionScratch(adapter.id, adapter.executeScratch, request);
    }
  }

  // No engine ran this; 'worker' is a placeholder since RunResult requires an engine.
  const lang = normalizeRunLang(request.lang) || 'this language';
  return {
    ok: false,
    stdout: '',
    stderr: '',
    exitCode: null,
    timeMs: 0,
    engine: 'worker',
    error: `Running ${lang} isn't supported yet`,
  };
}
