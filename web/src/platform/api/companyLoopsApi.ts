import { platformFetchResult, type PlatformResult } from './platformClient';

export type CompanyLoopLevel = 'junior' | 'mid' | 'senior';
export type CompanyRoundKind =
  | 'coding'
  | 'fullstack_debug'
  | 'system_design'
  | 'architecture'
  | 'behavioral';

export interface CompanyInterviewRound {
  id: string;
  companyId: string;
  level: CompanyLoopLevel;
  sortOrder: number;
  title: string;
  roundKind: CompanyRoundKind;
  durationMinutes: number;
  summary: string;
  highCut: boolean;
  highCutReason?: string;
  whatItTests: string[];
  candidateTips: string[];
  skillIds: string[];
  courseSlugs: string[];
  locked?: boolean;
  minPlan?: string;
}

export interface CompanyInterviewPlaybook {
  companyId: string;
  companyName: string;
  headline: string;
  processSummary: string;
  typicalTimeline: string;
  planTemplateId: string;
  rounds: CompanyInterviewRound[];
}

export interface CompanyLoopProgress {
  companyId: string;
  targetLevel: CompanyLoopLevel;
  completedRoundIds: string[];
  notes: string;
  updatedAt: string;
}

export interface CompanyLoopsPayload {
  playbooks: CompanyInterviewPlaybook[];
  progress: Record<string, CompanyLoopProgress>;
  hasProLoops: boolean;
}

export interface SaveCompanyLoopProgressInput {
  targetLevel: CompanyLoopLevel;
  completedRoundIds: string[];
  notes: string;
}

export function fetchCompanyLoops(
  signal?: AbortSignal,
): Promise<PlatformResult<CompanyLoopsPayload>> {
  return platformFetchResult<CompanyLoopsPayload>(
    '/api/learning/company-loops',
    signal ? { signal } : {},
  );
}

export function saveCompanyLoopProgress(
  companyId: string,
  input: SaveCompanyLoopProgressInput,
): Promise<PlatformResult<{ progress: CompanyLoopProgress }>> {
  return platformFetchResult<{ progress: CompanyLoopProgress }>(
    `/api/learning/company-loops/${encodeURIComponent(companyId)}/progress`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
  );
}
