/**
 * Document size estimation guard and per-socket/per-address token-bucket rate limiters.
 */
import { clientAddress } from './policy-admission.mjs';
import { MESSAGE_AWARENESS, documentUpdateBytes, messageTypeOf, refusal } from './policy-yjs-frames.mjs';

/**
 * Refuses an update that would take a document past `maxDocumentBytes` before
 * it is applied (run from beforeHandleMessage; throwing closes the sender's
 * connection and nothing reaches the room).
 *
 * The ceiling used to be enforced only when the debounced store ran, after the
 * update had merged and gone out to every peer: one writer pasting a large
 * payload left a document that could never be stored again, so every later
 * edit by anyone in the room was lost.
 *
 * Encoding a whole document per keystroke is too costly, so each document
 * carries an estimate: its encoded size when last measured (or stored) plus the
 * length of every update admitted since, which is about what each one adds.
 * The document is measured again whenever that estimate would cross the
 * ceiling, so a refusal is always decided on the real size.
 */
export function createDocumentSizeGuard({ maxDocumentBytes, measure }) {
  /** @type {Map<string, number>} */
  const estimates = new Map();
  function admitBytes(document, bytes, documentName = document?.name) {
    if (bytes === 0) return;
    if (bytes > maxDocumentBytes) throw refusal('document-too-large');
    let estimate = estimates.get(documentName);
    if (estimate === undefined || estimate + bytes > maxDocumentBytes) {
      estimate = measure(document);
    }
    if (estimate + bytes > maxDocumentBytes) {
      estimates.set(documentName, estimate);
      throw refusal('document-too-large');
    }
    estimates.set(documentName, estimate + bytes);
  }
  return {
    maxDocumentBytes,
    /** @param {{ name: string }} document @param {Uint8Array} frame */
    admit(document, frame) {
      admitBytes(document, documentUpdateBytes(frame));
    },
    /** @param {object} document @param {number} bytes @param {string} [documentName] */
    admitUpdate(document, bytes, documentName = document?.name) {
      admitBytes(document, bytes, documentName);
    },
    /** The encoded size a store just produced, which replaces the estimate. */
    measured(documentName, bytes) {
      estimates.set(documentName, bytes);
    },
    forget(documentName) {
      estimates.delete(documentName);
    },
  };
}

function createTokenBucket(capacity, perSecond, now) {
  let tokens = capacity;
  let at = now();
  return (cost) => {
    const t = now();
    // A wall clock stepped backwards must not drain the bucket into debt.
    tokens = Math.min(capacity, tokens + (Math.max(0, t - at) / 1000) * perSecond);
    at = t;
    if (cost > tokens) return false;
    tokens -= cost;
    return true;
  };
}

/**
 * Per-socket token buckets on what an authenticated peer sends (run from
 * beforeHandleMessage; throwing closes the sender's connection).
 *
 * Every update and awareness frame is re-broadcast to each peer of the
 * document, so one peer looping large frames — a read-only spectator's
 * awareness included, which the library applies whatever the connection's
 * access — used to cost the relay its CPU and egress and froze every browser
 * in the room. Bytes refill at `bytesPerSecond` up to `burstBytes` (sized so one
 * frame of the largest legal size always fits), frames at `framesPerSecond` up
 * to `burstFrames`, and awareness has a small budget of its own, which also
 * caps a single awareness frame at `awarenessBurstBytes`.
 *
 * Keyed by the socket's upgrade request, so a peer that is closed and
 * authenticates again on the same socket does not start from a full bucket.
 */
export function createMessageRateLimit({
  bytesPerSecond,
  burstBytes,
  framesPerSecond,
  burstFrames,
  awarenessBytesPerSecond,
  awarenessBurstBytes,
  now = Date.now,
}) {
  const buckets = new WeakMap();
  return {
    /** @param {object} key @param {Uint8Array} frame */
    charge(key, frame) {
      let entry = buckets.get(key);
      if (!entry) {
        entry = {
          frames: createTokenBucket(burstFrames, framesPerSecond, now),
          bytes: createTokenBucket(burstBytes, bytesPerSecond, now),
          awareness: createTokenBucket(awarenessBurstBytes, awarenessBytesPerSecond, now),
        };
        buckets.set(key, entry);
      }
      const size = frame.byteLength;
      if (!entry.frames(1) || !entry.bytes(size)) throw refusal('rate-limited');
      if (messageTypeOf(frame) === MESSAGE_AWARENESS && !entry.awareness(size)) {
        throw refusal('awareness-rate-limited');
      }
    },
  };
}

/**
 * Paces authentication per socket and per client address (run first thing in
 * onAuthenticate; throwing refuses the attempt).
 *
 * Every accepted token costs a live authorization call to the pad API, and a
 * socket that has authenticated can close its document (a Close message) and
 * authenticate it again at once, as often as it likes: the pre-auth clock and
 * slots only bound sockets that have not authenticated yet. One valid token
 * driven in that loop spent the API's authz budget for the relay's address
 * (one bucket for every room), every re-check then came back unanswered, and
 * after AUTHZ_UNKNOWN_DENY_AFTER sweeps the relay closed every live connection
 * it held. An honest client authenticates a document about once per socket it
 * opens; an address gets a classroom's worth at once.
 */
export function createAuthRateLimit({
  socketBurst = 4,
  socketPerSecond = 0.2,
  addressBurst = 64,
  addressPerSecond = 10,
  maxAddresses = 10_000,
  addressOf = clientAddress,
  now = Date.now,
}) {
  const sockets = new WeakMap();
  /** @type {Map<string, { take: (cost: number) => boolean, at: number }>} */
  const addresses = new Map();
  const UNKNOWN_ADDRESS_KEY = '__unknown__';
  const refillMs = (addressBurst / addressPerSecond) * 1000;
  const prune = () => {
    const t = now();
    for (const [address, entry] of addresses) {
      if (t - entry.at >= refillMs) addresses.delete(address);
    }
    for (const address of addresses.keys()) {
      if (addresses.size < maxAddresses) break;
      addresses.delete(address);
    }
  };
  return {
    /** @param {object | undefined} request the socket's upgrade request */
    charge(request) {
      if (request) {
        let take = sockets.get(request);
        if (!take) {
          take = createTokenBucket(socketBurst, socketPerSecond, now);
          sockets.set(request, take);
        }
        if (!take(1)) throw refusal('rate-limited');
      }
      const rawAddress = addressOf(request);
      const address = rawAddress || UNKNOWN_ADDRESS_KEY;
      let entry = addresses.get(address);
      if (!entry) {
        if (addresses.size >= maxAddresses) prune();
        const burst = rawAddress ? addressBurst : addressBurst * 4;
        const rate = rawAddress ? addressPerSecond : addressPerSecond * 4;
        entry = { take: createTokenBucket(burst, rate, now), at: 0 };
      } else {
        // Refresh insertion order for true LRU eviction.
        addresses.delete(address);
      }
      entry.at = now();
      addresses.set(address, entry);
      if (!entry.take(1)) throw refusal('rate-limited');
    },
    get addressCount() {
      return addresses.size;
    },
  };
}
