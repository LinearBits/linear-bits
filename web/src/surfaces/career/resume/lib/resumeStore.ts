import { useCallback, useSyncExternalStore } from 'react';
import type { Item } from '@/content/types';
import {
  defaultInterviewPrepDraft,
  INTERVIEW_PREP_STORAGE_KEY,
  type InterviewLaunchQuestion,
  type InterviewPrepDraft,
} from '@/lib/interview/interviewLaunch';
import { addToIdeaBoard, type AddToIdeaBoardResult } from '@/lib/navigation/ideaBoardInbox';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { createKeyedStore } from '@/store/createKeyedStore';
import { createScratch } from '@/store/persistence/multiScratchStore';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type {
  AnswerEvaluation,
  AtsScoreBreakdown,
  InterviewQuestion,
  ResumeMapping,
} from '@/lib/resume/types';
import { generateClientExperienceQuestions, SAMPLE_RESUME } from '@/lib/resume/experienceQuestions';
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
  selectedParser: string;
  engineUsed: string;
  diagnostics?: Record<string, unknown> | undefined;
  rawText: string;
  updatedAt: number;
}

interface ResumeSkillCatalogMatch {
  demonstratedSkills: string[];
  gapSkills: string[];
  recommendedItems: Item[];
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
    selectedParser: 'unified-v1',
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

const ROLE_SKILL_HINTS: readonly { pattern: RegExp; skills: readonly string[] }[] = [
  {
    pattern: /\b(distributed|backend|staff|infrastructure|platform|systems|sre|cloud|go|rust)\b/i,
    skills: ['graphs', 'trees', 'heaps', 'hashing', 'concurrency', 'caching', 'sliding-window'],
  },
  {
    pattern: /\b(frontend|ui|react|typescript|web|product|fullstack|full-stack)\b/i,
    skills: ['arrays', 'strings', 'trees', 'recursion', 'graphs', 'two-pointers'],
  },
  {
    pattern: /\b(ml|machine learning|ai|data|analytics|search|ranking)\b/i,
    skills: ['arrays', 'heaps', 'graphs', 'dynamic-programming', 'binary-search', 'matrices'],
  },
];

function tokenizeKeywords(text: string): string[] {
  return (
    text
      .toLowerCase()
      .match(/[a-z0-9+#.-]{2,}/g)
      ?.map((token) => token.replace(/^[.-]+|[.-]+$/g, ''))
      .filter((token) => token.length >= 2) ?? []
  );
}

/**
 * Bridges a learner's ResumeMapping + Target Role + Job Description to the
 * LinearBits problem/course catalog so skill gaps become 1-click practice sets.
 */
export function matchResumeSkillGapsToCatalog(
  resume: ResumeMapping,
  targetRole: string,
  jobDescription: string,
  catalogItems: readonly Item[],
  limit = 6,
): ResumeSkillCatalogMatch {
  const resumeSkillsLower = new Set(
    (resume.skills ?? []).flatMap((skill) => [
      skill.trim().toLowerCase(),
      ...tokenizeKeywords(skill),
    ]),
  );

  const jdTokens = new Set(tokenizeKeywords(`${targetRole} ${jobDescription}`));
  for (const hint of ROLE_SKILL_HINTS) {
    if (hint.pattern.test(`${targetRole} ${jobDescription} ${resume.headline ?? ''}`)) {
      for (const skill of hint.skills) jdTokens.add(skill.toLowerCase());
    }
  }

  const demonstratedSet = new Set<string>();
  const gapSet = new Set<string>();

  for (const skill of resume.skills ?? []) {
    const clean = skill.trim();
    if (clean) demonstratedSet.add(clean);
  }

  const candidateKeywords = [
    'System Design',
    'Dynamic Programming',
    'Graphs',
    'Trees',
    'Heaps & Priority Queues',
    'Sliding Window',
    'Two Pointers',
    'Binary Search',
    'Concurrency',
    'Caching & Rate Limiting',
  ];

  for (const keyword of candidateKeywords) {
    const tokens = tokenizeKeywords(keyword);
    const onResume = tokens.some((tok) => resumeSkillsLower.has(tok));
    const inTarget = tokens.some((tok) => jdTokens.has(tok));
    if (!onResume && inTarget && gapSet.size < 6) {
      gapSet.add(keyword);
    }
  }

  // Also detect explicit JD technical terms missing from resume skills.
  const explicitTechTerms = [
    'Go',
    'Python',
    'Rust',
    'TypeScript',
    'Java',
    'C++',
    'Kafka',
    'PostgreSQL',
    'Redis',
    'Kubernetes',
    'gRPC',
    'GraphQL',
    'Terraform',
    'AWS',
  ];
  for (const term of explicitTechTerms) {
    const lower = term.toLowerCase();
    if (jdTokens.has(lower) && !resumeSkillsLower.has(lower) && gapSet.size < 8) {
      gapSet.add(term);
    }
  }

  if (gapSet.size === 0) {
    gapSet.add('Dynamic Programming');
    gapSet.add('Graphs');
    gapSet.add('System Design');
  }

  const gapTokens = new Set([...gapSet].flatMap((g) => tokenizeKeywords(g)));

  const scored: { item: Item; score: number }[] = [];
  for (const item of catalogItems) {
    if (item.kind !== 'problem' && item.kind !== 'reading') continue;
    const itemTokens = [
      ...(item.skillIds ?? []),
      ...(item.tags ?? []),
      item.topicId ?? '',
      item.courseId ?? '',
      item.title,
    ].flatMap((entry) => tokenizeKeywords(entry));

    let score = 0;
    for (const tok of itemTokens) {
      if (gapTokens.has(tok)) score += 3;
      else if (jdTokens.has(tok)) score += 2;
      else if (resumeSkillsLower.has(tok)) score += 1;
    }
    if (item.kind === 'problem' && score > 0) score += 1;
    if (score > 0) scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));

  return {
    demonstratedSkills: [...demonstratedSet].slice(0, 10),
    gapSkills: [...gapSet].slice(0, 6),
    recommendedItems: scored.slice(0, limit).map((entry) => entry.item),
  };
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
  const resume = state.resume ?? SAMPLE_RESUME;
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

/**
 * Saves the current Resume Studio experience questions and STAR guidance into a
 * dedicated Scratch Note so the learner can rehearse or split-screen it in Studio.
 */
export function saveResumeQuestionsToScratch(
  stateOrScope:
    | string
    | Pick<
        ResumeStudioPersistedState,
        'resume' | 'targetRole' | 'targetCompany' | 'questions' | 'practiceAnswers'
      >,
): string {
  const state =
    typeof stateOrScope === 'string' ? getResumeStudioState(stateOrScope) : stateOrScope;
  const resume = state.resume ?? SAMPLE_RESUME;
  const questions =
    state.questions.length > 0 ? state.questions : generateClientExperienceQuestions(resume);
  const role = state.targetRole.trim() || resume.headline?.trim() || 'Target Role';
  const company = state.targetCompany.trim();
  const title = `Resume Prep · ${role}${company ? ` @ ${company}` : ''}`;
  const lines: string[] = [
    `# ${title}`,
    '',
    `Candidate: ${resume.contact?.name || 'Unspecified'}`,
    `Skills: ${(resume.skills ?? []).join(', ') || 'None listed'}`,
    '',
    '## Tailored Experience & Behavioral Questions',
    '',
  ];
  for (const [idx, q] of questions.entries()) {
    lines.push(`### ${idx + 1}. [${q.category.toUpperCase()}] ${q.question}`);
    if (q.rationale) lines.push(`- **Why interviewers ask this:** ${q.rationale}`);
    if (q.starGuidance) lines.push(`- **STAR Guidance:** ${q.starGuidance}`);
    const draftAnswer = state.practiceAnswers[q.id]?.trim();
    if (draftAnswer) {
      lines.push(`- **My Draft Answer:** ${draftAnswer}`);
    } else if (q.sampleAnswer) {
      lines.push(`- **Model Answer:** ${q.sampleAnswer}`);
    }
    lines.push('');
  }
  const created = createScratch({
    title,
    type: 'markdown',
    content: lines.join('\n'),
    tags: ['resume', 'interview-prep'],
    pinned: true,
  });
  return created.id;
}

/**
 * Pushes recommended catalog items from a Resume skill-gap analysis onto the
 * learner's Collaboration Board (`IdeaBoard`).
 */
export function pushResumeSkillGapsToBoard(
  items: readonly Item[],
  options: { open?: 'tab' | 'same' | false } = { open: 'same' },
): AddToIdeaBoardResult {
  if (items.length === 0) {
    return addToIdeaBoard(
      {
        kind: 'app',
        type: 'resume-prep',
        id: 'resume-studio',
        title: 'Resume Skill Gap Study Plan',
      },
      options,
    );
  }
  let lastResult: AddToIdeaBoardResult = 'failed';
  items.slice(0, 5).forEach((item, index) => {
    const isLast = index === Math.min(items.length, 5) - 1;
    lastResult = addToIdeaBoard(
      { kind: 'problem', id: item.id, title: item.title },
      { open: isLast ? (options.open ?? 'same') : false },
    );
  });
  return lastResult;
}
