/**
 * Feedback, through an internal report of the audit's own making.
 *
 * The report is created with `internal: true` so it never reaches the queue a
 * human triages, and it is updated before deletion so the module's PATCH path
 * is covered too, not just create and delete.
 */
export const step = {
  id: 'admin-feedback',
  label: 'admin Feedback mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyFeedbackAdminMutation(ctx);
    return 'internal report create, read, update, and delete';
  },
};

async function verifyFeedbackAdminMutation({
  apiRequest,
  captureRollback,
  combineRollbackError,
  mutationRequestId,
  noteMarker,
  requireAudit,
}) {
  const updateRequestId = mutationRequestId('feedback', 'update');
  const deleteRequestId = mutationRequestId('feedback', 'delete');
  let feedbackId = '';
  let operationError;
  try {
    const created = await apiRequest('admin', '/api/feedback', {
      method: 'POST',
      expected: 201,
      body: {
        kind: 'other',
        severity: 'low',
        subject: 'Disposable workflow report',
        message: noteMarker,
        app: 'admin',
        route: '/admin/feedback',
        path: '/admin/feedback',
        pageTitle: 'Feedback',
        priority: 'low',
        status: 'new',
        adminNote: noteMarker,
        internal: true,
      },
    });
    feedbackId = String(created.body?.id ?? '');
    if (!feedbackId || created.body?.isInternal !== true) {
      throw new Error('internal feedback create returned an unexpected record');
    }
    const read = await apiRequest('admin', `/api/admin/feedback/${feedbackId}`);
    if (read.body?.message !== noteMarker || read.body?.isInternal !== true) {
      throw new Error('internal feedback could not be read after create');
    }
    const updated = await apiRequest('admin', `/api/admin/feedback/${feedbackId}`, {
      method: 'PATCH',
      requestId: updateRequestId,
      body: { priority: 'normal' },
    });
    if (updated.body?.priority !== 'normal') throw new Error('feedback update did not persist');
    await requireAudit(updateRequestId, {
      action: 'update',
      resource: 'product_feedback',
      recordId: feedbackId,
    });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    rollbackError = await captureRollback(async () => {
      if (feedbackId) {
        await apiRequest('admin', `/api/admin/feedback/${feedbackId}`, {
          method: 'DELETE',
          expected: 204,
          requestId: deleteRequestId,
        });
        await apiRequest('admin', `/api/admin/feedback/${feedbackId}`, { expected: 404 });
        await requireAudit(deleteRequestId, {
          action: 'delete',
          resource: 'product_feedback',
          recordId: feedbackId,
        });
      }
    });
    operationError = combineRollbackError(operationError, rollbackError, 'feedback');
  }
  if (operationError) throw operationError;
}
