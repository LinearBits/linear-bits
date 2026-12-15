export const AI_PROVIDER_LABELS = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Google Gemini',
  xai: 'xAI',
  mistral: 'Mistral',
  groq: 'Groq',
  openrouter: 'OpenRouter',
} as const;

export type AIProviderId = keyof typeof AI_PROVIDER_LABELS;

export function aiProviderLabel(id: string): string {
  if (id === 'platform') return 'LinearBits AI';
  return Object.hasOwn(AI_PROVIDER_LABELS, id) ? AI_PROVIDER_LABELS[id as AIProviderId] : id;
}
