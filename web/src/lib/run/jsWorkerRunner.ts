import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { WORKER_OUTPUT_LIMIT, type RunRequest, type RunResult } from './runnerTypes';

export { WORKER_OUTPUT_LIMIT };

/** Injectable test runner seam so unit tests can simulate timeouts/abort without QuickJS WASM. */
export type JsWorkerRunner = (request: RunRequest, runtime: AppRuntime) => Promise<RunResult>;

interface JsWorkerRunnerState {
  runner: JsWorkerRunner | null;
}

const JS_WORKER_RUNNER_TOKEN = createRuntimeToken<JsWorkerRunnerState>('lib/run/jsWorkerRunner');

function workerRunnerState(runtime: AppRuntime): JsWorkerRunnerState {
  return runtime.get(JS_WORKER_RUNNER_TOKEN, () => ({ runner: null }));
}

/** Tests swap in a runner that simulates execution without loading QuickJS WASM. */
export function setJsWorkerRunnerForTests(
  runner: JsWorkerRunner | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  workerRunnerState(runtime).runner = runner;
}

/**
 * Run a JavaScript snippet inside the isolated QuickJS WebAssembly VM
 * (or a test-supplied runner); always resolves and never rejects.
 */
export async function runJsInWorker(
  request: RunRequest,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<RunResult> {
  const testRunner = workerRunnerState(runtime).runner;
  if (testRunner) {
    return testRunner(request, runtime);
  }
  const { runJsInQuickJs } = await import('./quickJsRunner');
  return runJsInQuickJs(request, { runtime });
}
