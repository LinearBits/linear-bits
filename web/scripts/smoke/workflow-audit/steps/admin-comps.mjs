import { listField } from '../../learnWorkflowAudit.lib.mjs';

/**
 * Free Access, through a comp grant on the disposable Free account and its
 * revocation.
 *
 * This is the most invasive mutation in the sweep — it moves a real account
 * onto a paid plan — so it refuses to start unless local mail delivery is
 * unconfigured and the account's billing state is provably untouched, and the
 * rollback asserts the plan, the subscription status, and the period end are
 * all back to exactly what they were.
 */
export const step = {
  id: 'admin-comps',
  label: 'admin Free Access mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyCompsAdminMutation(ctx.identities.free, ctx);
    return 'existing Free-account comp grant and revoke lifecycle';
  },
};

async function verifyCompsAdminMutation(
  freeIdentity,
  {
    apiRequest,
    captureRollback,
    combineRollbackError,
    mutationRequestId,
    noteMarker,
    requireAudit,
  },
) {
  if (!freeIdentity.email) throw new Error('Free profile has no email for comp lifecycle');
  const registry = await apiRequest('admin', '/api/admin/templates');
  if (registry.body?.delivery?.configured === true) {
    throw new Error('comp mutation refused because local mail delivery is configured');
  }
  const initial = await apiRequest('admin', `/api/admin/users/${freeIdentity.id}/billing`);
  const baseline = {
    plan: String(initial.body?.plan_id ?? ''),
    status: String(initial.body?.subscription_status ?? ''),
    period: initial.body?.current_period_end ?? null,
  };
  if (baseline.plan !== 'free' || baseline.status !== 'none' || baseline.period) {
    throw new Error('Free profile billing is not clean enough for a reversible comp');
  }
  const createRequestId = mutationRequestId('comps', 'create');
  const revokeRequestId = mutationRequestId('comps', 'revoke');
  const note = `${noteMarker}-comp`;
  let compId = '';
  let operationError;
  try {
    const created = await apiRequest('admin', '/api/admin/comps', {
      method: 'POST',
      requestId: createRequestId,
      body: { email: freeIdentity.email, duration: 'week', plan_id: 'pro', note },
    });
    compId = String(created.body?.id ?? '');
    if (!compId || created.body?.applied !== true || created.body?.status !== 'active') {
      throw new Error('comp lifecycle did not apply to the existing Free account');
    }
    const rows = await apiRequest('admin', '/api/admin/comps');
    if (
      !listField(rows.body, 'comps').some((row) => row.id === compId && row.status === 'active')
    ) {
      throw new Error('active comp could not be read after create');
    }
    await requireAudit(createRequestId, {
      action: 'billing_change',
      resource: 'profiles',
      recordId: freeIdentity.id,
    });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    rollbackError = await captureRollback(async () => {
      const rows = await apiRequest('admin', '/api/admin/comps');
      const owned = listField(rows.body, 'comps').find(
        (row) => row.id === compId || (row.note === note && row.email === freeIdentity.email),
      );
      if (owned?.status === 'active' || owned?.status === 'pending') {
        compId = String(owned.id);
        await apiRequest('admin', `/api/admin/comps/${encodeURIComponent(compId)}/revoke`, {
          method: 'POST',
          requestId: revokeRequestId,
        });
        await requireAudit(revokeRequestId, {
          action: 'billing_change',
          resource: 'profiles',
          recordId: freeIdentity.id,
        });
        await requireAudit(revokeRequestId, {
          action: 'billing_change',
          resource: 'comp_invitations',
          recordId: compId,
        });
      }
      const restored = await apiRequest('admin', `/api/admin/users/${freeIdentity.id}/billing`);
      if (
        restored.body?.plan_id !== baseline.plan ||
        String(restored.body?.subscription_status ?? '') !== baseline.status ||
        (restored.body?.current_period_end ?? null) !== baseline.period
      ) {
        throw new Error('comp revoke did not restore the Free billing state');
      }
      if (compId) {
        const after = await apiRequest('admin', '/api/admin/comps');
        if (
          !listField(after.body, 'comps').some(
            (row) => row.id === compId && row.status === 'revoked',
          )
        ) {
          throw new Error('comp ledger did not retain the revoked disposition');
        }
      }
    });
    operationError = combineRollbackError(operationError, rollbackError, 'comps');
  }
  if (operationError) throw operationError;
}
