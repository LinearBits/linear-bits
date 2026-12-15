/**
 * Accounts, through an XP adjustment on the disposable Free profile.
 *
 * The rollback asserts the balance is back to the exact number it started at
 * rather than merely "changed again": an adjustment endpoint that applied a
 * delta twice, or applied it to the wrong profile, would still answer 200.
 */
export const step = {
  id: 'admin-users',
  label: 'admin Accounts mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyUsersAdminMutation(ctx.identities.free, ctx);
    return 'XP increment and exact decrement';
  },
};

async function verifyUsersAdminMutation(
  freeIdentity,
  { apiRequest, captureRollback, combineRollbackError, mutationRequestId, requireAudit },
) {
  const createRequestId = mutationRequestId('users', 'increment');
  const restoreRequestId = mutationRequestId('users', 'restore');
  const initial = await apiRequest('admin', `/api/admin/users/${freeIdentity.id}`);
  const initialXP = Number(initial.body?.xp);
  if (!Number.isInteger(initialXP)) throw new Error('Free profile has no integer XP balance');
  let changed = false;
  let operationError;
  try {
    const updated = await apiRequest('admin', `/api/admin/users/${freeIdentity.id}/xp`, {
      method: 'POST',
      requestId: createRequestId,
      body: { delta: 1 },
    });
    changed = true;
    if (updated.body?.xp !== initialXP + 1) throw new Error('XP increment did not persist');
    await requireAudit(createRequestId, {
      action: 'xp_adjust',
      resource: 'profiles',
      recordId: freeIdentity.id,
    });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    if (changed) {
      rollbackError = await captureRollback(async () => {
        const restored = await apiRequest('admin', `/api/admin/users/${freeIdentity.id}/xp`, {
          method: 'POST',
          requestId: restoreRequestId,
          body: { delta: -1 },
        });
        if (restored.body?.xp !== initialXP) throw new Error('XP rollback did not restore balance');
        await requireAudit(restoreRequestId, {
          action: 'xp_adjust',
          resource: 'profiles',
          recordId: freeIdentity.id,
        });
      });
    }
    operationError = combineRollbackError(operationError, rollbackError, 'users');
  }
  if (operationError) throw operationError;
}
