import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolvePrivateRepoRoot } from './private-repo.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const localProofPath = join(repoRoot, 'scripts/assets-remote-proof.mjs');
const privateRoot = resolvePrivateRepoRoot(repoRoot);
const privateProofPath = privateRoot
  ? join(privateRoot, 'linear-bits/scripts/assets-remote-proof.mjs')
  : null;

const resolvedProofPath = existsSync(localProofPath)
  ? localProofPath
  : privateProofPath && existsSync(privateProofPath)
    ? privateProofPath
    : null;

export const remoteProof = resolvedProofPath
  ? await import(pathToFileURL(resolvedProofPath).href)
  : null;

export function requireCloudflareAccount(env = process.env) {
  if (!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID || '')) {
    throw new Error('Set CLOUDFLARE_ACCOUNT_ID to the 32-character target account ID.');
  }
}

export function catalogProofBase(env = process.env, { allowUpstream = false } = {}) {
  const raw = env.ASSETS_PROOF_BASE?.trim() || (allowUpstream && env.CATALOG_UPSTREAM?.trim());
  if (!raw) {
    throw new Error(
      `Set ASSETS_PROOF_BASE${allowUpstream ? ' or CATALOG_UPSTREAM' : ''} to the catalog Worker origin.`,
    );
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('ASSETS_PROOF_BASE is not a URL. Check the catalog Worker origin.');
  }
  const host = url.hostname.replace(/\.$/, '');
  if (['linearbits.com', 'www.linearbits.com', 'assets.linearbits.com'].includes(host)) {
    throw new Error(
      `ASSETS_PROOF_BASE must not be https://${host}. Use the catalog Worker origin.`,
    );
  }
  const local =
    url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || url.href !== `${url.origin}/`) {
    throw new Error('Catalog proof requires a bare HTTPS origin or a local HTTP origin.');
  }
  return url.origin;
}

export function catalogR2Object(key, env = process.env) {
  if (remoteProof?.catalogR2Object) return remoteProof.catalogR2Object(key, env);
  const bucket = env.ASSETS_R2_BUCKET?.trim() || 'linearbits-assets';
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw new Error('ASSETS_R2_BUCKET must be an R2 bucket name.');
  }
  return `${bucket}/${key.startsWith('catalog/') ? key : `catalog/${key}`}`;
}

export function verifyRemoteBytes(bytes, entry) {
  if (remoteProof?.verifyRemoteBytes) return remoteProof.verifyRemoteBytes(bytes, entry);
  if (!entry || typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(entry.sha256)) {
    return { ok: false, error: 'manifest sha256 is missing or invalid' };
  }
  if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0) {
    return { ok: false, error: 'manifest byte count is missing or invalid' };
  }
  if (bytes.length !== entry.bytes) {
    return { ok: false, error: `byte mismatch: expected ${entry.bytes}, got ${bytes.length}` };
  }
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== entry.sha256.toLowerCase()) {
    return { ok: false, error: `sha256 mismatch: expected ${entry.sha256}, got ${actual}` };
  }
  return { ok: true, bytes: bytes.length, sha256: actual };
}

export function requireRemoteProof() {
  if (!remoteProof) {
    throw new Error(
      'Remote catalog proof module is unavailable (expected ../linear-private/linear-bits/scripts/assets-remote-proof.mjs).',
    );
  }
  return remoteProof;
}
