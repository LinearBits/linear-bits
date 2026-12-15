import type { ProfileIntegrations } from '@/platform/api/profileIntegrationsApi';

/** Dispatched on `window` whenever the signed-in user connects, updates, or removes an AI key. */
export const AI_PROVIDER_CHANGED_EVENT = 'linearbits:ai-provider-changed';

export function notifyAIProviderChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(AI_PROVIDER_CHANGED_EVENT));
}

/** True when the account has at least one configured BYOK LLM provider (or legacy OpenAI key). */
export function hasConfiguredAIProvider(status: ProfileIntegrations | null | undefined): boolean {
  if (!status) return false;
  if (status.ai?.providers?.some((entry) => entry.configured)) return true;
  if (status.openai?.configured) return true;
  return false;
}
