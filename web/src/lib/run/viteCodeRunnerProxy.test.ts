import {
  chmodSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViteDevServer } from 'vite';
import {
  codeRunnerProxyPlugin,
  loadPistonLinodeState,
  shouldEnableCodeRunnerProxy,
} from '../../../scripts/viteCodeRunnerProxy.mts';

type Middleware = (request: IncomingMessage, response: ServerResponse, next?: () => void) => void;

const servers: ReturnType<typeof createServer>[] = [];
const tempRoots: string[] = [];

async function listen(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
): Promise<string> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function mountRunnerPlugin(
  env: Record<string, string | undefined>,
  mode: 'local' | 'proxy' = 'proxy',
): Promise<string> {
  const routes = new Map<string, Middleware>();
  const plugin = codeRunnerProxyPlugin(env, mode);
  const configureServer = plugin.configureServer;
  if (typeof configureServer !== 'function') throw new Error('Runner plugin has no server hook.');
  configureServer.call(
    {} as never,
    {
      middlewares: {
        use(route: string, handler: Middleware) {
          routes.set(route, handler);
        },
      },
    } as unknown as ViteDevServer,
  );

  return listen((request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    const handler = routes.get(pathname);
    if (!handler) {
      response.statusCode = 404;
      response.end('Not found.');
      return;
    }
    handler(request, response, () => {
      response.statusCode = 404;
      response.end('Not found.');
    });
  });
}

function writeRunnerState(lines: string[]): string {
  const root = mkdtempSync(path.join(tmpdir(), 'linear-pad-runner-state-'));
  tempRoots.push(root);
  const stateDir = path.join(root, '.local', 'piston-linode');
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(path.join(stateDir, 'state.env'), `${lines.join('\n')}\n`, { mode: 0o600 });
  return root;
}

beforeEach(() => {
  vi.stubEnv('LINEAR_LEARN_SKIP_LOCAL_RUNNER_STATE', undefined);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  for (const root of tempRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('Vite code runner proxy', () => {
  it('ignores a populated state file when the audit disables local runner state', () => {
    const root = writeRunnerState(['RUNNER_SESSION_SECRET=local-session-secret']);
    vi.stubEnv('LINEAR_LEARN_SKIP_LOCAL_RUNNER_STATE', '1');
    expect(loadPistonLinodeState(root)).toEqual({});
  });

  it('returns no state when the protected file is missing', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'linear-pad-runner-state-'));
    tempRoots.push(root);
    expect(loadPistonLinodeState(root)).toEqual({});
  });

  it('loads the protected session secret and only runner-owned state keys', () => {
    const root = writeRunnerState([
      'CODE_RUNNER_URL=https://runner.example/api/v2',
      'CODE_RUNNER_AUTH_TOKEN=upstream-secret',
      'CODE_RUNNER_MAX_CONCURRENT=4',
      'RUNNER_SESSION_SECRET=local-session-secret',
      'RAILWAY_TOKEN=must-not-load',
    ]);

    expect(loadPistonLinodeState(root)).toEqual({
      CODE_RUNNER_URL: 'https://runner.example/api/v2',
      CODE_RUNNER_AUTH_TOKEN: 'upstream-secret',
      CODE_RUNNER_MAX_CONCURRENT: '4',
      RUNNER_SESSION_SECRET: 'local-session-secret',
    });
  });

  it('rejects permissive and symlinked protected runner state', () => {
    const permissiveRoot = writeRunnerState(['RUNNER_SESSION_SECRET=must-not-leak']);
    chmodSync(path.join(permissiveRoot, '.local', 'piston-linode', 'state.env'), 0o640);
    expect(() => loadPistonLinodeState(permissiveRoot)).toThrow(/group or other users/);

    const symlinkRoot = mkdtempSync(path.join(tmpdir(), 'linear-pad-runner-state-'));
    tempRoots.push(symlinkRoot);
    const stateDir = path.join(symlinkRoot, '.local', 'piston-linode');
    mkdirSync(stateDir, { recursive: true });
    const target = path.join(symlinkRoot, 'state-target.env');
    writeFileSync(target, 'RUNNER_SESSION_SECRET=must-not-leak\n', { mode: 0o600 });
    symlinkSync(target, path.join(stateDir, 'state.env'));
    expect(() => loadPistonLinodeState(symlinkRoot)).toThrow(/non-symlink/);
  });

  it('only enables the remote proxy when a URL is present and the local sandbox is off', () => {
    expect(shouldEnableCodeRunnerProxy({ CODE_RUNNER_URL: 'https://runner.example/api/v2' })).toBe(
      true,
    );
    expect(
      shouldEnableCodeRunnerProxy({
        CODE_RUNNER_URL: 'https://runner.example/api/v2',
        VITE_LOCAL_CODE_RUNNER: 'true',
      }),
    ).toBe(false);
    expect(shouldEnableCodeRunnerProxy({})).toBe(false);
    expect(shouldEnableCodeRunnerProxy({ CODE_RUNNER_URL: '   ' })).toBe(false);
  });

  it('reports local sandbox readiness without mounting the remote proxy', async () => {
    const appUrl = await mountRunnerPlugin({}, 'local');
    const available = process.platform === 'darwin' && existsSync('/usr/bin/sandbox-exec');

    const status = await fetch(`${appUrl}/__runner/status`);
    expect(status.status).toBe(available ? 200 : 503);
    expect(status.headers.get('Cache-Control')).toBe('no-store');
    expect(await status.json()).toMatchObject({
      configured: available,
      status: available ? 'ok' : 'local-sandbox-unavailable',
    });
    const head = await fetch(`${appUrl}/__runner/status`, { method: 'HEAD' });
    expect(head.status).toBe(status.status);
    expect(await head.text()).toBe('');
    const post = await fetch(`${appUrl}/__runner/status`, { method: 'POST' });
    expect(post.status).toBe(405);
    expect(post.headers.get('Allow')).toBe('GET, HEAD');
    expect((await fetch(`${appUrl}/__runner/token`, { method: 'POST' })).status).toBe(404);
    expect((await fetch(`${appUrl}/__runner/api/v2/execute`, { method: 'POST' })).status).toBe(404);
  });

  it('will not mint a run token unless an operator explicitly asks it to', async () => {
    // This server has no session cookie — it serves static files from a
    // different origin than the API — so it cannot tell one viewer from
    // another. A mint here is an unauthenticated endpoint handing out free
    // sandbox runs to anyone who can load the page, which is the entire meter.
    // Tokens come from POST /api/learning/run-token instead.
    const appUrl = await mountRunnerPlugin({
      CODE_RUNNER_URL: 'http://127.0.0.1:1/api/v2',
      CODE_RUNNER_AUTH_TOKEN: 'upstream-secret',
      RUNNER_SESSION_SECRET: 'local-session-secret',
    });

    const tokenResponse = await fetch(`${appUrl}/__runner/token`, {
      method: 'POST',
      headers: { Origin: appUrl, 'Sec-Fetch-Site': 'same-origin' },
    });
    // 410, not 404: a stale client that still knows this route should learn it
    // is gone rather than retry it as a transient miss.
    expect(tokenResponse.status).toBe(410);
    await expect(tokenResponse.text()).resolves.toMatch(/issued by the API/i);
  });

  it('reports a missing session secret and refuses to mint a token', async () => {
    const appUrl = await mountRunnerPlugin({
      CODE_RUNNER_URL: 'http://127.0.0.1:1/api/v2',
      CODE_RUNNER_AUTH_TOKEN: 'upstream-secret',
      // Local minting is off by default now — see the test below — so this has
      // to opt in to reach the secret check it is about.
      RUNNER_LOCAL_TOKEN_MINT: 'true',
    });

    const statusResponse = await fetch(`${appUrl}/__runner/status`);
    expect(statusResponse.status).toBe(503);
    await expect(statusResponse.json()).resolves.toMatchObject({
      configured: false,
      status: 'missing-session-secret',
      hasSessionSecret: false,
    });

    const tokenResponse = await fetch(`${appUrl}/__runner/token`, {
      method: 'POST',
      headers: { Origin: appUrl, 'Sec-Fetch-Site': 'same-origin' },
    });
    expect(tokenResponse.status).toBe(503);
    await expect(tokenResponse.text()).resolves.toBe('Run tokens are not configured.');
  });

  it('mints a token and uses it for an authenticated execute through loaded state', async () => {
    let upstreamAuthorization = '';
    let upstreamPayload: unknown;
    const upstreamUrl = await listen((request, response) => {
      void (async () => {
        upstreamAuthorization = String(request.headers.authorization ?? '');
        let body = '';
        for await (const chunk of request) body += String(chunk);
        upstreamPayload = JSON.parse(body);
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ run: { stdout: 'ok\n', stderr: '', code: 0 } }));
      })();
    });
    const root = writeRunnerState([
      `CODE_RUNNER_URL=${upstreamUrl}/api/v2`,
      'CODE_RUNNER_AUTH_TOKEN=upstream-secret',
      'RUNNER_SESSION_SECRET=local-session-secret',
    ]);
    // A developer running a real sandbox locally has no API in front of it to
    // buy tokens from, which is the one case the local mint still exists for.
    const appUrl = await mountRunnerPlugin({
      ...loadPistonLinodeState(root),
      RUNNER_LOCAL_TOKEN_MINT: 'true',
    });
    const sameOriginHeaders = {
      'Content-Type': 'application/json',
      Origin: appUrl,
      'Sec-Fetch-Site': 'same-origin',
    };

    const statusResponse = await fetch(`${appUrl}/__runner/status`);
    expect(statusResponse.status).toBe(200);
    await expect(statusResponse.json()).resolves.toMatchObject({
      configured: true,
      status: 'ok',
      hasAuthToken: true,
      hasSessionSecret: true,
    });

    const unauthorizedResponse = await fetch(`${appUrl}/__runner/api/v2/execute`, {
      method: 'POST',
      headers: sameOriginHeaders,
      body: JSON.stringify({ language: 'go', files: [{ content: 'package main' }] }),
    });
    expect(unauthorizedResponse.status).toBe(401);

    const tokenResponse = await fetch(`${appUrl}/__runner/token`, {
      method: 'POST',
      headers: { Origin: appUrl, 'Sec-Fetch-Site': 'same-origin' },
    });
    expect(tokenResponse.status).toBe(200);
    expect(tokenResponse.headers.get('cache-control')).toBe('no-store');
    const tokenPayload = (await tokenResponse.json()) as { token: string; expiresAt: string };
    expect(tokenPayload.token).toBeTruthy();
    expect(Date.parse(tokenPayload.expiresAt)).toBeGreaterThan(Date.now());

    const executeResponse = await fetch(`${appUrl}/__runner/api/v2/execute`, {
      method: 'POST',
      headers: { ...sameOriginHeaders, 'X-Run-Token': tokenPayload.token },
      body: JSON.stringify({
        language: 'go',
        version: '*',
        files: [{ name: 'main.go', content: 'package main\nfunc main() {}' }],
        stdin: '',
      }),
    });
    expect(executeResponse.status).toBe(200);
    await expect(executeResponse.json()).resolves.toMatchObject({ run: { stdout: 'ok\n' } });
    expect(upstreamAuthorization).toBe('Bearer upstream-secret');
    expect(upstreamPayload).toMatchObject({
      language: 'go',
      files: [{ name: 'main.go', content: 'package main\nfunc main() {}' }],
    });
  });
});
