/**
 * The generic database workbench, through the `tags` resource.
 *
 * Tags are the safe stand-in for the generic CRUD routes: the point is that the
 * generic path — create, read, patch, delete, audited at each step — works, not
 * that tags in particular do. A resource with real dependants would make a
 * failed rollback destructive.
 */
export const step = {
  id: 'admin-database',
  label: 'admin Database mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyDatabaseAdminMutation(ctx);
    return 'generic-safe tag create, read, update, and delete';
  },
};

async function verifyDatabaseAdminMutation({
  apiRequest,
  captureRollback,
  combineRollbackError,
  mutationRequestId,
  nonce,
  requireAudit,
}) {
  const id = `workflow-${nonce}`;
  const createRequestId = mutationRequestId('database', 'create');
  const updateRequestId = mutationRequestId('database', 'update');
  const deleteRequestId = mutationRequestId('database', 'delete');
  let created = false;
  let operationError;
  try {
    const result = await apiRequest('admin', '/api/admin/resources/tags', {
      method: 'POST',
      expected: 201,
      requestId: createRequestId,
      body: { id, label: 'Disposable workflow tag', color: '#64748b' },
    });
    created = true;
    if (result.body?.id !== id || result.body?.label !== 'Disposable workflow tag') {
      throw new Error('generic database create returned an unexpected tag');
    }
    await requireAudit(createRequestId, { action: 'create', resource: 'tags', recordId: id });
    const read = await apiRequest('admin', `/api/admin/resources/tags/${id}`);
    if (read.body?.id !== id) throw new Error('generic database row could not be read');
    const updated = await apiRequest('admin', `/api/admin/resources/tags/${id}`, {
      method: 'PATCH',
      requestId: updateRequestId,
      body: { label: 'Disposable workflow tag updated' },
    });
    if (updated.body?.label !== 'Disposable workflow tag updated') {
      throw new Error('generic database update did not persist');
    }
    await requireAudit(updateRequestId, { action: 'update', resource: 'tags', recordId: id });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    if (created) {
      rollbackError = await captureRollback(async () => {
        await apiRequest('admin', `/api/admin/resources/tags/${id}`, {
          method: 'DELETE',
          expected: 204,
          requestId: deleteRequestId,
        });
        await apiRequest('admin', `/api/admin/resources/tags/${id}`, { expected: 404 });
        await requireAudit(deleteRequestId, { action: 'delete', resource: 'tags', recordId: id });
      });
    }
    operationError = combineRollbackError(operationError, rollbackError, 'database');
  }
  if (operationError) throw operationError;
}
