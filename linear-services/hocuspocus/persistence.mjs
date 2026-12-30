import { createHash } from 'node:crypto';
import * as Y from 'yjs';
import { createRelayLogger } from './logger.mjs';
import { withTimeout } from './timeout.mjs';

const ABSENT = 'absent';
/** A loaded document whose live copy may lack what the row holds: every store merges. */
const UNTRUSTED = 'untrusted';

/**
 * Combine two Yjs document states into one.
 *
 * Updates are CRDTs, so this is order-independent and lossless: applying both
 * sides yields the same document whichever arrives first, and deletions survive
 * because the encoded state carries the delete set.
 */
export function mergeState(stored, incoming) {
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, stored);
    Y.applyUpdate(doc, incoming);
    return Y.encodeStateAsUpdate(doc);
  } finally {
    doc.destroy();
  }
}

/**
 * Must match ROW_DIGEST: the store path compares it to the row inside Postgres.
 * (A 44-char sha256 stays under the 76-char line wrap of Postgres base64.)
 */
function digestOf(bytes) {
  return createHash('sha256').update(bytes).digest('base64');
}

function docLogTag(documentName) {
  return createHash('sha256').update(String(documentName)).digest('hex').slice(0, 10);
}

const ROW_DIGEST = "encode(sha256(data), 'base64')";

const DOCUMENT_TOO_LARGE = 'EDOCUMENTTOOLARGE';

/**
 * Whether a store failed because the merged document is over the ceiling. That
 * is the room's problem, like an oversized live state (scheduleStore in
 * server.mjs), not the replica's: it never clears by retrying, so counting it
 * as a store failure kept /healthz red for every other room.
 */
export function isDocumentTooLarge(error) {
  return error?.code === DOCUMENT_TOO_LARGE;
}

/**
 * Postgres persistence for Yjs documents.
 *
 * Every store takes the row lock and, when the row already exists, merges the
 * stored state into the incoming one so a second writer (a Railway deploy
 * briefly runs old and new containers side by side) can never be rolled back.
 *
 * Decoding, merging and re-encoding a document of up to several MB once a second
 * is the relay's main CPU cost, and it is only needed when someone else wrote
 * the row. So the relay remembers, per document, a digest of the row as this
 * process last knew it: the bytes it loaded, or the bytes it last wrote without
 * a merge. When the locked row still matches, nobody else has written since,
 * and the live document — loaded from that value and only extended locally —
 * already contains everything stored, so the incoming state is written as is.
 * Any mismatch takes the merge path and stops trusting the row: the live document
 * does not hold the other writer's changes, so every later store for it merges
 * again until the document is unloaded and loaded fresh. Only a loaded document
 * has an entry — a store that lands after the unload (the usual last-edit flush)
 * must not leave one behind for the life of the process.
 */
export function createDocumentPersistence({
  pool,
  connectTimeoutMs,
  queryTimeoutMs,
  maxDocumentBytes = Infinity,
  merge = mergeState,
  log = createRelayLogger(),
}) {
  /** @type {Map<string, string>} */
  const observed = new Map();
  const fetchTimeoutMs = (connectTimeoutMs ?? 2000) + (queryTimeoutMs ?? 2000);

  /**
   * Load a document. `unwritten` is a state an earlier session scheduled but could
   * not store: the row read here lacks it. It loads merged in, because the new
   * session's first store replaces that pending state and a retry of it must never
   * be able to vouch for a live document that does not contain it.
   */
  async function fetch(documentName, { unwritten = null } = {}) {
    const session = { digest: UNTRUSTED };
    observed.set(documentName, session);
    try {
      const res = await withTimeout(
        pool.query('SELECT data FROM collab.yjs_documents WHERE name = $1', [documentName]),
        fetchTimeoutMs,
        'Postgres fetch',
      );
      const data = res.rows[0]?.data ? new Uint8Array(res.rows[0].data) : null;
      if (unwritten) {
        const merged = data ? merge(data, unwritten) : unwritten;
        if (Number.isFinite(maxDocumentBytes) && merged.byteLength > maxDocumentBytes) {
          log.warn('fetched merged document exceeds ceiling', {
            doc_tag: docLogTag(documentName),
            bytes: merged.byteLength,
            max_bytes: maxDocumentBytes,
          });
        }
        return merged;
      }
      session.digest = data ? digestOf(data) : ABSENT;
      return data;
    } catch (error) {
      if (observed.get(documentName) === session) observed.delete(documentName);
      throw error;
    }
  }

  // Wraps the bytes without copying; Buffer.from(Uint8Array) duplicates up to 8 MiB per save.
  const bufferView = (u8) => Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength);

  async function store(documentName, state, { shouldAbort = () => false } = {}) {
    if (shouldAbort()) return;
    const started = performance.now();
    const session = observed.get(documentName);
    const remembered = session?.digest;
    const incomingDigest = digestOf(state);
    if (remembered === incomingDigest) return;
    const pendingClient = pool.connect();
    let client;
    try {
      client = await withTimeout(pendingClient, connectTimeoutMs, 'Postgres connect');
    } catch (err) {
      // Release a healthy late client cleanly instead of tearing down the pool slot.
      void pendingClient.then((lateClient) => lateClient.release()).catch(() => {});
      throw err;
    }
    const query = (text, values) =>
      withTimeout(
        client.query({ text, values, query_timeout: queryTimeoutMs }),
        queryTimeoutMs,
        'Postgres query',
      );
    let releaseError;
    let nextObserved;
    let inTransaction = false;
    try {
      if (shouldAbort()) return;
      const bytes = bufferView(state);
      // Fast path, one autocommit statement: the row still holds what this process
      // last knew. UPDATE re-checks its WHERE under the row lock, so this is the
      // locked compare-and-write below without shipping the stored blob back.
      if (remembered && remembered !== UNTRUSTED) {
        const written =
          remembered === ABSENT
            ? await query(
                `INSERT INTO collab.yjs_documents (name, data, updated_at)
                 VALUES ($1, $2, now())
                 ON CONFLICT (name) DO NOTHING`,
                [documentName, bytes],
              )
            : await query(
                `UPDATE collab.yjs_documents SET data = $2, updated_at = now()
                 WHERE name = $1 AND ${ROW_DIGEST} = $3`,
                [documentName, bytes, remembered],
              );
        if (written.rowCount === 1) nextObserved = incomingDigest;
      }
      if (nextObserved === undefined) {
        await query('BEGIN');
        inTransaction = true;
        // The stored bytes only come back when they differ from what this process knew.
        const lockRow = () =>
          query(
            `SELECT CASE WHEN ${ROW_DIGEST} IS DISTINCT FROM $2::text THEN data END AS data
             FROM collab.yjs_documents WHERE name = $1 FOR UPDATE`,
            [documentName, remembered ?? null],
          );
        let res = await lockRow();
        let inserted = false;
        if (res.rows.length === 0) {
          // Concurrent creators cannot both INSERT; whoever loses re-reads the row it lost to.
          const created = await query(
            `INSERT INTO collab.yjs_documents (name, data, updated_at)
             VALUES ($1, $2, now())
             ON CONFLICT (name) DO NOTHING`,
            [documentName, bytes],
          );
          inserted = created.rowCount === 1;
          if (!inserted) res = await lockRow();
        }
        if (inserted) {
          nextObserved = incomingDigest;
        } else {
          const stored = res.rows[0]?.data ? new Uint8Array(res.rows[0].data) : null;
          let next = state;
          if (stored) {
            next = merge(stored, state);
            if (Number.isFinite(maxDocumentBytes) && next.byteLength > maxDocumentBytes) {
              throw Object.assign(
                new Error(
                  `Merged document doc:${docLogTag(documentName)} is ${next.byteLength} bytes, above the ${maxDocumentBytes}-byte ceiling`,
                ),
                { code: DOCUMENT_TOO_LARGE },
              );
            }
            // Only when the merge added nothing may the live document vouch for the row.
            nextObserved = Buffer.compare(bufferView(next), bytes) === 0 ? incomingDigest : null;
          } else {
            nextObserved = incomingDigest;
          }
          if (shouldAbort()) {
            await query('ROLLBACK').catch(() => {});
            inTransaction = false;
            return;
          }
          await query('UPDATE collab.yjs_documents SET data = $2, updated_at = now() WHERE name = $1', [
            documentName,
            bufferView(next),
          ]);
        }
        if (shouldAbort()) {
          await query('ROLLBACK').catch(() => {});
          inTransaction = false;
          return;
        }
        await query('COMMIT');
      }
      if (session) session.digest = nextObserved ?? UNTRUSTED;
      const ms = Math.round(performance.now() - started);
      // Alert ops when row-lock merge + write gets expensive (multi-writer rooms).
      if (ms >= 250 || state.byteLength >= 1_048_576) {
        log.warn('slow or large document persist', {
          doc_tag: docLogTag(documentName),
          bytes: state.byteLength,
          duration_ms: ms,
        });
      }
    } catch (err) {
      releaseError = err;
      // The remembered digest stays: it only ever names bytes the live document
      // already contains, and whatever this failed attempt left in the row (the
      // old value, or a write whose COMMIT ack was lost) either still matches it or
      // takes the merge path next time.
      if (inTransaction && err?.code !== 'ETIMEDOUT') {
        const rolledBack = await query('ROLLBACK').then(
          () => true,
          () => false,
        );
        // The ceiling is this process's refusal, not a connection fault: a cleanly
        // rolled-back client goes back to the pool instead of being destroyed on
        // every retry of an oversized document.
        if (rolledBack && isDocumentTooLarge(err)) releaseError = undefined;
      }
      throw err;
    } finally {
      client.release(releaseError);
    }
  }

  return {
    fetch,
    store,
    /** Drop what this process knew about a document once it is unloaded. */
    forget(documentName) {
      observed.delete(documentName);
    },
  };
}
