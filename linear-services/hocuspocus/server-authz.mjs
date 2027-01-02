/**
 * Pending document socket tracking, eviction coordination, and live
 * authorization revocation sweeps for the Hocuspocus relay.
 */
import { OutgoingMessage } from '@hocuspocus/server';
import {
  applyConnectionAccess,
  connectionDeny,
  connectionReadOnly,
  pruneAwarenessMeta,
  sweepRevocations,
} from './policy.mjs';

export function createDocumentLifecycle({
  getServer,
  loadingDocs,
  admittingDocs,
  pendingDocSockets,
  pendingStores,
  evictedDocs,
  documentRechecks,
  evictionEpochs,
  postAuth,
  postAuthSlots,
}) {
  let nextEvictionEpoch = 0;

  function bumpEvictionEpoch(documentName) {
    const next = ++nextEvictionEpoch;
    evictionEpochs.set(documentName, next);
    return next;
  }

  function untrackPendingDocSocket(documentName, request) {
    const set = pendingDocSockets.get(documentName);
    if (!set) return;
    for (const entry of set) {
      if (entry.request !== request) continue;
      set.delete(entry);
      entry.ws.off('close', entry.cleanup);
    }
    if (set.size === 0) pendingDocSockets.delete(documentName);
  }

  function trackPendingDocSocket(documentName, ws, request) {
    // A re-auth on the same socket replaces its entry and its close listener.
    untrackPendingDocSocket(documentName, request);
    let set = pendingDocSockets.get(documentName);
    if (!set) {
      set = new Set();
      pendingDocSockets.set(documentName, set);
    }
    const cleanup = () => untrackPendingDocSocket(documentName, request);
    set.add({ ws, request, cleanup });
    ws.once('close', cleanup);
  }

  function hasActiveOrInFlightDocState(documentName) {
    const server = getServer();
    return (
      Boolean(server?.hocuspocus?.documents?.has(documentName)) ||
      loadingDocs.has(documentName) ||
      admittingDocs.has(documentName) ||
      pendingDocSockets.has(documentName)
    );
  }

  function cleanupEvictedIfIdle(documentName) {
    if (!hasActiveOrInFlightDocState(documentName)) {
      evictedDocs.delete(documentName);
      documentRechecks.delete(documentName);
      if (!pendingStores.has(documentName)) {
        evictionEpochs.delete(documentName);
      }
    }
  }

  function closePendingDocSockets(documentName, code, reason, deferMs = 0) {
    const waiting = pendingDocSockets.get(documentName);
    if (!waiting) return;
    pendingDocSockets.delete(documentName);
    for (const entry of waiting) {
      entry.ws.off('close', entry.cleanup);
      postAuth.authenticated(entry.request);
      postAuthSlots.release(entry.request);
      if (entry.ws.readyState !== entry.ws.OPEN) continue;
      if (deferMs > 0) {
        setTimeout(() => {
          if (entry.ws.readyState === entry.ws.OPEN) {
            entry.ws.close(code, reason);
          }
        }, deferMs).unref();
      } else {
        entry.ws.close(code, reason);
      }
    }
  }

  return {
    bumpEvictionEpoch,
    trackPendingDocSocket,
    untrackPendingDocSocket,
    hasActiveOrInFlightDocState,
    cleanupEvictedIfIdle,
    closePendingDocSockets,
  };
}

export function createRevocationController({
  liveConnections,
  authz,
  authzHealth,
  authzConcurrency,
  getDocuments,
  documentRechecks,
  admittingDocs,
  pendingDocSockets,
  bumpRecheckSeq,
  log,
}) {
  let lastAuthzWarning = null;

  /** Sends a sync step 1, which the client answers with every update the document lacks. */
  function requestResync(connection) {
    const { document } = connection;
    connection.send(
      new OutgoingMessage(document.name)
        .createSyncMessage()
        .writeFirstSyncStepFor(document)
        .toUint8Array(),
    );
  }

  /** Applies one authorization verdict to a live connection. */
  function applyVerdict(entry, verdict) {
    if (!verdict.allowed) {
      log.warn('closing collaboration connection: authorization revoked');
      entry.connection.close({ code: 4403, reason: 'authorization-revoked' });
      return;
    }
    const deny = connectionDeny(verdict);
    if (deny && entry.connection.context?.user) entry.connection.context.user.deny = deny;
    const activeDeny = deny ?? entry.connection.context?.user?.deny;
    applyConnectionAccess(entry.connection, connectionReadOnly(verdict), requestResync, activeDeny);
  }

  /** Only an authoritative admission answer acts on a live connection. */
  function applyAdmission(entry, admission) {
    if (admission.indeterminate) return;
    if (!admission.allowed || admission.readOnly !== undefined) applyVerdict(entry, admission);
  }

  async function revokeStaleConnections() {
    let checked = 0;
    let unknown = 0;
    let unknownReason = null;
    const revoked = await sweepRevocations(
      liveConnections,
      authz,
      (entry, verdict) => {
        checked += 1;
        if (verdict.indeterminate) {
          unknown += 1;
          unknownReason ??= verdict.reason;
        }
        applyVerdict(entry, verdict);
      },
      { concurrency: authzConcurrency },
    );

    if (unknownReason && unknownReason !== lastAuthzWarning) {
      lastAuthzWarning = unknownReason;
      log.warn('authorization re-check indeterminate', { reason: unknownReason });
    }
    if (unknown === 0 && checked > 0) lastAuthzWarning = null;

    authzHealth.record({ checked, unknown });
    for (const doc of getDocuments()) {
      pruneAwarenessMeta(doc);
    }
    return revoked;
  }

  async function recheckDocument(documentName) {
    if (!authz) return;
    const seq = bumpRecheckSeq();
    if (admittingDocs.has(documentName) || pendingDocSockets.has(documentName)) {
      documentRechecks.set(documentName, seq);
    }
    await sweepRevocations(liveConnections, { check: authz.admission }, applyAdmission, {
      concurrency: authzConcurrency,
      documentName,
    });
    if (!admittingDocs.has(documentName) && !pendingDocSockets.has(documentName)) {
      documentRechecks.delete(documentName);
    }
  }

  async function recheckEntry(entry) {
    try {
      applyAdmission(entry, await authz.admission(entry.documentName, entry.sub, entry.gth));
    } catch (err) {
      log.error('authorization re-check failed', err);
    }
  }

  return {
    requestResync,
    applyVerdict,
    applyAdmission,
    revokeStaleConnections,
    recheckDocument,
    recheckEntry,
  };
}
