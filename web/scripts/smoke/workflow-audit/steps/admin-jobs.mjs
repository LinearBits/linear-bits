export const step = {
  id: 'admin-jobs',
  label: 'admin Jobs source and settings reads',
  needs: ['identities'],
  async run({ apiRequest }) {
    const paths = [
      '/api/jobs/admin/source-stats',
      '/api/jobs/admin/ingest-settings',
      '/api/jobs/sources',
    ];
    for (const path of paths) {
      const response = await apiRequest('admin', path);
      if (!response.body || typeof response.body !== 'object') {
        throw new Error(`admin Jobs returned invalid data for ${path}`);
      }
    }
    return 'source yields, ingest settings, and board sources loaded';
  },
};
