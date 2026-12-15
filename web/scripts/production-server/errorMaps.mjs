import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { upstreamClientHeaders } from './clientIp.mjs';
import { padApiUpstreamOrigin } from './padApiProxy.mjs';
import { hasSuspiciousProxyPath, rawRequestPath, sendText } from './http.mjs';
import { staticSecurityHeaders } from './securityHeaders.mjs';
import { runtimeEnv } from './config.mjs';

const PREFIX = '/api/admin/build-error-maps/';
const runtimeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function handleBuildErrorMaps(request, response, env = runtimeEnv(), options = {}) {
  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
  const rawPath = rawRequestPath(request.url);
  if (!pathname.startsWith(PREFIX) && !(rawPath !== null && rawPath.startsWith(PREFIX))) {
    return false;
  }
  if (hasSuspiciousProxyPath(request.url)) {
    sendText(response, 400, 'Invalid map asset.', env);
    return true;
  }
  void serve(request, response, env, pathname.slice(PREFIX.length), options).catch(() =>
    sendText(response, 503, 'Private build maps unavailable.', env),
  );
  return true;
}

async function serve(request, response, env, asset, options) {
  if (request.method !== 'GET') return sendText(response, 405, 'GET required.', env);
  if (asset !== 'manifest' && !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,179}\.js\.map$/.test(asset))
    return sendText(response, 400, 'Invalid map asset.', env);
  const upstream = padApiUpstreamOrigin(env);
  if (!upstream) return sendText(response, 503, 'Admin authorization unavailable.', env);
  const headers = { ...upstreamClientHeaders(request, env) };
  if (request.headers.cookie) headers.cookie = request.headers.cookie;
  if (request.headers.authorization) headers.authorization = request.headers.authorization;
  const authorized = await (options.fetch ?? fetch)(
    new URL('/api/admin/error-reporting/access', upstream),
    { headers, redirect: 'error', signal: AbortSignal.timeout(5000) },
  );
  await authorized.body?.cancel();
  if (authorized.status !== 204)
    return sendText(
      response,
      authorized.status === 401 ? 401 : 403,
      'Error reporting access required.',
      env,
    );
  const release =
    options.release ?? (await readFile(path.join(runtimeRoot, 'release-id'), 'utf8')).trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$/.test(release))
    return sendText(response, 503, 'Build release unavailable.', env);
  const root = options.root ?? path.join(runtimeRoot, 'private-error-maps');
  const file = asset === 'manifest' ? 'manifest.json' : asset;
  const content = await readFile(path.join(root, release, file));
  response.writeHead(200, {
    ...staticSecurityHeaders(env),
    'Content-Type': 'application/json',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(content);
}
