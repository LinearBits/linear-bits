/**
 * HMAC collab token verify — shared shape with pad API internal/collab/token.go.
 * Token format: base64url(JSON claims) + "." + base64url(HMAC-SHA256)
 *
 * Claims: `v` (1), `sub` (profile id), `doc` (document name), `exp` (unix
 * seconds), optional `gth` (guest invite hash, for the live re-check) and
 * optional `ro` (true: open the connection read-only — a spectator, or a
 * non-host on a locked board) and optional `deny` (root types of the document
 * the holder may not write; see policy.mjs updateWritesRoots). The relay's
 * re-check replaces both with the pad API's current answer.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * @param {string} secret
 * @param {string} token
 * @param {string} documentName
 * @returns {{ sub: string, doc: string, exp: number, v: number, gth?: string, ro?: boolean, deny?: string[] }}
 */
export function verifyCollabToken(secret, token, documentName) {
  const trimmedSecret = String(secret ?? '').trim();
  const trimmedToken = String(token ?? '').trim();
  const doc = String(documentName ?? '').trim();
  if (!trimmedSecret) throw new Error('secret unset');
  if (!trimmedToken || !doc) throw new Error('missing token or document');
  const parts = trimmedToken.split('.');
  if (parts.length !== 2) throw new Error('malformed token');
  const [body, sig] = parts;
  const expected = createHmac('sha256', trimmedSecret).update(body).digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error('bad signature');
  let claims;
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw new Error('malformed claims');
  }
  // Types as token.go mints them. A non-string sub (an object, a number) became
  // the connection's user id and the live re-check's key, and a non-string gth
  // was forwarded to the pad API as-is. `ro` is a boolean or absent: a "false"
  // string read as truthy somewhere would be the same kind of confusion.
  if (
    claims?.v !== 1 ||
    typeof claims.sub !== 'string' ||
    !claims.sub ||
    typeof claims.doc !== 'string' ||
    !claims.doc ||
    (claims.gth !== undefined && typeof claims.gth !== 'string') ||
    (claims.ro !== undefined && typeof claims.ro !== 'boolean') ||
    (claims.deny !== undefined &&
      (!Array.isArray(claims.deny) || !claims.deny.every((root) => typeof root === 'string')))
  ) {
    throw new Error('invalid claims');
  }
  // A missing or non-numeric exp made the comparison NaN-false: a token that never expires.
  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || Math.floor(Date.now() / 1000) > claims.exp) {
    throw new Error('expired');
  }
  // Compared with the name exactly as the client sent it: Hocuspocus opens (and
  // persists) the untrimmed name, so a token for `X` must not open ` X` or `X\n`,
  // each a separate row that the pad API's trimmed re-check also approves.
  if (claims.doc !== String(documentName)) throw new Error('document mismatch');
  return claims;
}
