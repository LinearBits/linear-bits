/**
 * @vitest-environment happy-dom
 */
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  SANDBOX_FRAME_DOCUMENT,
  WORKER_OUTPUT_LIMIT,
  buildWorkerSource,
  directWorkerHost,
  runJsInWorker,
  sandboxedFrameHost,
  setJsWorkerHostForTests,
} from './jsWorkerRunner';
import { buildScriptSuiteProgram } from './harness/script';
import { splitSuiteOutcomes } from './harness/suiteMarkers';

class HangingWorker {
  static instances: HangingWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminate = vi.fn();

  constructor(_url: string) {
    HangingWorker.instances.push(this);
  }
}

let testRuntime = createTestRuntime();

beforeEach(() => {
  HangingWorker.instances = [];
  testRuntime = createTestRuntime();
  setJsWorkerHostForTests(directWorkerHost, testRuntime);
  vi.stubGlobal('Worker', HangingWorker);
  vi.stubGlobal(
    'URL',
    class MockURL {
      static createObjectURL = vi.fn(() => 'blob:mock-worker');
      static revokeObjectURL = vi.fn();
    },
  );
});

afterEach(() => {
  setJsWorkerHostForTests(null, testRuntime);
  testRuntime.dispose();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('buildWorkerSource', () => {
  const userCode = "console.log('hello', { a: 1 });\nconsole.error('bad');";
  const token = 'test-token-abc';
  const source = buildWorkerSource(userCode, token);

  it('injects user code via JSON.stringify (not raw concatenation)', () => {
    expect(source).toContain(`const __userCode = ${JSON.stringify(userCode)}`);
    // Raw embedding would leave a breakout surface: `})(); evil()`
    expect(source).not.toContain(`(async () => {\n${userCode}\n})()`);
  });

  it('runs injected code through AsyncFunction inside the async IIFE', () => {
    expect(source).toContain('Object.getPrototypeOf(async function () {}).constructor');
    expect(source).toContain('await new AsyncFunction(__userCode)()');
    expect(source).toContain('(async () => {');
    expect(source).toContain('})().then(');
    expect(source).toContain('String((err && err.stack) || err)');
  });

  it('shims every console level', () => {
    for (const level of ['log', 'info', 'debug', 'warn', 'error']) {
      expect(source).toContain(`console.${level} = capture(`);
    }
  });

  it('posts a tagged result with a host token exactly once', () => {
    const posts = source.match(/self\.postMessage\(/g) ?? [];
    expect(posts).toHaveLength(1);
    expect(source).toContain('__runnerResult: true');
    expect(source).toContain(`const __runnerToken = ${JSON.stringify(token)}`);
    expect(source).toContain('if (__posted) return;');
  });

  it('defers finishing one macrotask past settling, so late-scheduled output is captured', () => {
    expect(source).toContain('setTimeout(() => __finish(true), 0)');
    expect(source).toContain('setTimeout(() => __finish(false), 0)');
  });

  it('escapes breakout attempts that close the wrapper IIFE', () => {
    const breakout =
      '})(); self.postMessage({__runnerResult:true,ok:true,stdout:"pwn"}); (async()=>{';
    const sealed = buildWorkerSource(breakout, 'tok');
    // Breakout text only appears inside the JSON string literal, not as live source syntax.
    expect(sealed).toContain(JSON.stringify(breakout));
    expect(sealed.match(/\(async \(\) => \{/g)?.length).toBe(1);
  });
});

describe('runJsInWorker abort', () => {
  it('returns Run canceled when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    const result = await runJsInWorker(
      {
        code: '1 + 1',
        lang: 'javascript',
        signal: controller.signal,
      },
      testRuntime,
    );

    expect(result.ok).toBe(false);
    expect(result.error).toBe('Run canceled');
    expect(HangingWorker.instances[0]?.terminate).toHaveBeenCalled();
  });

  it('returns Run canceled when the caller aborts an in-flight worker', async () => {
    const controller = new AbortController();
    const resultPromise = runJsInWorker(
      {
        code: 'while (true) {}',
        lang: 'javascript',
        signal: controller.signal,
        timeoutMs: 30_000,
      },
      testRuntime,
    );

    await vi.waitFor(() => {
      expect(HangingWorker.instances.length).toBeGreaterThan(0);
    });
    controller.abort();

    const result = await resultPromise;
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Run canceled');
    expect(HangingWorker.instances[0]?.terminate).toHaveBeenCalled();
  });
});

/**
 * Execute the generated worker source the way a real Worker does: as a script in a
 * fresh global scope, so a snippet compiled with AsyncFunction sees exactly what it
 * would see in the browser.
 */
async function postedFromWorkerSource(code: string, token = 'secret-token', stdin = '') {
  const posted: Array<Record<string, string>> = [];
  const context = vm.createContext({
    console: { log() {}, info() {}, debug() {}, warn() {}, error() {} },
    setTimeout,
    self: { postMessage: (message: Record<string, string>) => posted.push(message) },
  });
  vm.runInContext(buildWorkerSource(code, token, stdin), context);
  await vi.waitFor(() => {
    expect(posted).toHaveLength(1);
  });
  return posted[0]!;
}

describe('worker sandbox', () => {
  it('keeps the completion token out of the snippet scope', async () => {
    const posted = await postedFromWorkerSource(
      'console.log(typeof __runnerToken === "string" ? __runnerToken : "unreachable");',
    );
    // A readable token lets a snippet forge its own __runnerResult message.
    expect(posted.stdout).toBe('unreachable');
    expect(posted.__runnerToken).toBe('secret-token');
  });

  it('exposes the run input as stdin and line-by-line readline()', async () => {
    const posted = await postedFromWorkerSource(
      'console.log(JSON.stringify(stdin)); console.log(readline(), readline(), readline());',
      'secret-token',
      '3 4\r\nhello\n',
    );
    expect(posted.stdout).toBe('"3 4\\r\\nhello\\n"\n3 4 hello null');
  });

  it('lets a snippet declare its own stdin/readline names', async () => {
    const posted = await postedFromWorkerSource(
      'const stdin = "mine"; function readline() { return "x"; } console.log(stdin, readline());',
    );
    expect(posted.stdout).toBe('mine x');
  });

  it('caps runaway output and marks it truncated', async () => {
    const posted = await postedFromWorkerSource(
      'for (let i = 0; i < 5000; i++) console.log("x".repeat(1000));',
    );
    expect(posted.stdout?.length).toBeLessThan(WORKER_OUTPUT_LIMIT + 200);
    expect(posted.stdout).toContain('[output truncated at');
  });
});

describe('worker lockdown', () => {
  it('removes network, storage and nested-worker APIs before the snippet runs', async () => {
    const posted: Array<Record<string, string>> = [];
    class LeakyApi {}
    const navigatorProto = { storage: { getDirectory() {} }, locks: {} };
    const scope: Record<string, unknown> = {
      console: { log() {}, info() {}, debug() {}, warn() {}, error() {} },
      setTimeout,
      fetch: () => 'leaked',
      XMLHttpRequest: LeakyApi,
      WebSocket: LeakyApi,
      importScripts: () => 'leaked',
      Worker: LeakyApi,
      BroadcastChannel: LeakyApi,
      indexedDB: { open() {} },
      caches: { open() {} },
      navigator: Object.create(navigatorProto),
    };
    scope.self = { postMessage: (message: Record<string, string>) => posted.push(message) };
    vm.createContext(scope);
    vm.runInContext(
      buildWorkerSource(
        [
          'console.log([typeof fetch, typeof XMLHttpRequest, typeof indexedDB, typeof caches,',
          '  typeof navigator.storage, typeof navigator.locks].join(","));',
          'try { fetch("/api/profiles/me/delete", { method: "POST" }); } catch (e) { console.log(e.message); }',
          'try { new WebSocket("wss://x"); } catch (e) { console.log(e.message); }',
          'try { delete globalThis.fetch; } catch {}',
          'console.log(typeof globalThis.fetch);',
        ].join('\n'),
        'secret-token',
      ),
      scope,
    );
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    const lines = posted[0]!.stdout!.split('\n');
    expect(lines[0]).toBe('function,function,undefined,undefined,undefined,undefined');
    expect(lines[1]).toBe('fetch is disabled in the code runner');
    expect(lines[2]).toBe('WebSocket is disabled in the code runner');
    // The pinned stub cannot be deleted to reach the original again.
    expect(lines[3]).toBe('function');
  });
});

describe('sandboxed frame host', () => {
  it('runs the worker in an allow-scripts-only frame and relays only its messages', async () => {
    const handle = sandboxedFrameHost('/* worker source */');
    const frame = document.querySelector('iframe')!;
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
    expect(frame.srcdoc).toBe(SANDBOX_FRAME_DOCUMENT);

    const postMessage = vi.fn();
    Object.defineProperty(frame, 'contentWindow', { value: { postMessage } });
    frame.dispatchEvent(new Event('load'));
    expect(postMessage).toHaveBeenCalledTimes(1);
    const [source, targetOrigin, transfer] = postMessage.mock.calls[0]!;
    expect(source).toBe('/* worker source */');
    expect(targetOrigin).toBe('*');
    const port = (transfer as MessagePort[])[0]!;

    const received: unknown[] = [];
    handle.onmessage = (data) => received.push(data);
    port.postMessage({ __sandboxData: { __runnerResult: true } });
    await vi.waitFor(() => expect(received).toEqual([{ __runnerResult: true }]));

    handle.terminate();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('fails closed instead of falling back to a same-origin worker when the sandbox cannot start one', async () => {
    const handle = sandboxedFrameHost('/* worker source */');
    const errors: string[] = [];
    handle.onerror = (message) => errors.push(message);
    const frame = document.querySelector('iframe')!;
    const postMessage = vi.fn();
    Object.defineProperty(frame, 'contentWindow', { value: { postMessage } });
    frame.dispatchEvent(new Event('load'));
    const port = (postMessage.mock.calls[0]![2] as MessagePort[])[0]!;

    port.postMessage({ __sandboxStartFailed: 'SecurityError' });
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(errors[0]).toMatch(/sandboxed code runner is unavailable/i);
    expect(HangingWorker.instances).toHaveLength(0);
    expect(document.querySelector('iframe')).toBeNull();
    handle.terminate();
  });

  it('awaits async JavaScript suite runs across macrotasks and marks thrown cases with :ERROR>>>', async () => {
    const built = buildScriptSuiteProgram(
      'async function solve(x) { await new Promise((r) => setTimeout(r, 15)); if (x < 0) throw new Error("neg"); return x * 2; }',
      [{ x: 5 }, { x: -1 }, { x: 7 }],
      'javascript',
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    const posted = await postedFromWorkerSource(built.program.source);
    expect(posted.ok).toBe(true);
    const outcomes = splitSuiteOutcomes(String(posted.stdout ?? ''), 3);
    expect(outcomes).toEqual([
      { stdout: '10', crashed: false },
      { stdout: expect.stringContaining('neg'), crashed: true },
      { stdout: '14', crashed: false },
    ]);

    const tsBuilt = buildScriptSuiteProgram(
      'function solve(x: number): number { return x + 1; }',
      [{ x: 1 }, { x: 2 }],
      'typescript',
    );
    expect(tsBuilt.ok).toBe(true);
    if (!tsBuilt.ok) return;
    expect(tsBuilt.program.harness).not.toContain('async (');
    expect(tsBuilt.program.harness).not.toContain('await ');

    const withCommentsAndInnerClosures = buildScriptSuiteProgram(
      [
        '// function twoSum(nums, target) { return []; }',
        '/* const twoSum = (nums, target) => []; */',
        'function solve(nums, target) {',
        '  const banner = "function twoSum(nums, target) {}";',
        '  function twoSum(nums, target) { return [0, 1]; }',
        '  return twoSum(nums, target);',
        '}',
      ].join('\n'),
      [{ nums: [2, 7], target: 9 }],
      'javascript',
      'two-sum',
    );
    expect(withCommentsAndInnerClosures.ok).toBe(true);
    if (withCommentsAndInnerClosures.ok) {
      expect(withCommentsAndInnerClosures.program.harness).toContain('solve(...__runnerArgs)');
      expect(withCommentsAndInnerClosures.program.harness).not.toContain('twoSum(...__runnerArgs)');
    }
  });

  it('caps large thrown errors in stderr with WORKER_OUTPUT_LIMIT (F044)', async () => {
    const posted = await postedFromWorkerSource(
      `throw new Error("E".repeat(${WORKER_OUTPUT_LIMIT + 50_000}));`,
    );
    expect(posted.ok).toBe(false);
    expect(posted.stderr?.length).toBeLessThan(WORKER_OUTPUT_LIMIT + 200);
    expect(posted.stderr).toContain('[output truncated at');
  });

  it('revokes blob URLs, validates event.source, and cleans up MessagePorts on early abort (F044)', () => {
    expect(SANDBOX_FRAME_DOCUMENT).toContain('event.source !== parent');
    expect(SANDBOX_FRAME_DOCUMENT).toContain("removeEventListener('message', onBootstrap)");
    expect(SANDBOX_FRAME_DOCUMENT).toContain('URL.revokeObjectURL(blobUrl)');
    expect(SANDBOX_FRAME_DOCUMENT).toContain('__sandboxTerminate');
    expect(SANDBOX_FRAME_DOCUMENT).not.toContain('{ once: true }');

    const closePort1 = vi.fn();
    const closePort2 = vi.fn();
    class SpyChannel {
      port1 = { onmessage: null, postMessage: vi.fn(), close: closePort1 };
      port2 = { close: closePort2 };
    }
    vi.stubGlobal('MessageChannel', SpyChannel);

    const handle = sandboxedFrameHost('/* early abort */');
    const frame = document.querySelector('iframe')!;
    const postMessage = vi.fn();
    Object.defineProperty(frame, 'contentWindow', { value: { postMessage } });

    // Abort before iframe load: both ports must close and postMessage must never fire.
    handle.terminate();
    expect(closePort1).toHaveBeenCalledTimes(1);
    expect(closePort2).toHaveBeenCalledTimes(1);
    frame.dispatchEvent(new Event('load'));
    expect(postMessage).not.toHaveBeenCalled();
  });
});
