import { listField } from '../../learnWorkflowAudit.lib.mjs';

/**
 * Pages & Docs, through a disposable draft page.
 *
 * The rollback re-finds the page by slug when the create assertion is what
 * failed, because a create that succeeded and then failed its read-back would
 * otherwise strand a published-path row that the next run collides with.
 */
export const step = {
  id: 'admin-pages',
  label: 'admin Pages & Docs mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyPagesAdminMutation(ctx);
    return 'draft page create, read, update, and delete';
  },
};

async function verifyPagesAdminMutation({
  apiRequest,
  captureRollback,
  combineRollbackError,
  mutationRequestId,
  nonce,
  noteMarker,
  requireAudit,
}) {
  const slug = `workflow-${nonce}`;
  const createRequestId = mutationRequestId('pages', 'create');
  const updateRequestId = mutationRequestId('pages', 'update');
  const deleteRequestId = mutationRequestId('pages', 'delete');
  let pageId = '';
  let operationError;
  try {
    const created = await apiRequest('admin', '/api/admin/pages', {
      method: 'POST',
      expected: 201,
      requestId: createRequestId,
      body: {
        slug,
        title: 'Disposable workflow page',
        summary: noteMarker,
        content: { version: 1, root: [] },
      },
    });
    pageId = String(created.body?.id ?? '');
    if (!pageId || created.body?.slug !== slug || !created.body?.updated_at) {
      throw new Error('page create returned an incomplete draft');
    }
    const read = await apiRequest('admin', `/api/admin/pages/${pageId}`);
    if (read.body?.slug !== slug || read.body?.summary !== noteMarker) {
      throw new Error('page could not be read after create');
    }
    await requireAudit(createRequestId, { action: 'create', resource: 'pages', recordId: pageId });
    const editedSummary = `${noteMarker}-edited`;
    const updated = await apiRequest('admin', `/api/admin/pages/${pageId}`, {
      method: 'PUT',
      requestId: updateRequestId,
      body: {
        slug,
        title: 'Disposable workflow page edited',
        summary: editedSummary,
        content: { version: 1, root: [] },
        expected_updated_at: read.body?.updated_at,
      },
    });
    if (updated.body?.summary !== editedSummary) {
      throw new Error('page update returned the old draft');
    }
    const edited = await apiRequest('admin', `/api/admin/pages/${pageId}`);
    if (edited.body?.summary !== editedSummary) {
      throw new Error('page edit did not persist');
    }
    await requireAudit(updateRequestId, { action: 'update', resource: 'pages', recordId: pageId });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    rollbackError = await captureRollback(async () => {
      if (!pageId) {
        const rows = await apiRequest('admin', '/api/admin/pages');
        pageId = String(listField(rows.body, 'rows').find((row) => row.slug === slug)?.id ?? '');
      }
      if (pageId) {
        const current = await apiRequest('admin', `/api/admin/pages/${pageId}`);
        await apiRequest('admin', `/api/admin/pages/${pageId}`, {
          method: 'DELETE',
          expected: 204,
          requestId: deleteRequestId,
          body: { expected_updated_at: current.body?.updated_at },
        });
        await apiRequest('admin', `/api/admin/pages/${pageId}`, { expected: 404 });
        await requireAudit(deleteRequestId, {
          action: 'delete',
          resource: 'pages',
          recordId: pageId,
        });
      }
    });
    operationError = combineRollbackError(operationError, rollbackError, 'pages');
  }
  if (operationError) throw operationError;
}
