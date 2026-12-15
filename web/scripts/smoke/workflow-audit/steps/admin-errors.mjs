export const step = {
  id: 'admin-errors',
  label: 'admin error reporting inbox reads',
  needs: ['identities'],
  async run({ apiRequest }) {
    const { body } = await apiRequest(
      'admin',
      '/api/admin/client-errors?window=24h&_start=0&_end=1&status=open',
    );
    if (!Array.isArray(body?.rows) || !Number.isSafeInteger(body.total) || body.total < 0) {
      throw new Error('admin error inbox returned invalid data');
    }
    return 'browser and backend error inbox loaded';
  },
};
