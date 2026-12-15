import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import {
  RUNNER_ROUTE,
  RUNNER_STATUS_ROUTE,
  RUNNER_TOKEN_ROUTE,
  codeRunnerConfigStatus,
  createCodeRunnerHandler,
  createRunnerTokenHandler,
} from './productionServer.mjs';

export type RunnerEnv = Record<string, string | undefined>;

const PISTON_STATE_KEYS = [
  'CODE_RUNNER_URL',
  'CODE_RUNNER_AUTH_TOKEN',
  'CODE_RUNNER_MAX_CONCURRENT',
  'RUNNER_SESSION_SECRET',
] as const;

/**
 * Read CODE_RUNNER_* from `.local/piston-linode/state.env` (written by
 * `make piston-linode-deploy`) so local Vite and Railway share one source of truth.
 */
export function loadPistonLinodeState(repoRoot: string): RunnerEnv {
  if (process.env.LINEAR_LEARN_SKIP_LOCAL_RUNNER_STATE === '1') return {};
  const statePath = path.join(repoRoot, '.local', 'piston-linode', 'state.env');
  let state;
  try {
    state = lstatSync(statePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
  if (!state.isFile() || state.isSymbolicLink()) {
    throw new Error('Runner state must be a regular non-symlink file.');
  }
  if ((state.mode & 0o077) !== 0) {
    throw new Error('Runner state must not be accessible by group or other users.');
  }

  const out: RunnerEnv = {};
  for (const line of readFileSync(statePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!(PISTON_STATE_KEYS as readonly string[]).includes(key)) continue;
    const value = trimmed.slice(eq + 1).trim();
    if (value) out[key] = value;
  }
  return out;
}

/** True when Vite should proxy /__runner to CODE_RUNNER_URL (not the macOS sandbox). */
export function shouldEnableCodeRunnerProxy(env: RunnerEnv): boolean {
  const localSandbox = env.VITE_LOCAL_CODE_RUNNER === '1' || env.VITE_LOCAL_CODE_RUNNER === 'true';
  return !localSandbox && Boolean(env.CODE_RUNNER_URL?.trim());
}

function sendStatus(response: ServerResponse, status: ReturnType<typeof codeRunnerConfigStatus>) {
  response.writeHead(status.configured ? 200 : 503, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Runner-Status': status.status,
  });
  response.end(
    JSON.stringify({
      configured: status.configured,
      status: status.status,
      hasAuthToken: status.hasAuthToken,
      hasSessionSecret: status.hasSessionSecret,
      detail: status.configured ? 'Code runner is configured.' : status.detail,
    }),
  );
}

/**
 * Expose runner readiness for either development backend and proxy execution
 * when CODE_RUNNER_URL is configured.
 */
export function codeRunnerProxyPlugin(env: RunnerEnv, mode?: 'local' | 'proxy'): Plugin {
  return {
    name: 'linear-learn-code-runner-proxy',
    apply: 'serve',
    configureServer(server) {
      if (!mode) return;

      const localAvailable = process.platform === 'darwin' && existsSync('/usr/bin/sandbox-exec');
      const status =
        mode === 'proxy'
          ? codeRunnerConfigStatus(env)
          : {
              configured: localAvailable,
              status: localAvailable ? 'ok' : 'local-sandbox-unavailable',
              detail: 'The local runner requires macOS sandbox-exec.',
              hasAuthToken: false,
              hasSessionSecret: false,
            };

      server.middlewares.use(
        RUNNER_STATUS_ROUTE,
        (request: IncomingMessage, response: ServerResponse) => {
          if (request.method !== 'GET' && request.method !== 'HEAD') {
            response.statusCode = 405;
            response.setHeader('Allow', 'GET, HEAD');
            response.end('Method not allowed.');
            return;
          }
          sendStatus(response, status);
        },
      );

      if (mode === 'local') return;

      const handleExecute = createCodeRunnerHandler({ env });
      const handleToken = createRunnerTokenHandler({ env });
      if (!status.configured) {
        console.warn(
          `[runner] code runner disabled (${status.status}): ${status.detail} ` +
            `Requests to ${RUNNER_ROUTE} will answer 503; check ${RUNNER_STATUS_ROUTE}.`,
        );
      } else {
        // Never log the upstream host — same privacy posture as productionServer.
        console.info(
          `[runner] proxying ${RUNNER_ROUTE} (CODE_RUNNER_URL configured` +
            `${status.hasAuthToken ? ', auth token set' : ''})`,
        );
      }

      server.middlewares.use(
        RUNNER_TOKEN_ROUTE,
        (request: IncomingMessage, response: ServerResponse) => {
          handleToken(request, response);
        },
      );

      server.middlewares.use(RUNNER_ROUTE, (request: IncomingMessage, response: ServerResponse) => {
        void handleExecute(request, response);
      });
    },
  };
}
