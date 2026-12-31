/**
 * Yjs/Hocuspocus frame parsing, validation, and V1 update block safety checks.
 */
/** Hocuspocus `MessageType.BroadcastStateless`; the provider never sends it. */
const MESSAGE_BROADCAST_STATELESS = 6;

/** A lib0 varUint at `offset`: [value, next offset], or [undefined] when cut short or unsafe. */
function readVarUint(bytes, offset) {
  let value = 0;
  let multiplier = 1;
  for (let pos = offset; pos < bytes.length && multiplier <= 2 ** 49; pos += 1) {
    const byte = bytes[pos];
    value += (byte & 0x7f) * multiplier;
    if (value > Number.MAX_SAFE_INTEGER) return [undefined, bytes.length];
    if (byte < 0x80) return [value, pos + 1];
    multiplier *= 128;
  }
  return [undefined, bytes.length];
}

/**
 * The Hocuspocus message type of a client frame (document name, then type), or
 * undefined when the frame is too short to say.
 *
 * @param {Uint8Array} frame
 * @returns {number | undefined}
 */
export function messageTypeOf(frame) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return undefined;
  return readVarUint(frame, afterLength + nameLength)[0];
}

// Decodes as lib0's readVarString does: a leading BOM is kept and invalid UTF-8
// throws. The default decoder dropped the BOM, so "﻿" + the bound name read
// as the bound name here and as another document to the library.
const frameNameDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * Returns true if the frame's lib0 document-name bytes match `expectedBytes`
 * exactly without allocating a UTF-8 JS string on every WebSocket message.
 *
 * @param {Uint8Array} frame
 * @param {Uint8Array} expectedBytes
 * @returns {boolean}
 */
export function frameMatchesDocumentBytes(frame, expectedBytes) {
  const [nameLength, start] = readVarUint(frame, 0);
  if (nameLength === undefined || nameLength !== expectedBytes.length) return false;
  if (start + nameLength > frame.length) return false;
  for (let i = 0; i < nameLength; i += 1) {
    if (frame[start + i] !== expectedBytes[i]) return false;
  }
  return true;
}

/**
 * The document name a client frame is addressed to, or undefined when the
 * frame is too short to hold one or the name is not valid UTF-8.
 *
 * @param {Uint8Array} frame
 * @returns {string | undefined}
 */
export function documentNameOf(frame) {
  const [nameLength, start] = readVarUint(frame, 0);
  if (nameLength === undefined || start + nameLength > frame.length) return undefined;
  try {
    return frameNameDecoder.decode(frame.subarray(start, start + nameLength));
  } catch {
    return undefined;
  }
}

/**
 * Refuses a frame no client may send (run from beforeHandleMessage; throwing
 * closes the connection).
 *
 * BroadcastStateless is how the server fans a stateless message out to every
 * connection of a document, and Hocuspocus also accepts it FROM a client and
 * relays it verbatim to the whole room. Any participant — a read-only one
 * included — could therefore send everyone the relay's own
 * `persistence-recovered` signal and clear the "your edits are not being saved"
 * warning while stores were failing, or raise a false one. The provider has no
 * way to send it, so only a hand-built client ever does.
 *
 * @param {Uint8Array} frame
 */
export function assertClientMessage(frame) {
  if (messageTypeOf(frame) === MESSAGE_BROADCAST_STATELESS) {
    throw new Error('clients may not broadcast stateless messages');
  }
}

/** Hocuspocus `MessageType.Sync`, `Awareness` and `SyncReply`. */
const MESSAGE_SYNC = 0;
export const MESSAGE_AWARENESS = 1;
const MESSAGE_SYNC_REPLY = 4;
/** y-protocols sync step 2 and update: the two that carry document content. */
const SYNC_STEP_2 = 1;
const SYNC_UPDATE = 2;

const awarenessJsonDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * Scans a Yjs V1 update's client struct blocks to detect duplicate `client`
 * headers (including trailing `numberOfStructs === 0` blocks), empty blocks,
 * or non-monotonic/overlapping clocks within a block. Yjs's `decodeUpdate`
 * flattens duplicate blocks while `applyUpdate`'s `readClientsStructRefs`
 * overwrites earlier blocks via `clientRefs.set(client, ...)`, which would
 * otherwise let a restricted guest pass `writtenDeniedRoots` and plant a
 * `pendingDs` tombstone.
 */
export function hasUnsafeClientBlocksV1(update) {
  let pos = 0;
  const u8 = () => {
    if (pos >= update.length) throw new Error('eof');
    return update[pos++];
  };
  const skip = (n) => {
    if (!Number.isSafeInteger(n) || n < 0 || pos + n > update.length) throw new Error('eof');
    pos += n;
  };
  const rVarUint = () => {
    const [val, next] = readVarUint(update, pos);
    if (val === undefined) throw new Error('varuint');
    pos = next;
    return val;
  };
  const rVarInt = () => {
    let seen = 0;
    while (seen < 10) {
      const b = u8();
      seen += 1;
      if ((b & 0x80) === 0) return;
    }
    throw new Error('varint');
  };
  const rVarBytes = () => skip(rVarUint());
  const rID = () => {
    rVarUint(); // client
    rVarUint(); // clock
  };
  const skipAny = (depth = 0) => {
    if (depth > 128) throw new Error('depth');
    const tag = u8();
    switch (tag) {
      case 127:
      case 126:
      case 121:
      case 120:
        return;
      case 125:
        return rVarInt();
      case 124:
        return skip(4);
      case 123:
      case 122:
        return skip(8);
      case 119:
      case 116:
        return rVarBytes();
      case 118: {
        const len = rVarUint();
        for (let i = 0; i < len; i += 1) {
          rVarBytes();
          skipAny(depth + 1);
        }
        return;
      }
      case 117: {
        const len = rVarUint();
        for (let i = 0; i < len; i += 1) skipAny(depth + 1);
        return;
      }
      default:
        throw new Error('any-tag');
    }
  };
  const skipContent = (info) => {
    switch (info & 0x1f) {
      case 1: // Deleted
        return rVarUint();
      case 2: { // JSON
        const len = rVarUint();
        for (let i = 0; i < len; i += 1) rVarBytes();
        return len;
      }
      case 3: // Binary
      case 5: // Embed (JSON string)
        rVarBytes();
        return 1;
      case 4: { // String (length is UTF-16 code units in Yjs)
        const byteLen = rVarUint();
        const start = pos;
        skip(byteLen);
        return frameNameDecoder.decode(update.subarray(start, pos)).length;
      }
      case 6: // Format (key + JSON string)
        rVarBytes();
        rVarBytes();
        return 1;
      case 7: { // Type
        const ref = rVarUint();
        if (ref === 3 || ref === 5) rVarBytes(); // YXmlElement / YXmlHook nodeName
        else if (ref > 6) throw new Error('type-ref');
        return 1;
      }
      case 8: { // Any
        const len = rVarUint();
        for (let i = 0; i < len; i += 1) skipAny(0);
        return len;
      }
      case 9: // Doc (guid + opts)
        rVarBytes();
        skipAny(0);
        return 1;
      default:
        throw new Error('content-tag');
    }
  };

  try {
    const numStateUpdates = rVarUint();
    const seenClients = new Set();
    for (let i = 0; i < numStateUpdates; i += 1) {
      const numStructs = rVarUint();
      const client = rVarUint();
      let clock = rVarUint();
      if (numStructs === 0 || seenClients.has(client)) return true;
      seenClients.add(client);
      for (let j = 0; j < numStructs; j += 1) {
        const info = u8();
        const kind = info & 0x1f;
        if (kind === 0) { // GC
          const len = rVarUint();
          if (len === 0) return true;
          clock += len;
        } else if (kind === 10) { // Skip
          const len = rVarUint();
          if (len === 0) return true;
          clock += len;
        } else {
          const cantCopyParentInfo = (info & 0xc0) === 0;
          if (info & 0x80) rID(); // origin
          if (info & 0x40) rID(); // rightOrigin
          if (cantCopyParentInfo) {
            const hasParentYKey = u8() === 1;
            if (hasParentYKey) rVarBytes();
            else rID();
          }
          if (cantCopyParentInfo && (info & 0x20)) rVarBytes(); // parentSub
          const len = skipContent(info);
          if (!Number.isSafeInteger(len) || len <= 0) return true;
          clock += len;
        }
        if (!Number.isSafeInteger(clock)) return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Decodes `[clientID, clock, nonNullState]` entries from a client Awareness
 * frame, `'too-many'` when the frame declares more than `maxEntries` clients,
 * or `null` when malformed/truncated. Returns `undefined` when not awareness.
 */
export function awarenessClientsOf(frame, maxEntries = 32) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return null;
  const [type, afterType] = readVarUint(frame, afterLength + nameLength);
  if (type !== MESSAGE_AWARENESS) return undefined;
  const [payloadLength, payloadStart] = readVarUint(frame, afterType);
  if (payloadLength === undefined || payloadStart + payloadLength > frame.length) return null;
  const payload = frame.subarray(payloadStart, payloadStart + payloadLength);
  const [count, afterCount] = readVarUint(payload, 0);
  if (count === undefined) return null;
  if (count > maxEntries) return 'too-many';
  let pos = afterCount;
  const clients = [];
  for (let i = 0; i < count; i += 1) {
    const [clientID, afterClient] = readVarUint(payload, pos);
    if (clientID === undefined) return null;
    const [clock, afterClock] = readVarUint(payload, afterClient);
    if (clock === undefined) return null;
    const [stateLen, stateStart] = readVarUint(payload, afterClock);
    if (stateLen === undefined || stateStart + stateLen > payload.length) return null;
    pos = stateStart + stateLen;
    let parsed;
    try {
      parsed = JSON.parse(awarenessJsonDecoder.decode(payload.subarray(stateStart, pos)));
    } catch {
      return null;
    }
    clients.push({ clientID, clock, nonNull: parsed !== null });
  }
  return clients;
}

/** An error whose `reason` Hocuspocus sends the client in the Close message. */
export function refusal(reason) {
  return Object.assign(new Error(reason), { reason });
}

/**
 * Bytes of document content a client frame asks the relay to apply: the Yjs
 * update in a sync step 2 or update message, 0 for anything else.
 *
 * @param {Uint8Array} frame
 */
export function documentUpdateBytes(frame) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return 0;
  const [type, afterType] = readVarUint(frame, afterLength + nameLength);
  if (type !== MESSAGE_SYNC && type !== MESSAGE_SYNC_REPLY) return 0;
  const [step, afterStep] = readVarUint(frame, afterType);
  if (step !== SYNC_STEP_2 && step !== SYNC_UPDATE) return 0;
  return readVarUint(frame, afterStep)[0] ?? 0;
}

/**
 * The Yjs update a client frame asks the relay to apply (a sync step 2 or an
 * update message), or null for any other frame.
 *
 * @param {Uint8Array} frame
 * @returns {Uint8Array | null}
 */
export function documentUpdateOf(frame) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return null;
  const [type, afterType] = readVarUint(frame, afterLength + nameLength);
  if (type !== MESSAGE_SYNC && type !== MESSAGE_SYNC_REPLY) return null;
  const [step, afterStep] = readVarUint(frame, afterType);
  if (step !== SYNC_STEP_2 && step !== SYNC_UPDATE) return null;
  const [length, start] = readVarUint(frame, afterStep);
  if (length === undefined || start + length > frame.length) return null;
  return frame.subarray(start, start + length);
}

/**
 * Whether a client frame is a sync update: the sender's own new edit, as
 * opposed to a sync step 2, which replays its whole view of the document.
 *
 * @param {Uint8Array} frame
 */
export function isLiveUpdate(frame) {
  const [nameLength, afterLength] = readVarUint(frame, 0);
  if (nameLength === undefined) return false;
  const [type, afterType] = readVarUint(frame, afterLength + nameLength);
  if (type !== MESSAGE_SYNC && type !== MESSAGE_SYNC_REPLY) return false;
  return readVarUint(frame, afterType)[0] === SYNC_UPDATE;
}
