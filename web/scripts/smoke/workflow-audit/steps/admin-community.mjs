export const step = {
  id: 'admin-community',
  label: 'admin Community comment and reaction overview',
  needs: ['identities'],
  async run({ apiRequest }) {
    const response = await apiRequest('admin', '/api/admin/community/overview');
    if (!response.body || typeof response.body !== 'object') {
      throw new Error('admin Community overview returned invalid data');
    }
    return 'comment and reaction overview loaded';
  },
};
