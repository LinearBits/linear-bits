/**
 * Analysis provider registry + seam. The console always resolves an engine via
 * `getConfiguredAnalysisProvider(config)`; two deterministic engines ship today
 * (default + "Thorough (local)"), so the settings "Analysis engine" select
 * renders. An LLM-backed provider is one more `PROVIDERS` entry; no caller
 * changes.
 */
import type { QuestionCategory } from '@/platform/api/interviewApi';
import type { AnalysisInput, AnalysisProvider, FollowUp } from './types';
import { deterministicProvider } from './deterministicProvider';
import { thoroughProvider } from './thoroughProvider';

const PROVIDERS: Readonly<Record<string, AnalysisProvider>> = {
  [deterministicProvider.id]: deterministicProvider,
  [thoroughProvider.id]: thoroughProvider,
};

export const DEFAULT_ANALYSIS_PROVIDER_ID = deterministicProvider.id;

export function getAnalysisProvider(id?: string | null): AnalysisProvider {
  return (id && PROVIDERS[id]) || deterministicProvider;
}

/**
 * Resolve the provider the console is currently configured to use. The tiny
 * helper every call site should adopt so the persisted `analysisProviderId`
 * actually routes: pass the console config (or anything carrying the id).
 */
export function getConfiguredAnalysisProvider(
  config?: { analysisProviderId?: string | null } | null,
): AnalysisProvider {
  return getAnalysisProvider(config?.analysisProviderId);
}

/**
 * Follow-ups for a live question, enriched with résumé insights derived from the
 * same analysis input via the given provider. This is the flow that makes the
 * résumé-gap enrichment reachable in production: when an AnalysisInput is
 * available, analyze it and thread the resulting insights into suggestFollowUps
 * (instead of every caller passing `insights: null`).
 */
export function followUpsWithInsights(
  provider: AnalysisProvider,
  question: { text: string; category: QuestionCategory },
  input?: AnalysisInput | null,
): FollowUp[] {
  const insights = input ? provider.analyzeResume(input) : null;
  return provider.suggestFollowUps(question, { insights });
}

export function listAnalysisProviders(): { id: string; label: string }[] {
  return Object.values(PROVIDERS).map((p) => ({ id: p.id, label: p.label }));
}

export type { AnalysisProvider } from './types';
export type {
  AnalysisInput,
  AnalysisMatch,
  ExtractedQuestion,
  FollowUp,
  InsightItem,
  ResumeInsights,
  ResumeMapping,
} from './types';
