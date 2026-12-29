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

  it('terminates infinite loops deterministically via interrupt handler', async () => {
    const res = await runJsInQuickJs({
      code: 'while (true) {}',
      timeoutMs: 80,
    });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Timed out after 80ms/);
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
