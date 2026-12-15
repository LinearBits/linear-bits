/** Default analysis engine: pure, deterministic, offline. No API keys. */
import type { AnalysisProvider } from './types';
import { analyzeResume } from './resumeAnalysis';
import { extractQuestions } from './questionExtraction';
import { suggestFollowUps } from './followUps';

export const deterministicProvider: AnalysisProvider = {
  id: 'deterministic',
  label: 'Deterministic (offline)',
  analyzeResume,
  extractQuestions,
  suggestFollowUps,
};
