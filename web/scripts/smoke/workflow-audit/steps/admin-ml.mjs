export const step = {
  id: 'admin-ml',
  label: 'owner ML Lab model catalog read',
  needs: ['identities'],
  async run({ apiRequest }) {
    const response = await apiRequest('admin', '/api/learning/ml/staff/models');
    const body = response.body;
    if (body?.available === false && typeof body.reason === 'string' && body.reason.trim()) {
      return 'ML Lab reported service unavailability';
    }
    if (
      body?.available !== true ||
      (body.models !== null && !Array.isArray(body.models)) ||
      (Array.isArray(body.models) &&
        body.models.some(
          (model) =>
            typeof model?.module !== 'string' ||
            typeof model?.version !== 'string' ||
            !model.metadata ||
            typeof model.metadata !== 'object',
        ))
    ) {
      throw new Error('owner ML Lab model catalog returned invalid data');
    }
    return `${body.models?.length ?? 0} self-owned model artifacts loaded`;
  },
};
