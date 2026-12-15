/**
 * Revenue, through a local credit adjustment on the disposable Free profile.
 *
 * Credits are money-adjacent, so the mutation is one unit up and one unit back,
 * and both directions must produce an audit row naming the profile they moved.
 */
export const step = {
  id: 'admin-billing',
  label: 'admin Revenue mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyBillingAdminMutation(ctx.identities.free, ctx);
    return 'local credit increment and exact decrement';
  },
};

async function verifyBillingAdminMutation(
  freeIdentity,
  { apiRequest, captureRollback, combineRollbackError, mutationRequestId, nonce, requireAudit },
) {
  const createRequestId = mutationRequestId('billing', 'increment');
  const restoreRequestId = mutationRequestId('billing', 'restore');
  const initial = await apiRequest('admin', `/api/admin/users/${freeIdentity.id}/credits`);
  const initialBalance = Number(initial.body?.balance);
  if (!Number.isInteger(initialBalance))
    throw new Error('Free profile has no integer credit balance');
  let changed = false;
  let operationError;
  try {
    const updated = await apiRequest('admin', `/api/admin/users/${freeIdentity.id}/credits`, {
      method: 'POST',
      requestId: createRequestId,
      body: { delta: 1, reason: `Disposable workflow audit ${nonce}` },
    });
    changed = true;
    if (updated.body?.balance !== initialBalance + 1) {
      throw new Error('credit increment did not persist');
    }
    await requireAudit(createRequestId, {
      action: 'credit_adjust',
      resource: 'user_credits',
      recordId: freeIdentity.id,
    });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    if (changed) {
      rollbackError = await captureRollback(async () => {
        const restored = await apiRequest('admin', `/api/admin/users/${freeIdentity.id}/credits`, {
          method: 'POST',
          requestId: restoreRequestId,
          body: { delta: -1, reason: `Restore disposable workflow audit ${nonce}` },
        });
        if (restored.body?.balance !== initialBalance) {
          throw new Error('credit rollback did not restore balance');
        }
        await requireAudit(restoreRequestId, {
          action: 'credit_adjust',
          resource: 'user_credits',
          recordId: freeIdentity.id,
        });
      });
    }
    operationError = combineRollbackError(operationError, rollbackError, 'billing');
  }
  if (operationError) throw operationError;
}
