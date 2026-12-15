export const step = {
  id: 'admin-extensions',
  label: 'admin Modules health and flag inventory',
  needs: ['identities'],
  async run({ apiRequest }) {
    const { body } = await apiRequest('admin', '/api/admin/modules');
    if (
      !body ||
      typeof body !== 'object' ||
      !Array.isArray(body.modules) ||
      !Array.isArray(body.flags) ||
      typeof body.storeAvailable !== 'boolean'
    ) {
      throw new Error('admin Modules returned an invalid inventory');
    }
    const unhealthy = body.modules
      .filter((module) => module.hasHealth && module.healthy === false)
      .map((module) => module.name);
    if (unhealthy.length > 0) {
      throw new Error(`extension modules report unhealthy: ${unhealthy.join(', ')}`);
    }
    for (const flag of body.flags) {
      if (typeof flag.key !== 'string' || !flag.key.startsWith('ext_')) {
        throw new Error(`admin Modules listed a non-extension flag: ${String(flag.key)}`);
      }
    }
    return `${body.modules.length} API module(s), ${body.flags.length} ext_* flag(s) loaded`;
  },
};
