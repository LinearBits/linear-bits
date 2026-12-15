import { listField } from '../../learnWorkflowAudit.lib.mjs';

/**
 * Billing Catalog, through a grant rule bound to a plan id that does not exist.
 *
 * Pointing the disposable rule at `workflow-<nonce>` means it can never grant
 * anything to a real subscriber even in the window between create and delete.
 */
export const step = {
  id: 'admin-billing-catalog',
  label: 'admin Billing Catalog mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyBillingCatalogAdminMutation(ctx);
    return 'grant-rule create, read, and delete';
  },
};

async function verifyBillingCatalogAdminMutation({
  apiRequest,
  captureRollback,
  combineRollbackError,
  mutationRequestId,
  nonce,
  requireAudit,
}) {
  const createRequestId = mutationRequestId('billing-catalog', 'create');
  const deleteRequestId = mutationRequestId('billing-catalog', 'delete');
  let ruleId = 0;
  let operationError;
  try {
    const created = await apiRequest('admin', '/api/admin/billing/grant-rules', {
      method: 'POST',
      requestId: createRequestId,
      body: {
        source_kind: 'plan',
        source_id: `workflow-${nonce}`,
        entitlement_key: '',
        amount: null,
        content_ref_type: '',
        content_ref_id: '',
      },
    });
    ruleId = Number(created.body?.id);
    if (!Number.isInteger(ruleId) || ruleId <= 0) {
      throw new Error('billing grant-rule create returned no id');
    }
    const catalog = await apiRequest('admin', '/api/admin/billing/catalog');
    if (!listField(catalog.body, 'grant_rules').some((row) => row.id === ruleId)) {
      throw new Error('billing grant rule could not be read after create');
    }
    await requireAudit(createRequestId, {
      action: 'billing.grant_rule_create',
      resource: 'billing_grant_rule',
      recordId: ruleId,
    });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    if (ruleId > 0) {
      rollbackError = await captureRollback(async () => {
        await apiRequest('admin', `/api/admin/billing/grant-rules/${ruleId}`, {
          method: 'DELETE',
          expected: 204,
          requestId: deleteRequestId,
        });
        const catalog = await apiRequest('admin', '/api/admin/billing/catalog');
        if (listField(catalog.body, 'grant_rules').some((row) => row.id === ruleId)) {
          throw new Error('billing grant rule remained after delete');
        }
        await requireAudit(deleteRequestId, {
          action: 'billing.grant_rule_delete',
          resource: 'billing_grant_rule',
          recordId: ruleId,
        });
      });
    }
    operationError = combineRollbackError(operationError, rollbackError, 'billing catalog');
  }
  if (operationError) throw operationError;
}
