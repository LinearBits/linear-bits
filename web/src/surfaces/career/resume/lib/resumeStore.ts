import { useCallback, useSyncExternalStore } from 'react';
import {
  defaultInterviewPrepDraft,
  INTERVIEW_PREP_STORAGE_KEY,
  type InterviewLaunchQuestion,
  type InterviewPrepDraft,
} from '@/lib/interview/interviewLaunch';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { createKeyedStore } from '@/store/createKeyedStore';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type {
  AnswerEvaluation,
  AtsScoreBreakdown,
  InterviewQuestion,
  ResumeMapping,
} from '@/lib/resume/types';
import { generateClientExperienceQuestions } from '@/lib/resume/experienceQuestions';
import { calculateClientAtsScore } from '@/lib/resume/resumeGrade';

export interface ResumeStudioPersistedState {
  schemaVersion: 1;
  resume: ResumeMapping | null;
  atsScore: AtsScoreBreakdown | null;
  questions: InterviewQuestion[];
  practiceAnswers: Record<string, string>;
  evaluations: Record<string, AnswerEvaluation>;
  targetRole: string;
  targetCompany: string;
  jobDescription: string;
  engineUsed: string;
  diagnostics?: Record<string, unknown> | undefined;
  rawText: string;
  updatedAt: number;
}

const DEFAULT_ROLE = 'Staff Distributed Systems Engineer';
const DEFAULT_COMPANY = '';
const DEFAULT_JD = '';

function createDefaultResumeStudioState(): ResumeStudioPersistedState {
  return {
    schemaVersion: 1,
    resume: null,
    atsScore: null,
    questions: [],
    practiceAnswers: {},
    evaluations: {},
    targetRole: DEFAULT_ROLE,
    targetCompany: DEFAULT_COMPANY,
    jobDescription: DEFAULT_JD,
    engineUsed: 'unified-v1',
    diagnostics: undefined,
    rawText: '',
    updatedAt: 0,
  };
}

const EMPTY_RESUME_STATE: ResumeStudioPersistedState = Object.freeze({
  ...createDefaultResumeStudioState(),
  questions: Object.freeze([]) as unknown as InterviewQuestion[],
  practiceAnswers: Object.freeze({}),
  evaluations: Object.freeze({}),
});

const snapshots = createKeyedStore<ResumeStudioPersistedState>({ notify: 'sync', maxEntries: 8 });

onAccountStateCleared(() => {
  snapshots.clear();
  try {
    safeLocalStorage()?.removeItem(INTERVIEW_PREP_STORAGE_KEY);
  } catch (error) {
    console.warn('[resume] could not clear persisted interview prep draft:', error);
  }
});

function normalizeScope(scope: string | null | undefined): string {
  const clean = (scope ?? '').trim();
  return clean || 'guest';
}

function isValidPersistedState(value: unknown): value is ResumeStudioPersistedState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ResumeStudioPersistedState>;
  return (
    candidate.schemaVersion === 1 &&
    (candidate.resume === null || typeof candidate.resume === 'object') &&
    (candidate.atsScore === null || typeof candidate.atsScore === 'object') &&
    Array.isArray(candidate.questions) &&
    typeof candidate.targetRole === 'string' &&
    typeof candidate.targetCompany === 'string' &&
    typeof candidate.jobDescription === 'string'
  );
}

export function getResumeStudioState(scope?: string | null): ResumeStudioPersistedState {
  const key = normalizeScope(scope);
  const cached = snapshots.get(key);
  if (cached) return cached;
  const fallback = createDefaultResumeStudioState();
  const loaded = readStorageJson(
    STORAGE_KEYS.RESUME_STUDIO_STATE(key),
    fallback,
    isValidPersistedState,
  );
  snapshots.seed(key, loaded);
  return loaded;
}

export function saveResumeStudioState(
  scope: string | null | undefined,
  updater:
    | Partial<ResumeStudioPersistedState>
    | ((prev: ResumeStudioPersistedState) => ResumeStudioPersistedState),
): ResumeStudioPersistedState {
  const key = normalizeScope(scope);
  const current = getResumeStudioState(key);
  const nextBase = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
  const next: ResumeStudioPersistedState = {
    ...nextBase,
    schemaVersion: 1,
    updatedAt: Date.now(),
  };
  writeStorageJson(STORAGE_KEYS.RESUME_STUDIO_STATE(key), next);
  snapshots.set(key, next);
  return next;
}

function resetResumeStudioState(scope?: string | null): ResumeStudioPersistedState {
  const key = normalizeScope(scope);
  const fresh = createDefaultResumeStudioState();
  removeStorageValue(STORAGE_KEYS.RESUME_STUDIO_STATE(key));
  snapshots.set(key, fresh);
  return fresh;
}

export function resetResumeStudioStoreForTests(): void {
  snapshots.clear();
}

export function useResumeStudioState(
  scope?: string | null,
): [
  ResumeStudioPersistedState,
  (
    updater:
      | Partial<ResumeStudioPersistedState>
      | ((prev: ResumeStudioPersistedState) => ResumeStudioPersistedState),
  ) => ResumeStudioPersistedState,
  () => ResumeStudioPersistedState,
] {
  const key = normalizeScope(scope);
  const subscribe = useCallback(
    (listener: () => void) => snapshots.subscribe(key, listener),
    [key],
  );
  const state = useSyncExternalStore(
    subscribe,
    () => getResumeStudioState(key),
    () => EMPTY_RESUME_STATE,
  );
  const update = useCallback(
    (
      updater:
        | Partial<ResumeStudioPersistedState>
        | ((prev: ResumeStudioPersistedState) => ResumeStudioPersistedState),
    ) => saveResumeStudioState(key, updater),
    [key],
  );
  const reset = useCallback(() => resetResumeStudioState(key), [key]);
  return [state, update, reset];
}

function mapQuestionCategory(
  category: InterviewQuestion['category'],
): InterviewLaunchQuestion['category'] {
  switch (category) {
    case 'system_design':
      return 'system-design';
    case 'behavioral':
    case 'leadership':
      return 'behavioral';
    case 'technical':
    default:
      return 'technical';
  }
}

/**
 * Seeds the Interview Room Prep Draft (`INTERVIEW_PREP_STORAGE_KEY`) with the
 * learner's Resume Studio context and tailored experience questions.
 */
export function seedInterviewPrepFromResume(
  stateOrScope:
    | string
    | Pick<
        ResumeStudioPersistedState,
        'resume' | 'targetRole' | 'targetCompany' | 'questions' | 'atsScore'
      >,
): InterviewPrepDraft {
  const state =
    typeof stateOrScope === 'string' ? getResumeStudioState(stateOrScope) : stateOrScope;
  const base = defaultInterviewPrepDraft();
  if (!state.resume) {
    return base;
  }
  const resume = state.resume;
  const atsScore = state.atsScore ?? calculateClientAtsScore(resume);
  const questions =
    state.questions.length > 0
      ? state.questions
      : generateClientExperienceQuestions(resume, {
          targetRole: state.targetRole,
          targetCompany: state.targetCompany,
        });
  const role =
    state.targetRole.trim() || resume.headline?.trim() || resume.experience?.[0]?.role || base.role;
  const company = state.targetCompany.trim() || base.company;
  const candidate = resume.contact?.name?.trim() || '';
  const questionsOverride: InterviewLaunchQuestion[] = questions.map((q, index) => ({
    id: q.id || `resume-q-${index + 1}`,
    text: q.question,
    category: mapQuestionCategory(q.category),
    asked: false,
  }));

  const draft: InterviewPrepDraft = {
    ...base,
    candidate,
    role,
    company,
    objective: `Mock interview tailored to ${candidate || 'candidate'}'s resume (ATS ${atsScore.overallScore}/100) for ${role}${company ? ` at ${company}` : ''}.`,
    durationMinutes: 60,
    focus: ['coding', 'system-design', 'behavioral'],
    ...(questionsOverride.length > 0 ? { questionsOverride } : {}),
  };

  try {
    safeLocalStorage()?.setItem(INTERVIEW_PREP_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    /* ignore storage errors */
  }
  return draft;
}
