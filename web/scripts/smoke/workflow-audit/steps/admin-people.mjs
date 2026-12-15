/**
 * People, through the directory and the disposable Free profile's detail.
 *
 * The directory has no write API, so the step reads a page and then the Free
 * profile's cross-product presence, asserting the detail is that profile's.
 */
export const step = {
  id: 'admin-people',
  label: 'admin People directory page and account detail',
  needs: ['identities'],
  async run({ apiRequest, identities }) {
    const page = await apiRequest('admin', '/api/admin/people?limit=5');
    const rows = page.body?.rows;
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 5) {
      throw new Error('admin People directory page is invalid');
    }
    if (typeof page.body?.nextCursor !== 'string' || typeof page.body?.erpVisible !== 'boolean') {
      throw new Error('admin People directory paging fields are invalid');
    }
    const freeId = identities.free.id;
    const detail = await apiRequest('admin', `/api/admin/people/${encodeURIComponent(freeId)}`);
    if (detail.body?.person?.profileId !== freeId || detail.body?.presence?.profileId !== freeId) {
      throw new Error('admin People detail did not load the Free profile');
    }
    return 'directory page and Free profile presence loaded';
  },
};
