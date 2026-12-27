import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  canonicalize,
  credentialLeaf,
  hashPair,
  runCli,
  verifyCredentialOffline,
} from '../src/verify.mjs';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');

function b64url(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

test('ships the ERC-5192 soulbound LinearPadCredential Solidity contract', () => {
  const solPath = join(rootDir, 'contracts', 'LinearPadCredential.sol');
  assert.ok(existsSync(solPath));
  const src = readFileSync(solPath, 'utf8');
  assert.match(src, /contract LinearPadCredential is ERC721, Ownable, IERC5192/);
  assert.match(src, /soulbound, non-transferable/);
});

test('canonicalize sorts object keys deterministically per RFC 8785', () => {
  assert.equal(
    canonicalize({ b: 2, a: [true, null, 'x', { z: 1, c: 0 }] }),
    '{"a":[true,null,"x",{"c":0,"z":1}],"b":2}',
  );
  assert.throws(() => canonicalize({ score: 1.5 }), /non-integer/);
});

test('verifies a signed Ed25519 credential JWS and Merkle anchor offline and rejects tampering', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const rawPub = spki.subarray(spki.length - 32);
  const jwks = { keys: [{ kty: 'OKP', crv: 'Ed25519', kid: 'k-2026', x: b64url(rawPub) }] };

  const evidence = { solved: 12, course: 'algorithms' };
  const evidenceHashHex = createHash('sha256').update(canonicalize(evidence)).digest('hex');
  const header = { alg: 'EdDSA', kid: 'k-2026' };
  const payload = {
    credentialId: 'cred-1',
    evidence,
    evidenceHashHex,
    subject: { kind: 'course', id: 'algorithms', contentVersion: '1.0.0' },
    holder: { profileId: 'prof-1' },
    issuedAt: '2026-12-03T00:00:00Z',
  };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const sig = sign(null, Buffer.from(signingInput, 'ascii'), privateKey);
  const jws = `${signingInput}.${b64url(sig)}`;

  const leaf = credentialLeaf(payload.credentialId, evidenceHashHex);
  const sibling = createHash('sha256').update('sibling-leaf').digest();
  const root = hashPair(leaf, sibling);

  const ok = verifyCredentialOffline({
    jws,
    jwks,
    anchor: {
      status: 'confirmed',
      leafHex: leaf.toString('hex'),
      proofHex: [sibling.toString('hex')],
      merkleRootHex: root.toString('hex'),
    },
  });
  assert.equal(ok.evidenceHashHex, evidenceHashHex);
  assert.equal(ok.anchor.merkleRootHex, root.toString('hex'));

  // Reject tampered signature
  const tamperedJws = `${signingInput}.${b64url(Buffer.alloc(64, 1))}`;
  assert.throws(
    () => verifyCredentialOffline({ jws: tamperedJws, jwks }),
    /signature does not verify/,
  );

  // Reject wrong Merkle root
  assert.throws(
    () =>
      verifyCredentialOffline({
        jws,
        jwks,
        anchor: {
          status: 'pending',
          proofHex: [sibling.toString('hex')],
          merkleRootHex: '00'.repeat(32),
        },
      }),
    /Merkle proof/,
  );
});

test('the online CLI names an HTTP failure or a credential without a JWS', async (t) => {
  const responses = {
    'https://api.test/api/credentials/public/missing': new Response('not found', { status: 404 }),
    'https://api.test/api/credentials/public/revoked': Response.json({
      jws: '',
      status: 'revoked',
    }),
  };
  t.mock.method(
    globalThis,
    'fetch',
    async (url) => responses[url] ?? new Response('', { status: 500 }),
  );
  await assert.rejects(
    runCli(['--api', 'https://api.test', '--slug', 'missing']),
    /GET https:\/\/api\.test\/api\/credentials\/public\/missing returned HTTP 404/,
  );
  await assert.rejects(
    runCli(['--api', 'https://api.test', '--slug', 'revoked']),
    /no signed JWS \(status revoked\)/,
  );
});

test('the CLI refuses a revoked credential and a key set entry that is not Ed25519', async (t) => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const x = b64url(publicKey.export({ format: 'der', type: 'spki' }).subarray(-32));
  const evidence = { solved: 1 };
  const payload = {
    credentialId: 'cred-2',
    evidence,
    evidenceHashHex: createHash('sha256').update(canonicalize(evidence)).digest('hex'),
    subject: { kind: 'course', id: 'algorithms', contentVersion: '1' },
    holder: { profileId: 'p' },
    issuedAt: '2026-12-03T00:00:00Z',
  };
  const input = `${b64url(JSON.stringify({ alg: 'EdDSA', kid: 'k' }))}.${b64url(JSON.stringify(payload))}`;
  const jws = `${input}.${b64url(sign(null, Buffer.from(input), privateKey))}`;
  const cred = { jws, status: 'revoked', revokedAt: '2026-12-20T00:00:00Z' };
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.ok(!url.includes('test//'), url);
    return Response.json(url.includes('jwks') ? { keys: [{ kid: 'k', x }] } : cred);
  });
  await assert.rejects(
    runCli(['--api', 'https://api.test/', '--slug', 's']),
    /revoked on 2026-12-20/,
  );
  assert.throws(
    () => verifyCredentialOffline({ jws, jwks: { keys: [{ kid: 'k', kty: 'RSA' }] } }),
    /not an Ed25519 key/,
  );
});
