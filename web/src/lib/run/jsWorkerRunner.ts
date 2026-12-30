import { randomId } from '@linearbits/shared';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { WORKER_OUTPUT_LIMIT, type RunRequest, type RunResult } from './runnerTypes';

export { WORKER_OUTPUT_LIMIT };

const DEFAULT_WORKER_TIMEOUT_MS = 5000;

const LOCKED_CALLABLES = [
  'fetch',
  'fetchLater',
  'XMLHttpRequest',
  'WebSocket',
  'WebTransport',
  'EventSource',
  'importScripts',
  'Worker',
  'SharedWorker',
  'BroadcastChannel',
  'Notification',
];
const LOCKED_OBJECTS = ['indexedDB', 'caches', 'cookieStore'];
const LOCKED_NAVIGATOR = ['storage', 'locks', 'sendBeacon'];

/**
 * Build the worker JS source. User code is NOT concatenated into the wrapper —
 * it is injected via JSON.stringify and executed with AsyncFunction so a payload
 * cannot close the IIFE (`})(); evil()`). Completion posts a tagged message with a
 * host-only token so snippets cannot forge `__runnerResult`; the whole wrapper sits
 * inside a function so that token stays out of the snippet's reach, because a
 * top-level `const` in a worker script lands in the global lexical scope that
 * AsyncFunction bodies can read. Console capture is capped per stream and marks the
 * output truncated. Finishing is deferred one macrotask past the settled promise so
 * a `setTimeout(fn, 0)` scheduled during the snippet's sync portion can still flush
 * to the console buffers. Program input is exposed as a global `stdin` string and a
 * `readline()` that returns the next line (null at end of input), so a snippet reads
 * the runner's input box the way it would on a judge.
 */
export function buildWorkerSource(code: string, resultToken: string, stdin = ''): string {
  return `
(function () {
const OUTPUT_LIMIT = ${WORKER_OUTPUT_LIMIT};
const makeSink = () => ({ lines: [], chars: 0, truncated: false });
const stdoutSink = makeSink();
const stderrSink = makeSink();
const toText = (value) => {
  if (typeof value === 'string') return value;
  // Errors have no enumerable own properties, so JSON.stringify renders them as
  // "{}" — a thrown Error reached the learner as an empty object with the
  // message thrown away. Node's console prints the stack, so match that.
  if (value instanceof Error) return value.stack || (value.name + ': ' + value.message);
  try {
    const json = JSON.stringify(value);
    return json === undefined ? String(value) : json;
  } catch {
    return String(value);
  }
};
const capture = (sink) => (...args) => {
  if (sink.truncated) return;
  const line = args.map(toText).join(' ');
  if (sink.chars + line.length > OUTPUT_LIMIT) {
    sink.lines.push(line.slice(0, Math.max(0, OUTPUT_LIMIT - sink.chars)));
    sink.lines.push('[output truncated at ' + OUTPUT_LIMIT + ' characters]');
    sink.truncated = true;
    return;
  }
  sink.chars += line.length + 1;
  sink.lines.push(line);
};
console.log = capture(stdoutSink);
console.info = capture(stdoutSink);
console.debug = capture(stdoutSink);
console.warn = capture(stderrSink);
console.error = capture(stderrSink);
// Defense in depth behind the opaque-origin frame: a snippet is someone's
// code (a shared board card), so it gets no network, storage or nested
// workers. Each name is removed from the whole prototype chain, then pinned.
const lockDown = (target, names, replacement) => {
  if (!target) return;
  for (const name of names) {
    for (let proto = target; proto; proto = Object.getPrototypeOf(proto)) {
      if (Object.prototype.hasOwnProperty.call(proto, name)) {
        try { delete proto[name]; } catch {}
      }
    }
    try {
      Object.defineProperty(target, name, { value: replacement(name), writable: false, configurable: false });
    } catch {}
  }
};
const disabled = (name) => function () {
  throw new Error(name + ' is disabled in the code runner');
};
lockDown(globalThis, ${JSON.stringify(LOCKED_CALLABLES)}, disabled);
lockDown(globalThis, ${JSON.stringify(LOCKED_OBJECTS)}, () => undefined);
lockDown(globalThis.navigator, ${JSON.stringify(LOCKED_NAVIGATOR)}, () => undefined);
let __posted = false;
const __runnerToken = ${JSON.stringify(resultToken)};
function __finish(ok) {
  if (__posted) return;
  __posted = true;
  self.postMessage({
    __runnerResult: true,
    __runnerToken,
    stdout: stdoutSink.lines.join('\\n'),
    stderr: stderrSink.lines.join('\\n'),
    ok,
  });
}
const __stdinLines = ${JSON.stringify(stdin)}.replace(/\\r\\n/g, '\\n').split('\\n');
if (__stdinLines[__stdinLines.length - 1] === '') __stdinLines.pop();
let __stdinAt = 0;
globalThis.stdin = ${JSON.stringify(stdin)};
globalThis.readline = () => (__stdinAt < __stdinLines.length ? __stdinLines[__stdinAt++] : null);
const __userCode = ${JSON.stringify(code)};
(async () => {
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  await new AsyncFunction(__userCode)();
})().then(
  () => { setTimeout(() => __finish(true), 0); },
  (err) => {
    capture(stderrSink)(String((err && err.stack) || err));
    setTimeout(() => __finish(false), 0);
  },
);
})();
`;
}

function isRunnerResult(
  data: Record<string, unknown>,
  resultToken: string,
): data is {
  __runnerResult: true;
  __runnerToken: string;
  ok: boolean;
  stdout: string;
  stderr: string;
} {
  return (
    data.__runnerResult === true &&
    data.__runnerToken === resultToken &&
    typeof data.ok === 'boolean' &&
    typeof data.stdout === 'string' &&
    typeof data.stderr === 'string'
  );
}

/** What runJsInWorker needs from a worker: its messages, its errors and a kill switch. */
interface JsWorkerHandle {
  onmessage: ((data: unknown) => void) | null;
  onerror: ((message: string) => void) | null;
  terminate(): void;
}

/** Starts the generated worker source; throws synchronously when it cannot start at all. */
export type JsWorkerHost = (source: string) => JsWorkerHandle;

/** A blob Worker on the page's own origin. Only the fallback when no sandbox frame can run. */
export const directWorkerHost: JsWorkerHost = (source) => {
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  let worker: Worker;
  try {
    worker = new Worker(url);
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
  const handle: JsWorkerHandle = {
    onmessage: null,
    onerror: null,
    terminate: () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    },
  };
  worker.onmessage = (event: MessageEvent) => handle.onmessage?.(event.data);
  worker.onerror = (event: ErrorEvent) => handle.onerror?.(event.message || 'Worker error');
  return handle;
};

/**
 * Bootstrap for the sandbox frame. The frame has `sandbox="allow-scripts"` and no
 * `allow-same-origin`, so its origin is opaque: the worker it starts sends no
 * session cookie with fetch or import(), and cannot open the app's IndexedDB,
 * caches or storage. Only the worker's messages travel back, over a MessagePort.
 */
export const SANDBOX_FRAME_DOCUMENT = `<!doctype html><meta charset="utf-8"><script>
function onBootstrap(event) {
  var port = event.ports && event.ports[0];
  if (event.source !== parent || !port || typeof event.data !== 'string') return;
  removeEventListener('message', onBootstrap);
  var blobUrl = URL.createObjectURL(new Blob([event.data], { type: 'text/javascript' }));
  var worker;
  try {
    worker = new Worker(blobUrl);
  } catch (err) {
    URL.revokeObjectURL(blobUrl);
    port.postMessage({ __sandboxStartFailed: String((err && err.message) || err) });
    port.close();
    return;
  }
  URL.revokeObjectURL(blobUrl);
  port.onmessage = function (m) {
    if (m && m.data && m.data.__sandboxTerminate) {
      worker.terminate();
      port.close();
    }
  };
  worker.onmessage = function (m) { port.postMessage({ __sandboxData: m.data }); };
  worker.onerror = function (e) {
    e.preventDefault();
    port.postMessage({ __sandboxError: e.message || 'Worker error' });
  };
}
addEventListener('message', onBootstrap);
</script>`;

/** Runs the worker inside an opaque-origin frame so shared code cannot act as the viewer. */
export const sandboxedFrameHost: JsWorkerHost = (source) => {
  if (typeof document === 'undefined' || !document.body) {
    throw new Error('Sandboxed code runner is unavailable in this environment.');
  }
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.display = 'none';
  frame.srcdoc = SANDBOX_FRAME_DOCUMENT;
  const channel = new MessageChannel();
  let stopped = false;
  let transferred = false;
  const handle: JsWorkerHandle = {
    onmessage: null,
    onerror: null,
    terminate: () => {
      if (stopped) return;
      stopped = true;
      if (transferred) {
        try {
          channel.port1.postMessage({ __sandboxTerminate: true });
        } catch {
          // Port may already be closed.
        }
      } else {
        channel.port2.close();
      }
      channel.port1.close();
      frame.remove();
    },
  };
  channel.port1.onmessage = (event: MessageEvent) => {
    const data = (event.data ?? {}) as Record<string, unknown>;
    if ('__sandboxData' in data) {
      handle.onmessage?.(data.__sandboxData);
    } else if (typeof data.__sandboxError === 'string') {
      handle.onerror?.(data.__sandboxError);
    } else if (typeof data.__sandboxStartFailed === 'string' && !stopped) {
      // Never fall back to a same-origin worker: untrusted shared code could
      // bypass global lockdown via dynamic import() on the app's own origin.
      frame.remove();
      handle.onerror?.('Sandboxed code runner is unavailable in this browser.');
    }
  };
  frame.addEventListener(
    'load',
    () => {
      if (stopped) return;
      const win = frame.contentWindow;
      if (!win) {
        channel.port2.close();
        return;
      }
      transferred = true;
      win.postMessage(source, '*', [channel.port2]);
    },
    { once: true },
  );
  document.body.appendChild(frame);
  return handle;
};

interface JsWorkerHostState {
  host: JsWorkerHost | null;
}

const JS_WORKER_HOST_TOKEN = createRuntimeToken<JsWorkerHostState>('lib/run/jsWorkerRunner');

function workerHostState(runtime: AppRuntime): JsWorkerHostState {
  return runtime.get(JS_WORKER_HOST_TOKEN, () => ({ host: null }));
}

/** Tests swap in a host that runs without QuickJS WASM or a real iframe. */
export function setJsWorkerHostForTests(
  host: JsWorkerHost | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  workerHostState(runtime).host = host;
}

/**
 * Run a JavaScript snippet inside the isolated QuickJS WASM VM by default
 * (or a test-supplied Web Worker host); always resolves (never rejects).
 */
export async function runJsInWorker(
  request: RunRequest,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<RunResult> {
  const activeHost = workerHostState(runtime).host;
  if (!activeHost) {
    const { runJsInQuickJs } = await import('./quickJsRunner');
    return runJsInQuickJs(request, { runtime });
  }
  return new Promise((resolve) => {
    if (typeof Worker === 'undefined') {
      resolve({
        ok: false,
        stdout: '',
        stderr: '',
        exitCode: null,
        timeMs: 0,
        engine: 'worker',
        error: 'Web Workers unavailable',
      });
      return;
    }

    const start = performance.now();
    const timeoutMs = request.timeoutMs ?? DEFAULT_WORKER_TIMEOUT_MS;
    const resultToken = randomId();

    // Blob-URL creation and Worker construction can throw synchronously (e.g. a CSP that
    // blocks `worker-src blob:`). Without this guard the executor throws, the Promise
    // rejects, and callers relying on the "always resolves" contract hang.
    let worker: JsWorkerHandle;
    try {
      worker = activeHost(buildWorkerSource(request.code, resultToken, request.stdin ?? ''));
    } catch (err) {
      resolve({
        ok: false,
        stdout: '',
        stderr: '',
        exitCode: null,
        timeMs: Math.round(performance.now() - start),
        engine: 'worker',
        error: err instanceof Error ? err.message : 'Failed to start worker',
      });
      return;
    }
    let settled = false;

    const finish = (result: RunResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', onCallerAbort);
      worker.terminate();
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        stdout: '',
        stderr: '',
        exitCode: null,
        timeMs: Math.round(performance.now() - start),
        engine: 'worker',
        error: request.signal?.aborted ? 'Run canceled' : `Timed out after ${timeoutMs}ms`,
      });
    }, timeoutMs);

    const onCallerAbort = () => {
      finish({
        ok: false,
        stdout: '',
        stderr: '',
        exitCode: null,
        timeMs: Math.round(performance.now() - start),
        engine: 'worker',
        error: 'Run canceled',
      });
    };
    if (request.signal) {
      if (request.signal.aborted) {
        clearTimeout(timer);
        worker.terminate();
        resolve({
          ok: false,
          stdout: '',
          stderr: '',
          exitCode: null,
          timeMs: Math.round(performance.now() - start),
          engine: 'worker',
          error: 'Run canceled',
        });
        return;
      }
      request.signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    worker.onmessage = (message: unknown) => {
      const data =
        typeof message === 'object' && message !== null ? (message as Record<string, unknown>) : {};
      // Ignore snippet postMessage noise and forged completion tags (wrong/missing token).
      if (!isRunnerResult(data, resultToken)) return;
      finish({
        ok: data.ok,
        stdout: data.stdout,
        stderr: data.stderr,
        exitCode: data.ok ? 0 : 1,
        timeMs: Math.round(performance.now() - start),
        engine: 'worker',
      });
    };

    worker.onerror = (message: string) => {
      finish({
        ok: false,
        stdout: '',
        stderr: message || 'Worker error',
        exitCode: 1,
        timeMs: Math.round(performance.now() - start),
        engine: 'worker',
      });
    };
  });
}
