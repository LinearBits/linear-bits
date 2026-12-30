/**
 * WASM-isolated JavaScript execution via `quickjs-emscripten` (MIT).
 *
 * Runs untrusted learner code inside a separate WebAssembly VM with zero host
 * globals, a hard heap ceiling, bounded timer scheduling, and deterministic
 * interrupt-based timeout/cancellation — eliminating `'unsafe-eval'` from CSP.
 */
import {
  newQuickJSWASMModuleFromVariant,
  type QuickJSContext,
  type QuickJSHandle,
  type QuickJSRuntime,
  type QuickJSWASMModule,
} from 'quickjs-emscripten-core';
import releaseSyncVariant from '@jitl/quickjs-wasmfile-release-sync';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { WORKER_OUTPUT_LIMIT, type RunRequest, type RunResult } from './runnerTypes';

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MEMORY_LIMIT_BYTES = 64 * 1024 * 1024;
const DEFAULT_MAX_STACK_BYTES = 1024 * 1024;

interface QuickJsModuleState {
  promise: Promise<QuickJSWASMModule> | null;
}

const QUICKJS_MODULE_TOKEN = createRuntimeToken<QuickJsModuleState>('lib/run/quickJsRunner');

function loadQuickJS(runtime: AppRuntime): Promise<QuickJSWASMModule> {
  const state = runtime.get(QUICKJS_MODULE_TOKEN, () => ({ promise: null }));
  if (!state.promise) {
    state.promise = newQuickJSWASMModuleFromVariant(releaseSyncVariant).catch((err) => {
      state.promise = null;
      throw err;
    });
  }
  return state.promise;
}

interface OutputSink {
  lines: string[];
  chars: number;
  truncated: boolean;
}

function appendLine(sink: OutputSink, line: string): void {
  if (sink.truncated) return;
  if (sink.chars + line.length > WORKER_OUTPUT_LIMIT) {
    sink.lines.push(line.slice(0, Math.max(0, WORKER_OUTPUT_LIMIT - sink.chars)));
    sink.lines.push(`[output truncated at ${WORKER_OUTPUT_LIMIT} characters]`);
    sink.truncated = true;
    return;
  }
  sink.chars += line.length + 1;
  sink.lines.push(line);
}

function installConsole(vm: QuickJSContext, stdout: OutputSink, stderr: OutputSink): void {
  const formatHandle = (handle: Parameters<QuickJSContext['dump']>[0]): string => {
    const dumped = vm.dump(handle) as unknown;
    if (typeof dumped === 'string') return dumped;
    if (dumped instanceof Error) return dumped.stack || `${dumped.name}: ${dumped.message}`;
    try {
      const json = JSON.stringify(dumped);
      return json === undefined ? String(dumped) : json;
    } catch {
      return String(dumped);
    }
  };

  const consoleObj = vm.newObject();
  const bindLevel = (name: string, sink: OutputSink) => {
    const fn = vm.newFunction(name, (...args) => {
      appendLine(sink, args.map(formatHandle).join(' '));
    });
    vm.setProp(consoleObj, name, fn);
    fn.dispose();
  };
  bindLevel('log', stdout);
  bindLevel('info', stdout);
  bindLevel('debug', stdout);
  bindLevel('warn', stderr);
  bindLevel('error', stderr);
  vm.setProp(vm.global, 'console', consoleObj);
  consoleObj.dispose();
}

function installStdin(vm: QuickJSContext, stdin: string): void {
  const normalized = stdin.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  let cursor = 0;

  const stdinHandle = vm.newString(stdin);
  vm.setProp(vm.global, 'stdin', stdinHandle);
  stdinHandle.dispose();

  const readlineFn = vm.newFunction('readline', () => {
    if (cursor >= lines.length) return vm.null;
    return vm.newString(lines[cursor++]!);
  });
  vm.setProp(vm.global, 'readline', readlineFn);
  readlineFn.dispose();
}

interface ScheduledTimer {
  id: number;
  dueAt: number;
  fn: QuickJSHandle;
  args: QuickJSHandle[];
}

function disposeTimer(timer: ScheduledTimer): void {
  timer.fn.dispose();
  for (const arg of timer.args) {
    arg.dispose();
  }
}

function installTimers(vm: QuickJSContext, timers: Map<number, ScheduledTimer>): void {
  let nextId = 1;

  const setTimeoutFn = vm.newFunction('setTimeout', (cb, delayHandle, ...rest) => {
    if (!cb || vm.typeof(cb) !== 'function') {
      const err = vm.newError({
        name: 'TypeError',
        message: 'setTimeout callback must be a function',
      });
      return { error: err };
    }
    const rawDelay = delayHandle ? Number(vm.dump(delayHandle)) : 0;
    const delayMs = Number.isFinite(rawDelay) && rawDelay > 0 ? rawDelay : 0;
    const id = nextId++;
    timers.set(id, {
      id,
      dueAt: performance.now() + delayMs,
      fn: cb.dup(),
      args: rest.map((arg) => arg.dup()),
    });
    return vm.newNumber(id);
  });
  vm.setProp(vm.global, 'setTimeout', setTimeoutFn);
  setTimeoutFn.dispose();

  const clearTimeoutFn = vm.newFunction('clearTimeout', (idHandle) => {
    if (!idHandle) return vm.undefined;
    const id = Number(vm.dump(idHandle));
    const entry = timers.get(id);
    if (entry) {
      timers.delete(id);
      disposeTimer(entry);
    }
    return vm.undefined;
  });
  vm.setProp(vm.global, 'clearTimeout', clearTimeoutFn);
  clearTimeoutFn.dispose();
}

function formatQuickJsError(errVal: unknown): string {
  if (errVal && typeof errVal === 'object') {
    const rec = errVal as { name?: unknown; message?: unknown; stack?: unknown };
    const name = rec.name ? String(rec.name) : 'Error';
    const message = rec.message ? String(rec.message) : '';
    const stack = rec.stack ? String(rec.stack).trimEnd() : '';
    const headline = message ? `${name}: ${message}` : name;
    if (stack && !stack.includes(headline)) return `${headline}\n${stack}`;
    return stack || headline;
  }
  return String(errVal);
}

function waitForDelayOrAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const settle = () => {
      clearTimeout(handle);
      signal?.removeEventListener('abort', settle);
      resolve();
    };
    const handle = setTimeout(settle, Math.max(1, Math.ceil(ms)));
    signal?.addEventListener('abort', settle, { once: true });
  });
}

function failResult(
  stdout: OutputSink,
  stderr: OutputSink,
  start: number,
  options: { error?: string; exitCode: number | null },
): RunResult {
  return {
    ok: false,
    stdout: stdout.lines.join('\n'),
    stderr: stderr.lines.join('\n'),
    exitCode: options.exitCode,
    timeMs: Math.round(performance.now() - start),
    engine: 'worker',
    ...(options.error ? { error: options.error } : {}),
  };
}

function nextDueTimer(timers: Map<number, ScheduledTimer>): ScheduledTimer | null {
  let earliest: ScheduledTimer | null = null;
  for (const timer of timers.values()) {
    if (
      !earliest ||
      timer.dueAt < earliest.dueAt ||
      (timer.dueAt === earliest.dueAt && timer.id < earliest.id)
    ) {
      earliest = timer;
    }
  }
  return earliest;
}

function drainMicrotasks(
  vm: QuickJSContext,
  runtime: QuickJSRuntime,
): { ok: true } | { ok: false; errVal: unknown } {
  while (runtime.hasPendingJob()) {
    const pending = runtime.executePendingJobs();
    if (pending.error) {
      const errVal = vm.dump(pending.error) as unknown;
      pending.error.dispose();
      return { ok: false, errVal };
    }
  }
  return { ok: true };
}

/**
 * Execute JavaScript inside an isolated QuickJS WASM runtime.
 * Supports async/await (`AsyncFunction`), `console.*`, `stdin`/`readline()`,
 * bounded `setTimeout`/`clearTimeout`, and deterministic abort/timeout.
 * Always resolves (never rejects), matching `runJsInWorker`'s contract.
 */
export async function runJsInQuickJs(
  request: RunRequest,
  options: { memoryLimitBytes?: number; maxStackSizeBytes?: number; runtime?: AppRuntime } = {},
): Promise<RunResult> {
  const start = performance.now();
  const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (request.signal?.aborted) {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: 0,
      engine: 'worker',
      error: 'Run canceled',
    };
  }

  let qjs: QuickJSWASMModule;
  try {
    qjs = await loadQuickJS(options.runtime ?? currentAppRuntime());
  } catch (err) {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: Math.round(performance.now() - start),
      engine: 'worker',
      error: err instanceof Error ? err.message : 'QuickJS runtime unavailable',
    };
  }

  const runtime = qjs.newRuntime();
  runtime.setMemoryLimit(options.memoryLimitBytes ?? DEFAULT_MEMORY_LIMIT_BYTES);
  runtime.setMaxStackSize(options.maxStackSizeBytes ?? DEFAULT_MAX_STACK_BYTES);
  const deadline = performance.now() + timeoutMs;
  let timedOut = false;
  let aborted = false;
  runtime.setInterruptHandler(() => {
    if (request.signal?.aborted) {
      aborted = true;
      return true;
    }
    if (performance.now() > deadline) {
      timedOut = true;
      return true;
    }
    return false;
  });

  const vm = runtime.newContext();
  const stdout: OutputSink = { lines: [], chars: 0, truncated: false };
  const stderr: OutputSink = { lines: [], chars: 0, truncated: false };
  const timers = new Map<number, ScheduledTimer>();
  let mainPromise: QuickJSHandle | null = null;

  const handleFailure = (errVal: unknown): RunResult => {
    if (aborted || request.signal?.aborted) {
      return failResult(stdout, stderr, start, { error: 'Run canceled', exitCode: null });
    }
    if (timedOut || performance.now() > deadline) {
      return failResult(stdout, stderr, start, {
        error: `Timed out after ${timeoutMs}ms`,
        exitCode: null,
      });
    }
    appendLine(stderr, formatQuickJsError(errVal));
    return failResult(stdout, stderr, start, { exitCode: 1 });
  };

  try {
    installConsole(vm, stdout, stderr);
    installStdin(vm, request.stdin ?? '');
    installTimers(vm, timers);

    const bootstrapResult = vm.evalCode(
      '(function (__code) { const AF = Object.getPrototypeOf(async function () {}).constructor; return new AF(__code)(); })',
      'runner-bootstrap.js',
    );
    if (bootstrapResult.error) {
      const errVal = vm.dump(bootstrapResult.error) as unknown;
      bootstrapResult.error.dispose();
      return handleFailure(errVal);
    }

    const codeHandle = vm.newString(request.code);
    const evalResult = vm.callFunction(bootstrapResult.value, vm.undefined, codeHandle);
    codeHandle.dispose();
    bootstrapResult.value.dispose();

    if (evalResult.error) {
      const errVal = vm.dump(evalResult.error) as unknown;
      evalResult.error.dispose();
      return handleFailure(errVal);
    }
    mainPromise = evalResult.value;

    let mainSettled = false;
    for (;;) {
      const jobs = drainMicrotasks(vm, runtime);
      if (!jobs.ok) return handleFailure(jobs.errVal);

      if (!mainSettled && mainPromise) {
        const state = vm.getPromiseState(mainPromise);
        if (state.type === 'rejected') {
          const errVal = vm.dump(state.error) as unknown;
          state.error.dispose();
          return handleFailure(errVal);
        }
        if (state.type === 'fulfilled') {
          state.value.dispose();
          mainSettled = true;
        }
      }

      const now = performance.now();
      if (request.signal?.aborted) {
        return failResult(stdout, stderr, start, { error: 'Run canceled', exitCode: null });
      }
      if (now > deadline) {
        return failResult(stdout, stderr, start, {
          error: `Timed out after ${timeoutMs}ms`,
          exitCode: null,
        });
      }

      const next = nextDueTimer(timers);
      if (next && next.dueAt <= now) {
        timers.delete(next.id);
        try {
          const timerResult = vm.callFunction(next.fn, vm.undefined, ...next.args);
          if (timerResult.error) {
            const errVal = vm.dump(timerResult.error) as unknown;
            timerResult.error.dispose();
            return handleFailure(errVal);
          }
          timerResult.value.dispose();
        } finally {
          disposeTimer(next);
        }
        continue;
      }

      if (mainSettled && timers.size === 0 && !runtime.hasPendingJob()) {
        return {
          ok: true,
          stdout: stdout.lines.join('\n'),
          stderr: stderr.lines.join('\n'),
          exitCode: 0,
          timeMs: Math.round(performance.now() - start),
          engine: 'worker',
        };
      }

      const remainingMs = deadline - performance.now();
      if (remainingMs <= 0) {
        return failResult(stdout, stderr, start, {
          error: `Timed out after ${timeoutMs}ms`,
          exitCode: null,
        });
      }
      const sleepMs = next
        ? Math.min(Math.max(1, next.dueAt - performance.now()), remainingMs)
        : remainingMs;
      await waitForDelayOrAbort(sleepMs, request.signal);
    }
  } finally {
    for (const timer of timers.values()) {
      disposeTimer(timer);
    }
    timers.clear();
    mainPromise?.dispose();
    vm.dispose();
    runtime.dispose();
  }
}
