export const step = {
  id: 'admin-audit',
  label: 'admin Audit log list, facets, and entry detail',
  needs: ['identities'],
  async run({ apiRequest }) {
    const page = await apiRequest('admin', '/api/admin/audit?_start=0&_end=20');
    if (!Number.isSafeInteger(page.body?.total) || page.body.total < 1) {
      throw new Error('admin Audit log has no recorded workflow actions');
    }
    const rows = page.body?.rows;
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 20) {
      throw new Error('admin Audit log page is invalid');
    }
    const facets = await apiRequest('admin', '/api/admin/audit/facets');
    if (!Array.isArray(facets.body?.actions) || !Array.isArray(facets.body?.resources)) {
      throw new Error('admin Audit log facets are invalid');
    }
    const entry = await apiRequest('admin', `/api/admin/audit/${encodeURIComponent(rows[0].id)}`);
    if (entry.body?.id !== rows[0].id || typeof entry.body?.action !== 'string') {
      throw new Error('admin Audit log entry detail is invalid');
    }
    return 'recorded actions, facets, and entry detail loaded';
  },
};
