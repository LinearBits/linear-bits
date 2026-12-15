import { listField } from '../../learnWorkflowAudit.lib.mjs';

export const step = {
  id: 'admin-access',
  label: 'admin Admin Access policy and owner write contract',
  needs: ['identities'],
  async run({ apiRequest, identities, mutationRequestId, requireAudit }) {
    const { id: ownerId, email, admin_email_domain: configuredDomain } = identities.admin;
    if (!ownerId) throw new Error('owner profile has no id');
    const ownerDomain = email?.split('@')[1]?.toLowerCase();
    if (!ownerDomain || ownerDomain !== configuredDomain) {
      throw new Error('owner email does not match the configured staff domain');
    }
    const initial = await apiRequest('admin', '/api/admin/access');
    const domains = listField(initial.body, 'allowed_domains');
    if (domains.length !== 1 || domains[0] !== ownerDomain) {
      throw new Error('admin access policy is not restricted to the configured staff domain');
    }
    const owner = listField(initial.body, 'admins').find((row) => row.id === ownerId);
    if (owner?.admin_role !== 'owner' || Object.keys(owner.admin_modules ?? {}).length !== 0) {
      throw new Error('owner access row is missing or has unexpected grants');
    }

    await apiRequest('admin', '/api/admin/access/domains', {
      method: 'PUT',
      body: { allowed_domains: [ownerDomain, `audit-unapproved.${ownerDomain}`] },
      expected: 403,
    });
    const requestId = mutationRequestId('access', 'owner-idempotent');
    const saved = await apiRequest('admin', `/api/admin/users/${encodeURIComponent(ownerId)}`, {
      method: 'PATCH',
      requestId,
      body: { admin_role: 'owner', admin_modules: {} },
    });
    if (
      saved.body?.id !== ownerId ||
      saved.body?.admin_role !== 'owner' ||
      Object.keys(saved.body?.admin_modules ?? {}).length !== 0
    ) {
      throw new Error('idempotent owner access write returned an invalid profile');
    }
    await requireAudit(requestId, {
      action: 'update',
      resource: 'profiles',
      recordId: ownerId,
    });
    const after = await apiRequest('admin', '/api/admin/access');
    if (JSON.stringify(listField(after.body, 'allowed_domains')) !== JSON.stringify(domains)) {
      throw new Error('rejected domain write changed the fixed admin access policy');
    }
    return 'fixed-domain refusal and idempotent owner access write audited';
  },
};
