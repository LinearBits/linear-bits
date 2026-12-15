import type {
  AIProviderDefinition,
  AIProviderIntegrationStatus,
  ProfileIntegrations,
} from '@/platform/api/profileIntegrationsApi';

export function providerStatusFor(
  status: ProfileIntegrations | null,
  definition: AIProviderDefinition,
): AIProviderIntegrationStatus {
  const saved = status?.ai?.providers.find(({ provider }) => provider === definition.id);
  if (saved) return saved;
  // Accounts that saved an OpenAI key before per-provider status existed.
  if (definition.id === 'openai' && status?.openai.configured) {
    return {
      provider: 'openai',
      configured: true,
      model: definition.defaultModel,
      active: status.ai ? status.ai.activeProvider === 'openai' : true,
      ...(status.openai.hint ? { hint: status.openai.hint } : {}),
    };
  }
  return {
    provider: definition.id,
    configured: false,
    model: definition.defaultModel,
    active: false,
  };
}
