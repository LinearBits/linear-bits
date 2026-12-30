/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { WORKER_OUTPUT_LIMIT, runJsInWorker, setJsWorkerRunnerForTests } from './jsWorkerRunner';
import { buildScriptSuiteProgram } from './harness/script';
import { splitSuiteOutcomes } from './harness/suiteMarkers';

let testRuntime = createTestRuntime();

beforeEach(() => {
  testRuntime = createTestRuntime();
});

afterEach(() => {
  setJsWorkerRunnerForTests(null, testRuntime);
  testRuntime.dispose();
  vi.unstubAllGlobals();
});

describe('runJsInWorker QuickJS delegation & test override', () => {
  it('routes execution through QuickJS WASM by default', async () => {
    const result = await runJsInWorker(
      {
        code: 'console.log("hi", 2 + 3);',
        lang: 'javascript',
      },
      testRuntime,
    );
    expect(result.ok).toBe(true);
    expect(result.stdout.trim()).toBe('hi 5');
    expect(result.engine).toBe('worker');
  });

  it('caps runaway output with WORKER_OUTPUT_LIMIT inside QuickJS', async () => {
    const result = await runJsInWorker(
      {
        code: 'for (let i = 0; i < 5000; i++) console.log("x".repeat(200));',
        lang: 'javascript',
      },
      testRuntime,
    );
    expect(result.stdout.length).toBeLessThanOrEqual(WORKER_OUTPUT_LIMIT + 200);
  });

  it('supports test runner overrides for abort and timeout simulation', async () => {
    const canceled = vi.fn(async (req) => ({
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: 1,
      engine: 'worker' as const,
      error: req.signal?.aborted ? 'Run canceled' : 'ok',
    }));
    setJsWorkerRunnerForTests(canceled, testRuntime);

    const controller = new AbortController();
    controller.abort();
    const res = await runJsInWorker(
      { code: '1 + 1', lang: 'javascript', signal: controller.signal },
      testRuntime,
    );
    expect(res.ok).toBe(false);
    expect(res.error).toBe('Run canceled');
    expect(canceled).toHaveBeenCalledTimes(1);
  });

  it('runs async JavaScript suite programs inside QuickJS without AsyncFunction', async () => {
    const built = buildScriptSuiteProgram(
      'async function solve(x) { if (x < 0) throw "neg"; return x * 2; }',
      [{ x: 5 }, { x: -1 }, { x: 7 }],
      'javascript',
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    const result = await runJsInWorker(
      { code: built.program.source, lang: 'javascript' },
      testRuntime,
    );
    expect(result.ok).toBe(true);
    const outcomes = splitSuiteOutcomes(result.stdout, 3);
    expect(outcomes).toEqual([
      { stdout: '10', crashed: false },
      { stdout: expect.stringContaining('neg'), crashed: true },
      { stdout: '14', crashed: false },
    ]);
  });
});
