export const step = {
  id: 'admin-jobs',
  label: 'admin Jobs pipeline and queue reads',
  needs: ['identities'],
  async run({ apiRequest }) {
    const paths = [
      '/api/jobs/admin/kpis',
      '/api/jobs/admin/ai-apply/pacing',
      '/api/jobs/admin/autoapply-stats',
      '/api/jobs/admin/outbox?kind=notification',
      '/api/jobs/admin/extension-tokens',
      '/api/jobs/admin/employer-verifications',
    ];
    for (const path of paths) {
      const response = await apiRequest('admin', path);
      if (!response.body || typeof response.body !== 'object') {
        throw new Error(`admin Jobs returned invalid data for ${path}`);
      }
    }
    return 'pipeline numbers, pacing, outbox, tokens, and employer checks loaded';
  },
};
