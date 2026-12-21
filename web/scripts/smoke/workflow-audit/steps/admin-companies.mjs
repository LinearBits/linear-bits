export const step = {
  id: 'admin-companies',
  label: 'admin Company Plans read-only reports',
  needs: ['identities'],
  async run({ apiRequest }) {
    const companies = await apiRequest('admin', '/api/admin/enterprise/companies');
    if (!Array.isArray(companies.body?.companies)) {
      throw new Error('admin company list returned invalid data');
    }

    const pricing = await apiRequest('admin', '/api/admin/enterprise/pricing');
    if (typeof pricing.body?.stripe_ready !== 'boolean' || !Array.isArray(pricing.body.prices)) {
      throw new Error('admin seat pricing returned invalid data');
    }
    return 'company list and seat prices loaded';
  },
};
