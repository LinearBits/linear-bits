export const step = {
  id: 'admin-erp-platform',
  label: 'admin ERP Platform runtime and tenant inventory',
  needs: ['identities'],
  async run({ apiRequest }) {
    const { body } = await apiRequest('admin', '/api/erp/admin/overview');
    if (
      !body ||
      typeof body !== 'object' ||
      typeof body.mounted !== 'boolean' ||
      typeof body.enabled !== 'boolean' ||
      typeof body.canManage !== 'boolean' ||
      !Array.isArray(body.tenants)
    ) {
      throw new Error('admin ERP Platform returned an invalid overview');
    }
    return `mounted=${body.mounted}, enabled=${body.enabled}, ${body.tenants.length} tenant(s)`;
  },
};
