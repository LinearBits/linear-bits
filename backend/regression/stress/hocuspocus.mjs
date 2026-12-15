/**
 * Optional Hocuspocus probe — runs when STRESS_HOCUSPOCUS_URL is set.
 * Covers authz mint + health; does not open full Yjs rooms (needs shared secret
 * + interview session fixtures). Complements arcade WS in realtime.mjs.
 */
import { assertLoopbackURL, request } from './http.mjs';

export async function runHocuspocusProbe(config) {
  const url = (process.env.STRESS_HOCUSPOCUS_URL ?? '').trim();
  if (!url) {
    return {
      skipped: true,
      reason: 'STRESS_HOCUSPOCUS_URL unset',
      healthOk: true,
      tokenOk: true,
      durationMs: 0
    };
  }

  const started = performance.now();
  let healthOk = false;
  let tokenOk = false;
  let detail = '';

  let healthBase;
  try {
    // Stress is loopback-only; normalize ws(s)/https → http for /healthz.
    const httpURL = url
      .replace(/^wss:/i, 'http:')
      .replace(/^ws:/i, 'http:')
      .replace(/^https:/i, 'http:')
      .replace(/\/$/, '');
    healthBase = assertLoopbackURL(httpURL);
  } catch (err) {
    return {
      skipped: false,
      healthOk: false,
      tokenOk: false,
      detail: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - started),
      url
    };
  }

  try {
    const health = await request({
      ...config,
      baseUrl: healthBase,
      path: '/healthz',
      method: 'GET',
      cookie: undefined
    });
    healthOk = health.status === 200 && (health.body?.ok !== false);
    if (!healthOk) detail = `health status ${health.status}`;
  } catch (err) {
    detail = err instanceof Error ? err.message : String(err);
  }

  // Mint a collab token against pad API (document may 404 — still proves path).
  const account = config.accounts?.[0];
  if (!account?.cookie) {
    tokenOk = false;
    if (!detail) detail = 'no authenticated stress account for collab token probe';
  } else {
    try {
      const mint = await request({
        ...config,
        path: '/api/collab/token',
        method: 'POST',
        cookie: account.cookie,
        body: { documentName: 'stress-probe-room-abcdefgh' }
      });
      // 200 (token) or 404 (unknown freeform) both mean the path is alive.
      tokenOk = mint.status === 200 || mint.status === 404;
      if (!tokenOk && !detail) detail = `token status ${mint.status}`;
    } catch (err) {
      if (!detail) detail = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    skipped: false,
    healthOk,
    tokenOk,
    detail,
    durationMs: Math.round(performance.now() - started),
    url
  };
}
