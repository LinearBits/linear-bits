export const step = {
  id: 'admin-analytics',
  label: 'admin Product Analytics engagement report',
  needs: ['identities'],
  async run({ apiRequest }) {
    const response = await apiRequest('admin', '/api/admin/engagement');
    if (!response.body || typeof response.body !== 'object') {
      throw new Error('admin Product Analytics returned invalid data');
    }
    return 'engagement report loaded';
  },
};
