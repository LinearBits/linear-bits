import { listField } from '../../learnWorkflowAudit.lib.mjs';

/**
 * Feature Flags, through a same-value override on `debug_trace`.
 *
 * Writing the flag's current value proves the override and version machinery
 * without ever changing what a user sees. It refuses to run when the flag
 * already carries an override, because then the reset at the end would be
 * destroying somebody's deliberate state rather than restoring the default.
 */
export const step = {
  id: 'admin-flags',
  label: 'admin Feature Flags mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyFlagsAdminMutation(ctx);
    return 'same-value override create and reset to default';
  },
};

async function verifyFlagsAdminMutation({
  apiRequest,
  captureRollback,
  combineRollbackError,
  mutationRequestId,
  nonce,
  requireAudit,
}) {
  const createRequestId = mutationRequestId('flags', 'create');
  const restoreRequestId = mutationRequestId('flags', 'restore');
  const initial = await apiRequest('admin', '/api/admin/feature-flags');
  const flag = listField(initial.body, 'flags').find((row) => row.key === 'debug_trace');
  if (!flag || typeof flag.enabled !== 'boolean') throw new Error('debug_trace flag is absent');
  if (flag.overridden !== false || !Number.isSafeInteger(flag.version) || flag.version < 0) {
    throw new Error('debug_trace already has an override; disposable database is not clean');
  }
  let createdVersion = null;
  let operationError;
  try {
    const changed = await apiRequest('admin', '/api/admin/feature-flags', {
      method: 'PATCH',
      requestId: createRequestId,
      body: {
        reason: `Disposable workflow audit ${nonce}`,
        changes: [{ key: flag.key, expectedVersion: flag.version, enabled: flag.enabled }],
      },
    });
    const changedFlag = listField(changed.body, 'flags').find((row) => row.key === flag.key);
    if (
      changedFlag?.version !== flag.version + 1 ||
      changedFlag.overridden !== true ||
      changedFlag.enabled !== flag.enabled
    ) {
      throw new Error('feature flag create did not preserve value and advance version');
    }
    createdVersion = changedFlag.version;
    await requireAudit(createRequestId, {
      action: 'config_change',
      resource: 'feature_flags',
    });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    if (createdVersion !== null) {
      rollbackError = await captureRollback(async () => {
        const restored = await apiRequest('admin', '/api/admin/feature-flags', {
          method: 'PATCH',
          requestId: restoreRequestId,
          body: {
            reason: `Restore disposable workflow audit ${nonce}`,
            changes: [{ key: flag.key, expectedVersion: createdVersion, reset: true }],
          },
        });
        const restoredFlag = listField(restored.body, 'flags').find((row) => row.key === flag.key);
        if (
          !Number.isSafeInteger(restoredFlag?.version) ||
          restoredFlag.version <= createdVersion ||
          restoredFlag.overridden !== false ||
          restoredFlag.enabled !== flag.enabled ||
          restoredFlag.effective !== flag.effective ||
          restoredFlag.source !== flag.source
        ) {
          throw new Error('feature flag reset did not restore the initial state');
        }
        await requireAudit(restoreRequestId, {
          action: 'config_change',
          resource: 'feature_flags',
        });
      });
    }
    operationError = combineRollbackError(operationError, rollbackError, 'feature flags');
  }
  if (operationError) throw operationError;
}
