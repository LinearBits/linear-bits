function validPage(body) {
  return (
    Array.isArray(body?.items) &&
    Number.isSafeInteger(body.total) &&
    body.total >= body.items.length
  );
}

export const step = {
  id: 'admin-growth',
  label: 'admin Growth promo and referral read-only reports',
  needs: ['identities'],
  async run({ apiRequest }) {
    const promo = await apiRequest('admin', '/api/admin/growth/promo-codes/overview?days=7');
    if (
      promo.body?.days !== 7 ||
      !Number.isSafeInteger(promo.body.stats?.started) ||
      !Array.isArray(promo.body.series) ||
      promo.body.series.length !== 7
    ) {
      throw new Error('admin Growth promo overview returned invalid data');
    }

    const codes = await apiRequest('admin', '/api/admin/growth/promo-codes?status=all');
    if (!validPage(codes.body))
      throw new Error('admin Growth promo code list returned invalid data');

    const referrals = await apiRequest('admin', '/api/admin/growth/referrals/overview?days=7');
    if (
      !Number.isSafeInteger(referrals.body?.funnel?.visits) ||
      !Number.isSafeInteger(referrals.body?.totals?.codes) ||
      !Array.isArray(referrals.body.series) ||
      referrals.body.series.length !== 7 ||
      !Array.isArray(referrals.body.top_referrers)
    ) {
      throw new Error('admin Growth referral overview returned invalid data');
    }

    const claims = await apiRequest(
      'admin',
      '/api/admin/growth/referrals?status=all&_start=0&_end=1',
    );
    if (!validPage(claims.body)) throw new Error('admin Growth claim list returned invalid data');

    const settings = await apiRequest('admin', '/api/admin/growth/referrals/settings');
    if (
      typeof settings.body?.enabled !== 'boolean' ||
      !Array.isArray(settings.body.milestones) ||
      typeof settings.body.share_message !== 'string'
    ) {
      throw new Error('admin Growth program settings returned invalid data');
    }
    return 'promo codes, referrals, funnel, leaderboard, and settings loaded';
  },
};
