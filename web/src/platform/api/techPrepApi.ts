import { platformFetchResult, type PlatformResult } from './platformClient';

export type TechPrepMastery = 'not_started' | 'studying' | 'mastered';
type TechPrepDrillMode = 'quiz' | 'flashcard' | 'timed_drill' | 'incident';
type TechStudyPackKind = 'skill' | 'interview' | 'incident';

export interface TechStudyPackItem {
  id: string;
  skillId: string;
  kind: TechStudyPackKind;
  label: string;
}

export interface TechPrepProfile {
  categoryOrder: string[];
  studyPackItems: TechStudyPackItem[];
  updatedAt?: string;
}

export interface TechPrepSkillState {
  skillId: string;
  mastery: TechPrepMastery;
  starred: boolean;
  flashcardsReviewed: number;
  incidentsSolved: number;
  practicedQuestionIds?: string[];
  notes: string;
  updatedAt: string;
}

interface TechPrepAttempt {
  id: string;
  skillId: string;
  mode: TechPrepDrillMode;
  score: number;
  total: number;
  durationSeconds: number;
  createdAt: string;
}

export interface TechPrepSkillStats {
  skillId: string;
  attemptCount: number;
  bestScorePct: number;
  latestScorePct: number;
  lastAttemptAt?: string;
}

export interface TechPrepStatePayload {
  profile: TechPrepProfile;
  skills: TechPrepSkillState[];
  recentAttempts: TechPrepAttempt[];
  statsBySkill: Record<string, TechPrepSkillStats>;
}

export interface SaveTechPrepProfileInput {
  categoryOrder: string[];
  studyPackItems: TechStudyPackItem[];
}

export interface SaveTechPrepSkillInput {
  mastery: TechPrepMastery;
  starred: boolean;
  flashcardsReviewed: number;
  incidentsSolved: number;
  practicedQuestionIds?: string[];
  notes: string;
}

export interface ToggleTechPrepQuestionInput {
  skillId: string;
  questionId: string;
  practiced: boolean;
}

export interface EvaluateSkillAnswerInput {
  skillId: string;
  questionId?: string;
  kind?: string;
  question: string;
  keyPoints?: string[];
  modelAnswer?: string;
  answer: string;
}

export interface SkillAnswerEvaluationResult {
  score: number;
  verdict: 'Strong' | 'Solid' | 'Developing' | 'Needs Depth';
  coveredPoints: string[];
  missedPoints: string[];
  matchedTerms: string[];
  starPresent: {
    situation: boolean;
    task: boolean;
    action: boolean;
    result: boolean;
  };
  feedback: string;
  improvedAnswer: string;
}

export interface RecordTechPrepAttemptInput {
  skillId: string;
  mode: TechPrepDrillMode;
  score: number;
  total: number;
  durationSeconds: number;
}

export function fetchTechPrepState(
  signal?: AbortSignal,
): Promise<PlatformResult<TechPrepStatePayload>> {
  return platformFetchResult<TechPrepStatePayload>(
    '/api/learning/tech-prep/state',
    signal ? { signal } : {},
  );
}

export function saveTechPrepProfile(
  input: SaveTechPrepProfileInput,
): Promise<PlatformResult<{ profile: TechPrepProfile }>> {
  return platformFetchResult<{ profile: TechPrepProfile }>('/api/learning/tech-prep/profile', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function saveTechPrepSkillState(
  skillId: string,
  input: SaveTechPrepSkillInput,
): Promise<PlatformResult<{ skill: TechPrepSkillState }>> {
  return platformFetchResult<{ skill: TechPrepSkillState }>(
    `/api/learning/tech-prep/skills/${encodeURIComponent(skillId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
  );
}

export interface TechPrepAttemptResult {
  attempt: TechPrepAttempt;
  stats: TechPrepSkillStats;
  skill?: TechPrepSkillState;
}

export function recordTechPrepAttempt(
  input: RecordTechPrepAttemptInput,
): Promise<PlatformResult<TechPrepAttemptResult>> {
  return platformFetchResult<TechPrepAttemptResult>('/api/learning/tech-prep/attempts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function toggleTechPrepQuestion(
  input: ToggleTechPrepQuestionInput,
): Promise<PlatformResult<{ skill: TechPrepSkillState }>> {
  return platformFetchResult<{ skill: TechPrepSkillState }>('/api/learning/tech-prep/questions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function evaluateTechSkillAnswer(
  input: EvaluateSkillAnswerInput,
  signal?: AbortSignal,
): Promise<PlatformResult<SkillAnswerEvaluationResult>> {
  return platformFetchResult<SkillAnswerEvaluationResult>('/api/tech-skills/skill-prep/evaluate', {
    method: 'POST',
    body: JSON.stringify(input),
    ...(signal ? { signal } : {}),
  });
}
