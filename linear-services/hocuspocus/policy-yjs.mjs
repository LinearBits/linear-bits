/**
 * Yjs frame inspection, denied-root write checks, client-ID ownership,
 * document size guards, and rate limiters.
 */
export {
  assertClientMessage,
  documentNameOf,
  documentUpdateBytes,
  documentUpdateOf,
  frameMatchesDocumentBytes,
  hasUnsafeClientBlocksV1,
  isLiveUpdate,
  messageTypeOf,
} from './policy-yjs-frames.mjs';
export {
  insertedClients,
  settledWrittenDeniedRoots,
  updateWritesRoots,
  writtenDeniedRoots,
} from './policy-yjs-roots.mjs';
export { createClientOwnership, pruneAwarenessMeta } from './policy-yjs-ownership.mjs';
export {
  createAuthRateLimit,
  createDocumentSizeGuard,
  createMessageRateLimit,
} from './policy-yjs-limits.mjs';
