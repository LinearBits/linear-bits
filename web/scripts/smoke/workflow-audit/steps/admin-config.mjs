/**
 * Site Config, through the maintenance banner copy.
 *
 * Only the message is touched and the `enabled` flag is written back exactly as
 * found: flipping maintenance mode on a live site for the length of an audit is
 * not a reversible mutation, whatever the rollback does afterwards.
 */
export const step = {
  id: 'admin-config',
  label: 'admin Site Config mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyConfigAdminMutation(ctx);
    return 'maintenance-copy update and exact restore';
  },
};

async function verifyConfigAdminMutation({
  apiRequest,
  captureRollback,
  combineRollbackError,
  mutationRequestId,
  noteMarker,
  requireAudit,
}) {
  const createRequestId = mutationRequestId('config', 'update');
  const restoreRequestId = mutationRequestId('config', 'restore');
  const initial = await apiRequest('admin', '/api/admin/config/site');
  let configVersion = initial.body?.configVersion;
  if (!configVersion) throw new Error('site config did not return its version');
  const baseline = {
    enabled: Boolean(initial.body?.maintenance?.enabled),
    message: String(initial.body?.maintenance?.message ?? ''),
  };
  const changedMessage = `[${noteMarker}]${baseline.message ? ` ${baseline.message}` : ''}`.slice(
    0,
    500,
  );
  let changed = false;
  let operationError;
  try {
    const updated = await apiRequest('admin', '/api/admin/config/site', {
      method: 'PUT',
      requestId: createRequestId,
      body: {
        expectedVersion: configVersion,
        maintenance: { enabled: baseline.enabled, message: changedMessage },
      },
    });
    changed = true;
    configVersion = updated.body?.configVersion;
    if (updated.body?.maintenance?.message !== changedMessage) {
      throw new Error('site config update did not persist');
    }
    await requireAudit(createRequestId, {
      action: 'config_change',
      resource: 'site_config',
      recordId: 'siteLayout',
    });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    if (changed) {
      rollbackError = await captureRollback(async () => {
        const restored = await apiRequest('admin', '/api/admin/config/site', {
          method: 'PUT',
          requestId: restoreRequestId,
          body: { expectedVersion: configVersion, maintenance: baseline },
        });
        if (
          Boolean(restored.body?.maintenance?.enabled) !== baseline.enabled ||
          String(restored.body?.maintenance?.message ?? '') !== baseline.message
        ) {
          throw new Error('site config rollback did not restore maintenance settings');
        }
        await requireAudit(restoreRequestId, {
          action: 'config_change',
          resource: 'site_config',
          recordId: 'siteLayout',
        });
      });
    }
    operationError = combineRollbackError(operationError, rollbackError, 'config');
  }
  if (operationError) throw operationError;
}
