export const step = {
  id: 'admin-system',
  label: 'admin System operational read panels',
  needs: ['identities'],
  async run({ apiRequest }) {
    const paths = [
      '/api/admin/system/jobs',
      '/api/admin/system/mail?_start=0&_end=1',
      '/api/admin/system/webhooks?_start=0&_end=1&provider=stripe',
      '/api/admin/system/webhooks?_start=0&_end=1&provider=resend',
      '/api/admin/system/alerts?_start=0&_end=1',
      '/api/admin/system/ai-spend?days=7',
    ];
    for (const path of paths) {
      const response = await apiRequest('admin', path);
      if (!response.body || typeof response.body !== 'object') {
        throw new Error(`admin System returned invalid data for ${path}`);
      }
    }
    return 'jobs, mail, webhooks, alerts, and AI spend loaded';
  },
};
