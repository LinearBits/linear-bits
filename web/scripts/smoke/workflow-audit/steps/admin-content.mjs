/**
 * Content Studio, through a disposable draft plan template.
 *
 * The template is created, read back, and deleted inside one step, so the
 * module is proven writable without leaving a row behind. Both halves have to
 * land an audit record under the run's own request id — an admin write that
 * changes data without writing provenance is the failure this catches.
 */
export const step = {
  id: 'admin-content',
  label: 'admin Content Studio mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyContentAdminMutation(ctx);
    return 'draft plan-template create, read, update, and delete';
  },
};

async function verifyContentAdminMutation({
  apiRequest,
  captureRollback,
  combineRollbackError,
  mutationRequestId,
  nonce,
  noteMarker,
  requireAudit,
}) {
  const id = `workflow-${nonce}`;
  const createRequestId = mutationRequestId('content', 'create');
  const updateRequestId = mutationRequestId('content', 'update');
  const deleteRequestId = mutationRequestId('content', 'delete');
  let created = false;
  let operationError;
  try {
    const result = await apiRequest('admin', '/api/admin/plan-templates', {
      method: 'POST',
      expected: 201,
      requestId: createRequestId,
      body: {
        id,
        title: 'Disposable workflow template',
        tagline: noteMarker,
        icon: 'BookMarked',
        accent: null,
        targetMinutes: null,
        sortOrder: 999999,
        itemIds: [],
      },
    });
    created = true;
    if (result.body?.id !== id || result.body?.version !== 1 || result.body?.status !== 'draft') {
      throw new Error('content template create returned an unexpected draft');
    }
    const read = await apiRequest('admin', `/api/admin/plan-templates/${id}`);
    if (read.body?.id !== id || read.body?.tagline !== noteMarker) {
      throw new Error('content template could not be read after create');
    }
    await requireAudit(createRequestId, {
      action: 'create',
      resource: 'plan_templates',
      recordId: id,
    });
    const editedTagline = `${noteMarker}-edited`;
    const updated = await apiRequest('admin', `/api/admin/plan-templates/${id}`, {
      method: 'PUT',
      requestId: updateRequestId,
      body: {
        title: 'Disposable workflow template edited',
        tagline: editedTagline,
        icon: 'BookMarked',
        accent: null,
        targetMinutes: null,
        sortOrder: 999999,
        itemIds: [],
        expectedVersion: read.body?.version,
      },
    });
    if (updated.body?.version !== 2 || updated.body?.tagline !== editedTagline) {
      throw new Error('content template update returned an unexpected draft');
    }
    const edited = await apiRequest('admin', `/api/admin/plan-templates/${id}`);
    if (edited.body?.tagline !== editedTagline) {
      throw new Error('content template edit did not persist');
    }
    await requireAudit(updateRequestId, {
      action: 'update',
      resource: 'plan_templates',
      recordId: id,
    });
  } catch (error) {
    operationError = error;
  } finally {
    if (created) {
      let rollbackError;
      rollbackError = await captureRollback(async () => {
        const current = await apiRequest('admin', `/api/admin/plan-templates/${id}`);
        await apiRequest('admin', `/api/admin/plan-templates/${id}`, {
          method: 'DELETE',
          expected: 204,
          requestId: deleteRequestId,
          body: { expectedVersion: current.body?.version },
        });
        await apiRequest('admin', `/api/admin/plan-templates/${id}`, { expected: 404 });
        await requireAudit(deleteRequestId, {
          action: 'delete',
          resource: 'plan_templates',
          recordId: id,
        });
      });
      operationError = combineRollbackError(operationError, rollbackError, 'content');
    }
  }
  if (operationError) throw operationError;
}
