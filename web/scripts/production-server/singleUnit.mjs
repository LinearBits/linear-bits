/**
 * Single-unit supervisor helpers: when SINGLE_UNIT=true, productionServer.mjs
 * acts as the sole container entrypoint owning $PORT and supervising static
 * files (`serve`) alongside the loopback Go `server` (plus embedded ERP +
 * Hocuspocus). Handles port arbitration, intra-container key coordination,
 * child process shutdown, and live upstream readiness probes.
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { resolve } from 'node:path';
import {
  boundedInteger,
  isSingleUnitMode,
  missingSingleUnitSecrets,
  productionDeploy,
  runtimeEnv,
} from './config.mjs';

export {
  SINGLE_UNIT_REQUIRED_SECRETS,
  SINGLE_UNIT_RUN_ATTESTATION_SECRETS,
  isSingleUnitMode,
  missingSingleUnitSecrets,
  productionDeploy as singleUnitSecretsRequired,
} from './config.mjs';

function ed25519KeyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const pkcs8 = privateKey.export({ type: 'pkcs8', format: 'der' });
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  // Node exports canonical 16-byte PKCS8 header + 32-byte seed and 12-byte SPKI header + 32-byte key.
  return {
    seedBase64: pkcs8.subarray(16).toString('base64'),
    pubBase64: spki.subarray(12).toString('base64'),
  };
}

function rsaKeyPairPem() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

function pickBackendPort(env, publicPort, staticPort) {
  let port = boundedInteger(env.BACKEND_PORT ?? env.GAMESERVER_PORT, 8070, 1, 65_535);
  while (port === publicPort || port === staticPort) {
    port = port >= 65_535 ? 1025 : port + 1;
  }
  return port;
}

/**
 * Derive a cohesive runtime environment for single-unit mode. Any
 * operator-supplied secret or keypair is preserved untouched. In production a
 * missing secret throws (naming the variables only) before any child process
 * starts; local and preview runs still get ephemeral ones.
 */
export function prepareSingleUnitEnv(env = runtimeEnv()) {
  if (!isSingleUnitMode(env)) return env;

  const production = productionDeploy(env);
  if (production) {
    const missing = missingSingleUnitSecrets(env);
    if (missing.length > 0) {
      throw new Error(
        `[single-unit] Refusing to start in production without persistent secrets: ${missing.join(', ')}. ` +
          'Set each one on the service; a generated value would change on every restart ' +
          'and strand encrypted rows and sessions. See docs/DEPLOYMENT.md.',
      );
    }
  }

  const next = { ...env };
  const publicPort = boundedInteger(next.PORT, 4455, 1, 65_535);
  const staticPort = boundedInteger(next.STATIC_PORT, 4456, 1, 65_535);
  const backendPort = pickBackendPort(next, publicPort, staticPort);
  next.BACKEND_PORT = String(backendPort);

  if (!String(next.PAD_API_UPSTREAM ?? '').trim()) {
    next.PAD_API_UPSTREAM = `http://127.0.0.1:${backendPort}`;
  }
  if (!String(next.TRUST_PROXY_HEADERS ?? '').trim()) {
    // Production trusts forwarded addresses only when the operator says so.
    next.TRUST_PROXY_HEADERS = production ? 'false' : 'true';
  }
  if (!String(next.ALLOWED_ORIGINS ?? '').trim()) {
    const origins = [`http://localhost:${publicPort}`, `http://127.0.0.1:${publicPort}`];
    const canonical = String(next.PUBLIC_CANONICAL_ORIGIN ?? '').trim();
    if (/^https?:\/\//i.test(canonical)) origins.unshift(canonical.replace(/\/+$/, ''));
    next.ALLOWED_ORIGINS = [...new Set(origins)].join(',');
  }

  const generated = [];
  const ensureSecret = (key, valueFn) => {
    if (!String(next[key] ?? '').trim()) {
      next[key] = valueFn();
      generated.push(key);
    }
  };

  ensureSecret('EDGE_PROXY_SECRET', () => randomBytes(32).toString('base64'));
  ensureSecret('RUNNER_SESSION_SECRET', () => randomBytes(32).toString('base64'));
  ensureSecret('HOCUSPOCUS_AUTH_SECRET', () => randomBytes(32).toString('base64'));
  ensureSecret('SECRETS_ENCRYPTION_KEY', () => randomBytes(32).toString('base64'));
  ensureSecret('CREDENTIAL_SIGNING_KEY', () => randomBytes(32).toString('base64'));
  ensureSecret('APP_ENCRYPTION_KEY', () => randomBytes(32).toString('hex'));
  ensureSecret('JWT_SECRET', () => randomBytes(48).toString('hex'));
  if (!production) ensureSecret('METRICS_BEARER_TOKEN', () => randomBytes(24).toString('hex'));

  if (!String(next.JWT_PRIVATE_KEY ?? '').trim() && !String(next.JWT_PUBLIC_KEY ?? '').trim()) {
    const { privateKey, publicKey } = rsaKeyPairPem();
    next.JWT_PRIVATE_KEY = privateKey;
    next.JWT_PUBLIC_KEY = publicKey;
    generated.push('JWT_PRIVATE_KEY', 'JWT_PUBLIC_KEY');
  }

  // Run attestation v2 requires two independent Ed25519 pairs: challenge (API -> Judge)
  // and result (Judge -> API). Coordinate matching pairs when not explicitly configured.
  const hasAnyChallenge =
    Boolean(String(next.RUN_CHALLENGE_SIGNING_KEY ?? '').trim()) ||
    Boolean(String(next.RUN_CHALLENGE_VERIFY_KEYS ?? '').trim());
  if (!hasAnyChallenge) {
    const challenge = ed25519KeyPair();
    const kid = String(next.RUN_CHALLENGE_SIGNING_KID ?? '').trim() || 'single-unit-chal-1';
    next.RUN_CHALLENGE_SIGNING_KID = kid;
    next.RUN_CHALLENGE_SIGNING_KEY = challenge.seedBase64;
    next.RUN_CHALLENGE_VERIFY_KEYS = `${kid}:${challenge.pubBase64}`;
    generated.push('RUN_CHALLENGE_*');
  }

  const hasAnyResult =
    Boolean(String(next.RUN_RESULT_SIGNING_KEY ?? '').trim()) ||
    Boolean(String(next.RUN_RESULT_VERIFY_KEYS ?? '').trim());
  if (!hasAnyResult) {
    const result = ed25519KeyPair();
    const kid = String(next.RUN_RESULT_SIGNING_KID ?? '').trim() || 'single-unit-res-1';
    next.RUN_RESULT_SIGNING_KID = kid;
    next.RUN_RESULT_SIGNING_KEY = result.seedBase64;
    next.RUN_RESULT_VERIFY_KEYS = `${kid}:${result.pubBase64}`;
    generated.push('RUN_RESULT_*');
  }

  if (generated.length > 0 && !next.__SINGLE_UNIT_LOGGED) {
    next.__SINGLE_UNIT_LOGGED = '1';
    console.warn(
      `[single-unit] Auto-coordinated ephemeral keys for intra-container IPC (${generated.join(', ')}). ` +
        'Set explicit persistent values in production so credentials and encrypted rows survive container restarts.',
    );
  }
  return next;
}

export function findServerBinary(env = runtimeEnv()) {
  const configured = String(env.BACKEND_BIN ?? env.SERVER_BIN ?? env.GAMESERVER_BIN ?? '').trim();
  if (configured) return configured;
  for (const candidate of [
    '/app/bin/server',
    resolve(process.cwd(), 'bin/server'),
    resolve(process.cwd(), '../backend/server'),
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function probePadApiReadyz(upstreamOrigin, callback) {
  if (!upstreamOrigin) {
    callback(false);
    return;
  }
  let settled = false;
  const finish = (ok) => {
    if (settled) return;
    settled = true;
    callback(ok);
  };
  const fn = upstreamOrigin.protocol === 'https:' ? httpsRequest : httpRequest;
  const req = fn(
    {
      protocol: upstreamOrigin.protocol,
      hostname: upstreamOrigin.hostname,
      port: upstreamOrigin.port || (upstreamOrigin.protocol === 'https:' ? 443 : 80),
      path: '/readyz',
      method: 'GET',
      timeout: 2_000,
    },
    (res) => {
      res.resume();
      finish(res.statusCode === 200);
    },
  );
  req.once('timeout', () => {
    req.destroy();
    finish(false);
  });
  req.once('error', () => finish(false));
  req.end();
}
