/**
 * Hocuspocus connection, authentication, message-guard, and document-load hooks.
 */
import * as Y from 'yjs';
import { verifyCollabToken } from './auth.mjs';
import {
  applyConnectionAccess,
  assertClientMessage,
  connectionDeny,
  connectionReadOnly,
  denyList,
  documentUpdateOf,
  holdConnectionForScope,
  isLiveUpdate,
  serializeByKey,
  settledWrittenDeniedRoots,
} from './policy.mjs';

const MAX_TIMER_DELAY_MS = 2_147_483_647;
const EMPTY_DENY_SET = Object.freeze(new Set());

export function createRelayHooks({
  authSecret,
  authz,
  originGuard,
  authRateLimit,
  messageRateLimit,
  clientOwnership,
  documentSize,
  preAuth,
  preAuthSlots,
  postAuth,
  postAuthSlots,
  socketDocuments,
  requestSockets,
  connectionMessageQueues,
  admittingDocs,
  pendingDocSockets,
  evictedDocs,
  documentRechecks,
  liveConnections,
  lifecycle,
  revocation,
  getRecheckSequence,
  warnScope,
  log,
}) {
  function bindSocketDocument(request, documentName) {
    if (!request || !documentName) return;
    const bound = socketDocuments.get(request);
    if (bound && bound.name !== documentName) {
      throw new Error('socket cannot multiplex multiple documents');
    }
    if (!bound) {
      socketDocuments.set(request, {
        name: documentName,
        bytes: Buffer.from(documentName, 'utf8'),
      });
    }
  }

  async function onConnect({ requestHeaders, request, documentName }) {
    originGuard.assertAllowed(requestHeaders.origin);
    bindSocketDocument(request, documentName);
  }

  async function onAuthenticate({ token, documentName, request, connectionConfig }) {
    bindSocketDocument(request, documentName);
    authRateLimit.charge(request);
    let user = { id: 'anonymous' };
    let recheckSeen = null;
    if (authSecret) {
      const claims = verifyCollabToken(authSecret, token, documentName);
      user = {
        id: claims.sub,
        gth: claims.gth || '',
        ro: claims.ro === true,
        deny: denyList(claims.deny),
        exp: typeof claims.exp === 'number' ? claims.exp : null,
      };
      let readOnly = user.ro;
      if (authz) {
        recheckSeen = getRecheckSequence();
        admittingDocs.set(documentName, (admittingDocs.get(documentName) ?? 0) + 1);
        let admission;
        try {
          admission = await authz.admission(documentName, user.id, user.gth);
        } finally {
          const left = admittingDocs.get(documentName) - 1;
          if (left > 0) admittingDocs.set(documentName, left);
          else admittingDocs.delete(documentName);
        }
        if (evictedDocs.has(documentName)) {
          lifecycle.cleanupEvictedIfIdle(documentName);
          throw new Error('document-deleted');
        }
        if (!admission.allowed) {
          lifecycle.cleanupEvictedIfIdle(documentName);
          throw new Error('authorization revoked');
        }
        readOnly = admission.readOnly ?? user.ro;
        if (admission.deny) user.deny = admission.deny;
      }
      if (readOnly) connectionConfig.readOnly = true;
    }
    if (evictedDocs.has(documentName)) {
      lifecycle.cleanupEvictedIfIdle(documentName);
      throw new Error('document-deleted');
    }
    const postAuthRefusal = postAuthSlots.acquire(request);
    if (postAuthRefusal) {
      lifecycle.cleanupEvictedIfIdle(documentName);
      throw new Error(postAuthRefusal.reason);
    }
    preAuth.authenticated(request);
    preAuthSlots.release(request);
    if (request && documentName) {
      const ws = requestSockets.get(request);
      if (ws && ws.readyState === ws.OPEN) {
        postAuth.watch(ws, request);
        lifecycle.trackPendingDocSocket(documentName, ws, request);
      }
    }
    return recheckSeen === null ? { user } : { user, recheckSeen };
  }

  async function beforeHandleMessage({ update, connection, document, context }) {
    return serializeByKey(connectionMessageQueues, connection, async () => {
      assertClientMessage(update);
      messageRateLimit.charge(connection.request, update);
      if (
        authz &&
        context?.user?.id &&
        typeof context?.recheckSeen === 'number' &&
        (documentRechecks.get(document.name) ?? -1) >= context.recheckSeen
      ) {
        const verdict = await authz.admission(document.name, context.user.id, context.user.gth || '');
        if (!verdict.indeterminate) {
          context.recheckSeen = getRecheckSequence();
          if (!verdict.allowed) {
            connection.readOnly = true;
            connection.close({ code: 4403, reason: 'authorization-revoked' });
            throw new Error('authorization revoked');
          }
          const denyNow = connectionDeny(verdict);
          if (denyNow && context.user) context.user.deny = denyNow;
          applyConnectionAccess(
            connection,
            connectionReadOnly(verdict),
            revocation.requestResync,
            denyNow ?? context.user?.deny,
          );
        }
      }
      const rawDeny = context?.user?.deny;
      const deny = rawDeny?.length ? new Set(rawDeny) : EMPTY_DENY_SET;
      if (authSecret) {
        clientOwnership.recordAwareness(document, update, {
          owner: context?.user?.id,
          deny,
          readOnly: connection.readOnly,
        });
      }
      const docUpdate = authSecret && !connection.readOnly ? documentUpdateOf(update) : null;
      if (docUpdate) {
        let preDecoded = null;
        let decodeFailed = false;
        if (deny.size || (isLiveUpdate(update) && context?.user?.id)) {
          try {
            preDecoded = Y.decodeUpdate(docUpdate);
          } catch {
            decodeFailed = true;
          }
        }
        let violated = deny.size
          ? decodeFailed
            ? new Set(['*'])
            : await settledWrittenDeniedRoots(document, docUpdate, deny, preDecoded)
          : EMPTY_DENY_SET;
        if (!violated.size && !connection.readOnly) {
          if (decodeFailed) {
            warnScope('dropping malformed update that could not be decoded');
            throw new Error('malformed update');
          }
          violated = clientOwnership.admit(document, docUpdate, {
            owner: context?.user?.id,
            deny,
            claim: isLiveUpdate(update),
            decoded: preDecoded,
          });
        }
        if (violated.size) {
          holdConnectionForScope(connection, violated);
          warnScope('holding a connection read-only: it wrote outside its access');
        }
      }
      if (!connection.readOnly) documentSize.admit(document, update);
    });
  }

  async function connected({ connection, documentName, context }) {
    lifecycle.untrackPendingDocSocket(documentName, connection.request);
    postAuth.authenticated(connection.request);
    postAuthSlots.release(connection.request);
    if (evictedDocs.has(documentName)) {
      connection.close({ code: 4404, reason: 'document-deleted' });
      const ws = connection.webSocket;
      if (ws?.readyState === ws?.OPEN) {
        preAuth.watch(ws, connection.request);
        ws.close(4404, 'document-deleted');
      }
      lifecycle.cleanupEvictedIfIdle(documentName);
      return;
    }
    connection.onClose(() => {
      postAuth.authenticated(connection.request);
      postAuthSlots.release(connection.request);
      const ws = connection.webSocket;
      if (ws?.readyState === ws?.OPEN) preAuth.watch(ws, connection.request);
    });
    const exp = typeof context?.user?.exp === 'number' ? context.user.exp : null;
    if (authSecret && exp !== null) {
      let expiryTimer = null;
      let closed = false;
      const scheduleExpiry = () => {
        if (closed) return;
        const remainingMs = exp * 1000 - Date.now();
        if (remainingMs <= 0) {
          log.warn('closing collaboration connection: token expired');
          connection.close({ code: 4401, reason: 'token-expired' });
          return;
        }
        const delayMs = Math.min(remainingMs, MAX_TIMER_DELAY_MS);
        expiryTimer = setTimeout(scheduleExpiry, delayMs);
        expiryTimer.unref();
      };
      scheduleExpiry();
      connection.onClose(() => {
        closed = true;
        if (expiryTimer) clearTimeout(expiryTimer);
      });
    }
    const sub = context?.user?.id;
    if (!authz || !sub) return;
    const gth = context?.user?.gth || '';
    const ro = context?.user?.ro === true;
    const entry = { connection, documentName, sub, gth, ro, exp };
    const untrack = liveConnections.track(entry);
    connection.onClose(() => {
      untrack();
      if (!liveConnections.has(documentName, sub, gth)) authz.forget(documentName, sub, gth);
    });
    const seen = context?.recheckSeen;
    if (typeof seen === 'number' && (documentRechecks.get(documentName) ?? -1) >= seen) {
      await revocation.recheckEntry(entry);
      if (!admittingDocs.has(documentName) && !pendingDocSockets.has(documentName)) {
        documentRechecks.delete(documentName);
      }
    }
  }

  return { onConnect, onAuthenticate, beforeHandleMessage, connected };
}

export function wrapLoadDocument({
  server,
  loadingDocs,
  evictedDocs,
  storeScheduler,
  persistence,
  closePendingDocSockets,
  onAfterUnload,
}) {
  const originalLoadDocument = server.hocuspocus.loadDocument.bind(server.hocuspocus);
  server.hocuspocus.loadDocument = async (documentName, ...rest) => {
    try {
      const document = await originalLoadDocument(documentName, ...rest);
      loadingDocs.delete(documentName);
      if (evictedDocs.has(documentName)) {
        server.hocuspocus.documents.delete(documentName);
        storeScheduler.evict(documentName);
        persistence?.forget(documentName);
        if (document && !document.isDestroyed) {
          try {
            document.destroy();
          } catch {
            /* already destroyed */
          }
        }
        throw Object.assign(new Error('document-deleted'), { evicted: true });
      }
      return document;
    } catch (err) {
      const wasEvicted = Boolean(err?.evicted) || evictedDocs.has(documentName);
      const orphan = loadingDocs.get(documentName);
      loadingDocs.delete(documentName);
      server.hocuspocus.documents.delete(documentName);
      if (orphan && !orphan.isDestroyed) {
        try {
          orphan.destroy();
        } catch {
          /* already destroyed */
        }
      }
      if (wasEvicted) {
        closePendingDocSockets(documentName, 4404, 'document-deleted', 0);
      } else {
        closePendingDocSockets(documentName, 4500, 'document-load-failed', 20);
      }
      await onAfterUnload({ documentName });
      throw err;
    }
  };
}
