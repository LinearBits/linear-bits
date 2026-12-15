import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';

import { verifyCollabToken } from './auth.mjs';

// Not a credential: only these assertions ever see it.
const SECRET = 'auth-test-secret';
const DOC = 'canvas:room-1';

function mint(claims, secret = SECRET) {
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

const valid = () => ({ v: 1, sub: 'profile-1', doc: DOC, exp: Math.floor(Date.now() / 1000) + 600 });

test('accepts a token minted the way token.go mints it', () => {
  const claims = verifyCollabToken(SECRET, mint({ ...valid(), gth: 'guest-1' }), DOC);
  assert.equal(claims.sub, 'profile-1');
  assert.equal(claims.gth, 'guest-1');
});

test('carries the read-only claim token.go mints for a view-only peer', () => {
  assert.equal(verifyCollabToken(SECRET, mint({ ...valid(), ro: true }), DOC).ro, true);
  assert.equal(verifyCollabToken(SECRET, mint({ ...valid(), ro: false }), DOC).ro, false);
  // Writable tokens omit it, as do tokens minted before the claim existed.
  assert.equal(verifyCollabToken(SECRET, mint(valid()), DOC).ro, undefined);
});

test('rejects a forged signature, another document and an expired token', () => {
  assert.throws(() => verifyCollabToken(SECRET, mint(valid(), 'other-secret'), DOC), /bad signature/);
  assert.throws(() => verifyCollabToken(SECRET, mint(valid()), 'canvas:other'), /document mismatch/);
  assert.throws(() => verifyCollabToken(SECRET, mint({ ...valid(), exp: 1 }), DOC), /expired/);
  assert.throws(() => verifyCollabToken(SECRET, mint({ ...valid(), exp: 'never' }), DOC), /expired/);
  assert.throws(() => verifyCollabToken(SECRET, 'a.b.c', DOC), /malformed token/);
});

test('rejects claims whose types token.go would never mint', () => {
  for (const patch of [
    { sub: { id: 'profile-1' } },
    { sub: 7 },
    { doc: [DOC] },
    { gth: 42 },
    { v: '1' },
    { ro: 'true' },
    { ro: 1 },
    { ro: null },
  ]) {
    assert.throws(
      () => verifyCollabToken(SECRET, mint({ ...valid(), ...patch }), DOC),
      /invalid claims/,
      JSON.stringify(patch),
    );
  }
});

test('a token opens only the document name it was minted for, byte for byte', () => {
  // Hocuspocus opens and persists the name as the client sent it, so a padded
  // variant is a different document (and row) that the token never named.
  for (const variant of [` ${DOC}`, `${DOC} `, `${DOC}\n`, `\t${DOC}`]) {
    assert.throws(
      () => verifyCollabToken(SECRET, mint(valid()), variant),
      /document mismatch/,
      JSON.stringify(variant),
    );
  }
  assert.equal(verifyCollabToken(SECRET, mint(valid()), DOC).doc, DOC);
});
