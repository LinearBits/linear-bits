import { listField } from '../../learnWorkflowAudit.lib.mjs';

/**
 * Interview ops, through a scheduling availability override.
 *
 * The override is placed on a far-future date nobody has claimed, derived from
 * the run nonce, so two audits against the same database cannot fight over one
 * day — and so a failed rollback is visible as a stranded 2099 row rather than
 * as a real closed day in someone's calendar.
 */
export const step = {
  id: 'admin-interview',
  label: 'admin Interview ops mutation, audit, and rollback',
  needs: ['identities'],
  async run(ctx) {
    await verifyInterviewAdminMutation(ctx.identities.admin, ctx);
    return 'availability override create, read, and delete';
  },
};

async function verifyInterviewAdminMutation(
  adminIdentity,
  { apiRequest, captureRollback, combineRollbackError, mutationRequestId, nonce, requireAudit },
) {
  const createRequestId = mutationRequestId('interview', 'create');
  const deleteRequestId = mutationRequestId('interview', 'delete');
  const baseline = await apiRequest(
    'admin',
    `/api/admin/scheduling/availability?owner_profile_id=${encodeURIComponent(adminIdentity.id)}`,
  );
  const onDate = unusedFutureDate(listField(baseline.body, 'overrides'), nonce);
  let overrideId = '';
  let operationError;
  try {
    const changed = await apiRequest('admin', '/api/admin/scheduling/availability/overrides', {
      method: 'POST',
      requestId: createRequestId,
      body: {
        ownerProfileId: adminIdentity.id,
        onDate,
        available: false,
        reason: `Disposable workflow audit ${nonce}`,
      },
    });
    overrideId = String(
      listField(changed.body, 'overrides').find((row) => row.onDate === onDate)?.id ?? '',
    );
    if (!overrideId) throw new Error('scheduling override create returned no matching row');
    await requireAudit(createRequestId, {
      action: 'update',
      resource: 'scheduling_availability_override',
      recordId: overrideId,
    });
  } catch (error) {
    operationError = error;
  } finally {
    let rollbackError;
    rollbackError = await captureRollback(async () => {
      if (!overrideId) {
        const current = await apiRequest(
          'admin',
          `/api/admin/scheduling/availability?owner_profile_id=${encodeURIComponent(adminIdentity.id)}`,
        );
        overrideId = String(
          listField(current.body, 'overrides').find((row) => row.onDate === onDate)?.id ?? '',
        );
      }
      if (overrideId) {
        const restored = await apiRequest(
          'admin',
          `/api/admin/scheduling/availability/overrides/${encodeURIComponent(overrideId)}`,
          {
            method: 'DELETE',
            requestId: deleteRequestId,
            body: {
              ownerProfileId: adminIdentity.id,
              reason: `Restore disposable workflow audit ${nonce}`,
            },
          },
        );
        if (listField(restored.body, 'overrides').some((row) => row.id === overrideId)) {
          throw new Error('scheduling override remained after delete');
        }
        await requireAudit(deleteRequestId, {
          action: 'delete',
          resource: 'scheduling_availability_override',
          recordId: overrideId,
        });
      }
    });
    operationError = combineRollbackError(operationError, rollbackError, 'interview');
  }
  if (operationError) throw operationError;
}

function unusedFutureDate(overrides, nonce) {
  const used = new Set(overrides.map((row) => row.onDate));
  const offset = Number.parseInt(nonce.slice(0, 6), 16) % 300;
  for (let step = 0; step < 366; step += 1) {
    const date = new Date(Date.UTC(2099, 0, 1 + offset + step)).toISOString().slice(0, 10);
    if (!used.has(date)) return date;
  }
  throw new Error('could not allocate a disposable scheduling date');
}
