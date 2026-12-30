import { describe, expect, it } from 'vitest';
import { runJsInQuickJs } from './quickJsRunner';

describe('runJsInQuickJs (MIT WASM sandbox)', () => {
  it('executes JavaScript with console capture and stdin/readline', async () => {
    const res = await runJsInQuickJs({
      code: `
        const a = Number(readline());
        const b = Number(readline());
        console.log('sum:', a + b);
        console.log({ ok: true });
        console.error('warn-line');
      `,
      stdin: '17\n25\n',
    });
    expect(res.ok).toBe(true);
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toBe('sum: 42\n{"ok":true}');
    expect(res.stderr).toBe('warn-line');
  });

  it('has zero access to host globals (fetch, process, indexedDB, Worker)', async () => {
    const res = await runJsInQuickJs({
      code: `
        console.log(typeof fetch, typeof process, typeof indexedDB, typeof Worker);
      `,
    });
    expect(res.ok).toBe(true);
    expect(res.stdout).toBe('undefined undefined undefined undefined');
  });

  it('supports async/await and setTimeout/clearTimeout timers deterministically', async () => {
    const res = await runJsInQuickJs({
      code: `
        const cancelled = setTimeout(() => console.log('never'), 5);
        clearTimeout(cancelled);
        await new Promise((resolve) => setTimeout(resolve, 10));
        console.log('awaited');
        setTimeout((label) => console.log('trailing', label), 5, 'ok');
      `,
      timeoutMs: 2000,
    });
    expect(res.ok).toBe(true);
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toBe('awaited\ntrailing ok');
  });

  it('captures rejected async promises without crashing', async () => {
    const res = await runJsInQuickJs({
      code: `
        await Promise.resolve();
        throw new Error('async-boom');
      `,
    });
    expect(res.ok).toBe(false);
    expect(res.exitCode).toBe(1);
    expect(res.stderr).toContain('async-boom');
  });

  it('prevents wrapper breakout from accessing host globals or forging exit status', async () => {
    const breakout = '})(); throw new Error("escaped"); (async()=>{';
    const res = await runJsInQuickJs({ code: breakout });
    expect(res.ok).toBe(false);
    expect(res.exitCode).toBe(1);
    expect(res.stderr).toContain('escaped');

    const probe = await runJsInQuickJs({
      code: '})(); console.log(typeof __runnerResult, typeof postMessage); (async()=>{',
    });
    expect(probe.ok).toBe(true);
    expect(probe.stdout).toBe('undefined undefined');
  });

  it('executes async buildScriptSuiteProgram output end-to-end via runJsInWorker', async () => {
    const { buildScriptSuiteProgram } = await import('./harness/script');
    const { runJsInWorker } = await import('./jsWorkerRunner');
    const compiled = buildScriptSuiteProgram(
      'async function solve(x) { await new Promise((r) => setTimeout(r, 5)); return x * 2; }',
      [3, 7],
      'javascript',
    );
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    const res = await runJsInWorker({ code: compiled.program.source, timeoutMs: 2000 });
    expect(res.ok).toBe(true);
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toContain('6');
    expect(res.stdout).toContain('14');
  });

  it('terminates infinite loops deterministically via interrupt handler', async () => {
    const res = await runJsInQuickJs({
      code: 'while (true) {}',
      timeoutMs: 80,
    });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Timed out after 80ms/);
  });

  it('aborts pending timers promptly when AbortSignal fires', async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15);
    try {
      const res = await runJsInQuickJs({
        code: 'await new Promise((resolve) => setTimeout(resolve, 5000));',
        timeoutMs: 5000,
        signal: controller.signal,
      });
      expect(res.ok).toBe(false);
      expect(res.error).toBe('Run canceled');
    } finally {
      clearTimeout(timer);
    }
  });

  it('honors an already-aborted AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();
    const res = await runJsInQuickJs({
      code: 'console.log("should-not-run")',
      signal: controller.signal,
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe('Run canceled');
    expect(res.stdout).toBe('');
  });

  it('captures runtime errors cleanly without rejecting', async () => {
    const res = await runJsInQuickJs({
      code: 'throw new Error("boom");',
    });
    expect(res.ok).toBe(false);
    expect(res.exitCode).toBe(1);
    expect(res.stderr).toContain('boom');
  });
});
