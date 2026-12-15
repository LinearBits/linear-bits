import { describe, expect, it, vi } from 'vitest';
import {
  PISTON_DEFAULT_URL,
  PISTON_EXECUTION_LIMITS,
  javaFileName,
  parsePistonResponse,
  pistonBaseUrl,
  pistonFileName,
  runOnPiston,
} from './pistonRunner';

describe('parsePistonResponse', () => {
  it('parses a successful run', () => {
    const result = parsePistonResponse(
      { run: { stdout: 'hello\n', stderr: '', code: 0, signal: null } },
      42,
    );
    expect(result).toEqual({
      ok: true,
      stdout: 'hello\n',
      stderr: '',
      exitCode: 0,
      timeMs: 42,
      engine: 'piston',
    });
  });

  it('parses a non-zero exit as a program failure, not an infrastructure error', () => {
    const result = parsePistonResponse(
      { run: { stdout: '', stderr: 'panic: boom\n', code: 2, signal: null } },
      10,
    );
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toBe('panic: boom\n');
    expect(result.error).toBeUndefined();
  });

  it('treats a failing compile phase as the result', () => {
    const result = parsePistonResponse(
      {
        compile: { stdout: '', stderr: 'main.go:3: syntax error', code: 1 },
        run: { stdout: '', stderr: '', code: 0, signal: null },
      },
      7,
    );
    expect(result.ok).toBe(false);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('main.go:3: syntax error');
    expect(result.exitCode).toBe(1);
  });

  it('falls back to compile stdout when compile stderr is empty', () => {
    const result = parsePistonResponse(
      { compile: { stdout: 'error on stdout', stderr: '', code: 1 }, run: { code: 0 } },
      7,
    );
    expect(result.stderr).toBe('error on stdout');
  });

  it('uses the run phase when compile succeeds', () => {
    const result = parsePistonResponse(
      {
        compile: { stdout: '', stderr: '', code: 0 },
        run: { stdout: 'ok\n', stderr: '', code: 0, signal: null },
      },
      7,
    );
    expect(result.ok).toBe(true);
    expect(result.stdout).toBe('ok\n');
  });

  it('null exit code is not ok', () => {
    const result = parsePistonResponse({ run: { stdout: '', stderr: '', signal: 'SIGKILL' } }, 7);
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBeNull();
    expect(result.terminationSignal).toBe('SIGKILL');
  });

  it('preserves a compile-phase kill instead of misreporting a malformed runner response', () => {
    const result = parsePistonResponse(
      { compile: { stdout: '', stderr: '', code: null, signal: 'SIGKILL' } },
      8,
    );
    expect(result).toMatchObject({
      ok: false,
      exitCode: null,
      terminationSignal: 'SIGKILL',
      engine: 'piston',
    });
    expect(result.error).toBeUndefined();
  });

  it('returns an error result on malformed payloads', () => {
    for (const payload of [null, undefined, 'nope', 42, {}, { run: 'nope' }]) {
      const result = parsePistonResponse(payload, 5);
      expect(result.ok).toBe(false);
      expect(result.exitCode).toBeNull();
      expect(result.error).toBe('Unexpected response from run service');
      expect(result.engine).toBe('piston');
    }
  });
});

describe('javaFileName', () => {
  it('uses the public class name', () => {
    expect(javaFileName('public class Solution {\n}')).toBe('Solution.java');
  });

  it('prefers the public class over an earlier non-public one', () => {
    expect(javaFileName('class Helper {}\npublic class App {}')).toBe('App.java');
  });

  it('uses the first class name when none is public', () => {
    expect(javaFileName('final class TwoSum {\n}')).toBe('TwoSum.java');
  });

  it('defaults to Main.java when no class is declared', () => {
    expect(javaFileName('static void main() {}')).toBe('Main.java');
  });
});

describe('pistonFileName', () => {
  it('maps languages to their entry file names', () => {
    expect(pistonFileName('go')).toBe('main.go');
    expect(pistonFileName('golang')).toBe('main.go');
    expect(pistonFileName('python')).toBe('main.py');
    expect(pistonFileName('py')).toBe('main.py');
    expect(pistonFileName('typescript')).toBe('main.ts');
    expect(pistonFileName('javascript')).toBe('main.js');
  });

  it('derives the Java file name from the code', () => {
    expect(pistonFileName('java')).toBe('Main.java');
    expect(pistonFileName('java', 'public class Solution {}')).toBe('Solution.java');
  });
});

describe('pistonBaseUrl', () => {
  it('uses a configured runner or the same-origin production proxy', () => {
    const configured = import.meta.env.VITE_PISTON_URL?.trim();
    expect(pistonBaseUrl()).toBe(configured || PISTON_DEFAULT_URL);
  });

  it('ignores a third-party runner URL in production', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('PROD', true);
    vi.stubEnv('VITE_PISTON_URL', 'https://evil.example/api/v2');
    try {
      expect(pistonBaseUrl()).toBe(PISTON_DEFAULT_URL);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('runOnPiston', () => {
  it('does not execute after the token API finds a different account', async () => {
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('{}', { status: 412 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await runOnPiston({
      lang: 'go',
      code: 'package main\nfunc main() {}',
      expectedProfileId: 'acct-1',
    });

    expect(result.denied?.reason).toBe('account_changed');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      expected_profile_id: 'acct-1',
    });
  });

  it('sends bounded compile and run limits', async () => {
    vi.stubEnv('VITE_PISTON_URL', 'https://runner.example/api/v2');
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      return new Response(JSON.stringify({ run: { stdout: 'ok\n', stderr: '', code: 0 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await runOnPiston({
      lang: 'go',
      code: 'package main\nfunc main() {}',
    });

    expect(result.ok).toBe(true);
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({
      compile_timeout: PISTON_EXECUTION_LIMITS.compileTimeoutMs,
      compile_cpu_time: PISTON_EXECUTION_LIMITS.compileTimeoutMs,
      run_timeout: PISTON_EXECUTION_LIMITS.runTimeoutMs,
      run_cpu_time: PISTON_EXECUTION_LIMITS.runTimeoutMs,
      compile_memory_limit: PISTON_EXECUTION_LIMITS.compileMemoryBytes,
      run_memory_limit: PISTON_EXECUTION_LIMITS.runMemoryBytes,
    });
  });

  it('surfaces a clear proxy configuration error', async () => {
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (_input: RequestInfo | URL, _init?: RequestInit) =>
          new Response('Go runner is not configured. Set CODE_RUNNER_URL.', { status: 503 }),
      ),
    );

    const result = await runOnPiston({
      lang: 'go',
      code: 'package main\nfunc main() {}',
    });

    expect(result.error).toMatch(/HTTP 503.*CODE_RUNNER_URL/);
  });

  it('distinguishes caller cancellation from the network deadline', async () => {
    vi.stubEnv('VITE_PISTON_URL', 'https://runner.example/api/v2');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        await new Promise<void>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
            { once: true },
          );
        });
        throw new Error('unreachable');
      }),
    );
    const controller = new AbortController();
    const pending = runOnPiston({ lang: 'java', code: 'class Main {}', signal: controller.signal });

    controller.abort();

    await expect(pending).resolves.toMatchObject({ ok: false, error: 'Run canceled' });
  });

  it('reports the client network deadline when the upstream never answers', async () => {
    vi.stubEnv('VITE_PISTON_URL', 'https://runner.example/api/v2');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        await new Promise<void>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
            { once: true },
          );
        });
        throw new Error('unreachable');
      }),
    );

    await expect(
      runOnPiston({ lang: 'python', code: 'print(1)', timeoutMs: 5 }),
    ).resolves.toMatchObject({ ok: false, error: 'Timed out after 5ms' });
  });

  it('buys a run token from the API and sends it on execute', async () => {
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
    let tokenRequest: RequestInit | undefined;
    let executeRequest: RequestInit | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.endsWith('/api/learning/run-token')) {
          tokenRequest = init;
          return new Response(
            JSON.stringify({
              token: 'short-lived-token',
              expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
              cost: 1,
              balance: 999,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url === '/__runner/token') {
          throw new Error(
            'The client must not mint its own run token: that route has no session and ' +
              'so hands out free sandbox runs to anyone who can load the page.',
          );
        }
        if (url === '/__runner/api/v2/execute') {
          executeRequest = init;
          return new Response(
            JSON.stringify({ run: { stdout: 'ok\n', stderr: '', code: 0, signal: null } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    await expect(
      runOnPiston({ lang: 'go', code: 'package main\nfunc main() {}' }),
    ).resolves.toMatchObject({ ok: true, stdout: 'ok\n' });
    // `include`, not `same-origin`: the token is bought from the API, which is a
    // different origin from the hub that serves this page and the only place the
    // session cookie and the wallet exist.
    expect(tokenRequest).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(new Headers(executeRequest?.headers).get('X-Run-Token')).toBe('short-lived-token');
    const body = JSON.parse(String(tokenRequest?.body)) as { action: string; nonce: string };
    expect(body.action).toBe('run');
    // A fresh nonce per token is what lets the proxy spend it once, so one
    // purchase cannot buy five minutes of unlimited runs.
    expect(body.nonce).toMatch(/^[0-9a-f]{32}$/);
  });

  it('keeps the post-debit balance when the sandbox fails after the token was bought', async () => {
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.endsWith('/api/learning/run-token')) {
          return new Response(
            JSON.stringify({
              token: 'short-lived-token',
              expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
              cost: 1,
              balance: 999,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url === '/__runner/api/v2/execute') {
          return new Response('unavailable', { status: 502 });
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    await expect(
      runOnPiston({ lang: 'go', code: 'package main\nfunc main() {}' }),
    ).resolves.toMatchObject({
      ok: false,
      charged: { cost: 1, balance: 999 },
    });
  });

  describe('when the run-token request never answers', () => {
    // The API accepted the connection and stalls. Like a real fetch, the stub
    // gives up when its signal aborts, and rejects nothing until then.
    const stallingFetch = () => {
      const urls: string[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          urls.push(
            typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
          );
          await new Promise<void>((_resolve, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
              { once: true },
            );
          });
          throw new Error('unreachable');
        }),
      );
      return urls;
    };
    // Fails fast and legibly instead of waiting out the test timeout.
    const within = <T>(ms: number, work: Promise<T>) =>
      Promise.race([
        work,
        new Promise<never>((_resolve, reject) =>
          setTimeout(() => reject(new Error(`still pending after ${ms}ms`)), ms),
        ),
      ]);

    it('ends the run at its own deadline with the outage, not an endless spinner', async () => {
      vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
      const urls = stallingFetch();

      const result = await within(
        500,
        runOnPiston({ lang: 'python', code: 'print(1)', timeoutMs: 20 }),
      );

      expect(result).toMatchObject({ ok: false, denied: { reason: 'unavailable' } });
      expect(result.error).toMatch(/run service/i);
      // Only the token request went out: no time was left to start the execution.
      expect(urls).toHaveLength(1);
      expect(urls[0]).toContain('/api/learning/run-token');
    });

    it('still reports a cancellation as a cancellation', async () => {
      vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
      stallingFetch();
      const controller = new AbortController();

      const pending = runOnPiston({ lang: 'python', code: 'print(1)', signal: controller.signal });
      controller.abort();

      await expect(within(500, pending)).resolves.toMatchObject({
        ok: false,
        error: 'Run canceled',
      });
    });
  });
});
