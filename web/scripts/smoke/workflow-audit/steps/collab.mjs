import {
  collabClient,
  collabToken,
  destroyCollab,
  waitForProviderSync,
  waitForValue,
} from '../collabClient.mjs';

/**
 * Two Yjs clients on one document, then a third after both are gone.
 *
 * Edits have to travel both ways while the clients are live, and the document
 * has to still hold them after every client has disconnected — that second half
 * is the one that catches a collaboration server which is relaying fine but
 * persisting nothing.
 */
export const step = {
  id: 'collab',
  label: 'two-client Hocuspocus synchronization and reconnect persistence',
  needs: ['identities'],
  async run(ctx) {
    const created = await ctx.apiRequest('free', '/api/interviews', {
      method: 'POST',
      body: { title: `Collaboration workflow ${ctx.nonce}`, purpose: 'study' },
    });
    const id = created.body?.id;
    if (!id) throw new Error('collaboration session was not created');
    let operationError;
    try {
      await verifyTwoClientCollaboration(ctx, `interview:${id}`);
    } catch (error) {
      operationError = error;
    }
    const cleanupError = await ctx.captureRollback(async () => {
      await ctx.apiRequest('free', `/api/interviews/${id}/end`, { method: 'POST' });
      await ctx.apiRequest('free', `/api/interviews/${id}`, { method: 'DELETE' });
    });
    operationError = ctx.combineRollbackError(operationError, cleanupError, 'collaboration');
    if (operationError) throw operationError;
    return 'bidirectional Yjs edits recovered';
  },
};

async function verifyTwoClientCollaboration(
  { apiRequest, config, delay, nonce, noteMarker },
  documentName,
) {
  const [tokenA, tokenB] = await Promise.all([
    collabToken('free', documentName, apiRequest),
    collabToken('free', documentName, apiRequest),
  ]);
  const first = collabClient(documentName, tokenA, config);
  const second = collabClient(documentName, tokenB, config);
  try {
    const firstSynced = waitForProviderSync(first.provider, 'first collaboration client', config);
    const secondSynced = waitForProviderSync(
      second.provider,
      'second collaboration client',
      config,
    );
    await Promise.all([first.socket.connect(), second.socket.connect(), firstSynced, secondSynced]);
    first.doc.getMap('workflow').set('from-first', noteMarker);
    await waitForValue(
      () => second.doc.getMap('workflow').get('from-first'),
      noteMarker,
      'first-to-second edit',
      { config, delay },
    );
    second.doc.getMap('workflow').set('from-second', nonce);
    await waitForValue(
      () => first.doc.getMap('workflow').get('from-second'),
      nonce,
      'second-to-first edit',
      { config, delay },
    );
    await waitForValue(
      () => !first.provider.hasUnsyncedChanges && !second.provider.hasUnsyncedChanges,
      true,
      'collaboration acknowledgement',
      { config, delay },
    );
  } finally {
    destroyCollab(first);
    destroyCollab(second);
  }

  await delay(3_000);
  const tokenC = await collabToken('free', documentName, apiRequest);
  const restored = collabClient(documentName, tokenC, config);
  try {
    const synced = waitForProviderSync(
      restored.provider,
      'reconnected collaboration client',
      config,
    );
    await Promise.all([restored.socket.connect(), synced]);
    await waitForValue(
      () => restored.doc.getMap('workflow').get('from-first'),
      noteMarker,
      'persisted collaboration edit',
      { config, delay },
    );
  } finally {
    destroyCollab(restored);
  }
}
