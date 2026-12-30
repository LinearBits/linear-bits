/**
 * WASM-isolated JavaScript execution via `quickjs-emscripten` (MIT).
 *
 * Unlike `jsWorkerRunner.ts` (which relies on `AsyncFunction` and a manual
 * global denylist inside a Web Worker, requiring `'unsafe-eval'` in CSP),
 * QuickJS runs untrusted learner code inside a separate WebAssembly VM with
 * zero host globals, a hard heap ceiling, and deterministic interrupt-based
 * timeout/cancellation.
 */
import {
  newQuickJSWASMModuleFromVariant,
  type QuickJSContext,
  type QuickJSWASMModule,
} from 'quickjs-emscripten-core';
import releaseSyncVariant from '@jitl/quickjs-wasmfile-release-sync';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { WORKER_OUTPUT_LIMIT } from './jsWorkerRunner';
import type { RunRequest, RunResult } from './runnerTypes';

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

/**
 * Execute JavaScript inside an isolated QuickJS WASM runtime.
 * Always resolves (never rejects), matching `runJsInWorker`'s contract.
 */
export async function runJsInQuickJs(
  request: RunRequest,
  options: { memoryLimitBytes?: number; maxStackSizeBytes?: number } = {},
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
    qjs = await loadQuickJS(currentAppRuntime());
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

  try {
    installConsole(vm, stdout, stderr);
    installStdin(vm, request.stdin ?? '');

    const evalResult = vm.evalCode(request.code, 'solution.js');
    if (evalResult.error) {
      const errVal = vm.dump(evalResult.error) as unknown;
      evalResult.error.dispose();
      const timeMs = Math.round(performance.now() - start);
      if (aborted) {
        return {
          ok: false,
          stdout: stdout.lines.join('\n'),
          stderr: stderr.lines.join('\n'),
          exitCode: null,
          timeMs,
          engine: 'worker',
          error: 'Run canceled',
        };
      }
      if (timedOut) {
        return {
          ok: false,
          stdout: stdout.lines.join('\n'),
          stderr: stderr.lines.join('\n'),
          exitCode: null,
          timeMs,
          engine: 'worker',
          error: `Timed out after ${timeoutMs}ms`,
        };
      }
      appendLine(stderr, formatQuickJsError(errVal));
      return {
        ok: false,
        stdout: stdout.lines.join('\n'),
        stderr: stderr.lines.join('\n'),
        exitCode: 1,
        timeMs,
        engine: 'worker',
      };
    }
    evalResult.value.dispose();

    const pending = runtime.executePendingJobs();
    if (pending.error) {
      const errVal = vm.dump(pending.error) as unknown;
      pending.error.dispose();
      appendLine(stderr, formatQuickJsError(errVal));
      return {
        ok: false,
        stdout: stdout.lines.join('\n'),
        stderr: stderr.lines.join('\n'),
        exitCode: 1,
        timeMs: Math.round(performance.now() - start),
        engine: 'worker',
      };
    }

    return {
      ok: true,
      stdout: stdout.lines.join('\n'),
      stderr: stderr.lines.join('\n'),
      exitCode: 0,
      timeMs: Math.round(performance.now() - start),
      engine: 'worker',
    };
  } finally {
    vm.dispose();
    runtime.dispose();
  }
}
