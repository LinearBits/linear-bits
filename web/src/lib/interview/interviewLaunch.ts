import type { InterviewSettings } from '@/lib/session';
import { clamp } from '@/lib/utils/clamp';

export type InterviewFocus = 'coding' | 'system-design' | 'behavioral';
type InterviewQuestionCategory =
  | 'general'
  | 'technical'
  | 'behavioral'
  | 'system-design'
  | 'coding';

export interface InterviewPrepDraft {
  candidate: string;
  role: string;
  company: string;
  objective: string;
  durationMinutes: number;
  focus: InterviewFocus[];
  autoRecord: boolean;
  settings: InterviewSettings;
  /**
   * "Detach & edit" forks: when set, the launch config uses these instead of
   * regenerating from duration/focus — so later toggles never clobber manual
   * edits. Absent = fully auto (current behavior).
   */
  agendaOverride?: InterviewAgendaItem[];
  questionsOverride?: InterviewLaunchQuestion[];
  /**
   * The saved draft board this prep belongs to (a booking's Prep interview):
   * the launch opens it instead of creating another board.
   */
  sessionId?: string;
}

export interface InterviewAgendaItem {
  id: string;
  label: string;
  detail: string;
  minutes: number;
  focus?: InterviewFocus;
}

export interface InterviewBrief {
  candidate: string;
  role: string;
  company: string;
  objective: string;
  durationMinutes: number;
  focus: InterviewFocus[];
  agenda: InterviewAgendaItem[];
}

export interface InterviewLaunchQuestion {
  id: string;
  text: string;
  category: InterviewQuestionCategory;
  asked: boolean;
}

interface InterviewLaunchRubricCriterion {
  id: string;
  label: string;
  score: number;
  comment: string;
}

export interface InterviewLaunchConfig {
  title: string;
  durationMinutes: number;
  questions: InterviewLaunchQuestion[];
  rubric: InterviewLaunchRubricCriterion[];
  notes: string;
  brief: InterviewBrief;
  autoRecord: boolean;
  settings: InterviewSettings;
  /** A saved draft board to launch (see `InterviewPrepDraft.sessionId`). */
  sessionId?: string;
}

export const INTERVIEW_PREP_STORAGE_KEY = 'interview-studio-prep-v2';

const FOCUS_LABEL: Record<InterviewFocus, string> = {
  coding: 'Coding exercise',
  'system-design': 'System design',
  behavioral: 'Behavioral deep dive',
};

const QUESTION_BANK: Record<
  InterviewFocus,
  Array<{ text: string; category: InterviewQuestionCategory }>
> = {
  coding: [
    { text: 'Talk through your approach and the trade-offs before coding.', category: 'coding' },
    { text: 'What edge cases and failure modes should we test?', category: 'coding' },
    { text: 'How would you improve the solution for production scale?', category: 'technical' },
  ],
  'system-design': [
    {
      text: 'Clarify the requirements, constraints, and success criteria.',
      category: 'system-design',
    },
    {
      text: 'Walk through the architecture and the highest-risk trade-offs.',
      category: 'system-design',
    },
    { text: 'How does the design fail, recover, and remain observable?', category: 'technical' },
  ],
  behavioral: [
    {
      text: 'Tell me about a difficult decision you owned and what changed afterward.',
      category: 'behavioral',
    },
    {
      text: 'Describe a disagreement you resolved across a team boundary.',
      category: 'behavioral',
    },
    { text: 'What feedback changed how you work?', category: 'behavioral' },
  ],
};

const DEFAULT_DURATION_MINUTES = 45;

export function defaultInterviewPrepDraft(): InterviewPrepDraft {
  return {
    candidate: '',
    role: 'Software Engineer',
    company: '',
    objective: 'Assess problem solving, communication, and readiness for the role.',
    durationMinutes: DEFAULT_DURATION_MINUTES,
    focus: ['coding', 'behavioral'],
    autoRecord: true,
    settings: {
      hideHints: true,
      hideSolutions: true,
      guestCanEditBoard: true,
      guestCanEditCode: true,
      guestCanMoveNodes: false,
    },
  };
}

export function interviewPrepDraftForJob(role: string, company: string): InterviewPrepDraft {
  const draft = defaultInterviewPrepDraft();
  const cleanRole = role.trim() || draft.role;
  const cleanCompany = company.trim();
  return {
    ...draft,
    role: cleanRole,
    company: cleanCompany,
    objective: `Practice high-signal technical, system-design, and behavioral answers for the ${cleanRole}${cleanCompany ? ` role at ${cleanCompany}` : ' role'}.`,
    durationMinutes: 60,
    focus: ['coding', 'system-design', 'behavioral'],
  };
}

/**
 * The prep for a saved draft board (a booking's Prep interview, or a draft My
 * interviews lists): launching it opens that board (`sessionId`).
 */
export function interviewPrepDraftForBoard(
  sessionId: string,
  board: { role?: string; company?: string; candidate?: string },
): InterviewPrepDraft {
  return {
    ...interviewPrepDraftForJob(board.role ?? '', board.company ?? ''),
    candidate: board.candidate?.trim() ?? '',
    sessionId,
  };
}

/** Whether the stored prep (raw JSON) already belongs to board `sessionId`. */
export function prepNamesBoard(stored: unknown, sessionId: string): boolean {
  return (
    !!stored &&
    typeof stored === 'object' &&
    (stored as { sessionId?: unknown }).sessionId === sessionId
  );
}

/**
 * Whether the stored prep (raw JSON) is a host's unsaved prep for a new board:
 * it names no board and holds something beyond the defaults, so replacing it
 * loses work that exists nowhere else.
 */
export function prepHasUnsavedWork(stored: unknown): boolean {
  if (!stored || typeof stored !== 'object') return false;
  const prep = stored as Record<string, unknown>;
  if (prep.sessionId) return false;
  const base = defaultInterviewPrepDraft();
  const filled = (value: unknown) => typeof value === 'string' && value.trim() !== '';
  const changed = (value: unknown, fallback: string) =>
    typeof value === 'string' && value.trim() !== '' && value !== fallback;
  return (
    filled(prep.candidate) ||
    filled(prep.company) ||
    changed(prep.role, base.role) ||
    changed(prep.objective, base.objective) ||
    Array.isArray(prep.agendaOverride) ||
    Array.isArray(prep.questionsOverride)
  );
}

export function buildInterviewAgenda(
  durationMinutes: number,
  focus: InterviewFocus[],
): InterviewAgendaItem[] {
  // A draft restored from storage can carry NaN; clamping NaN yields NaN, which
  // would turn every agenda slot (and the launch duration) into NaN minutes.
  const duration = clamp(
    Math.round(Number.isFinite(durationMinutes) ? durationMinutes : DEFAULT_DURATION_MINUTES),
    30,
    90,
  );
  // Repeated focus entries would mint duplicate `focus-*` agenda ids.
  const selected = focus.length > 0 ? [...new Set(focus)] : (['coding'] as InterviewFocus[]);
  const intro = duration >= 60 ? 7 : 5;
  const context = duration >= 60 ? 8 : 5;
  const candidateQuestions = duration >= 60 ? 10 : 7;
  const close = 3;
  const workingMinutes = duration - intro - context - candidateQuestions - close;
  const base = Math.floor(workingMinutes / selected.length);
  let remainder = workingMinutes % selected.length;

  const core = selected.map((item) => {
    const minutes = base + (remainder-- > 0 ? 1 : 0);
    return {
      id: `focus-${item}`,
      label: FOCUS_LABEL[item],
      detail:
        item === 'coding'
          ? 'Reasoning, implementation, tests, and trade-offs'
          : item === 'system-design'
            ? 'Requirements, architecture, risks, and operations'
            : 'Evidence, impact, reflection, and growth',
      minutes,
      focus: item,
    };
  });

  return [
    {
      id: 'welcome',
      label: 'Welcome & frame',
      detail: 'Set expectations and create context',
      minutes: intro,
    },
    {
      id: 'context',
      label: 'Candidate context',
      detail: 'Experience, goals, and role alignment',
      minutes: context,
    },
    ...core,
    {
      id: 'candidate-questions',
      label: 'Candidate questions',
      detail: 'Leave real space for their evaluation of the team',
      minutes: candidateQuestions,
    },
    {
      id: 'close',
      label: 'Close & next steps',
      detail: 'Explain the decision process and timeline',
      minutes: close,
    },
  ];
}

export function buildInterviewLaunchConfig(draft: InterviewPrepDraft): InterviewLaunchConfig {
  const candidate = draft.candidate.trim();
  const role = draft.role.trim() || 'Interview';
  const company = draft.company.trim();
  const objective = draft.objective.trim();
  const focus =
    draft.focus.length > 0 ? [...new Set(draft.focus)] : (['coding'] as InterviewFocus[]);
  const agenda =
    draft.agendaOverride && draft.agendaOverride.length > 0
      ? draft.agendaOverride
      : buildInterviewAgenda(draft.durationMinutes, focus);
  const title = candidate
    ? `${candidate} — ${role}${company ? ` at ${company}` : ''}`
    : `${role}${company ? ` at ${company}` : ''} interview`;
  // A detached bank is respected even when emptied — the host chose that.
  const questions =
    draft.questionsOverride ??
    focus.flatMap((item) =>
      QUESTION_BANK[item].map((question, index) => ({
        id: `${item}-${index + 1}`,
        text: question.text,
        category: question.category,
        asked: false,
      })),
    );
  const rubricLabels = [
    'Problem solving',
    'Communication',
    ...(focus.includes('coding') ? ['Code quality'] : []),
    ...(focus.includes('system-design') ? ['Systems thinking'] : []),
    'Technical depth',
    'Role alignment',
  ];
  const rubric = rubricLabels.map((label) => ({
    id: `rubric-${label.toLowerCase().split(' ').join('-')}`,
    label,
    score: 0,
    comment: '',
  }));
  const notes = [
    '# Interview brief',
    `Candidate: ${candidate || 'Not specified'}`,
    `Role: ${role}`,
    `Company: ${company || 'Not specified'}`,
    `Objective: ${objective || 'Assess role readiness with consistent evidence.'}`,
    `Focus: ${focus.map((item) => FOCUS_LABEL[item]).join(', ')}`,
    '',
    '## Private interviewer notes',
    '- Signals to follow up on:',
    '- Evidence for the scorecard:',
    '- Candidate questions and commitments:',
  ].join('\n');

  const durationMinutes = agenda.reduce((total, item) => total + item.minutes, 0);
  return {
    title,
    durationMinutes,
    questions,
    rubric,
    notes,
    brief: {
      candidate,
      role,
      company,
      objective,
      durationMinutes,
      focus,
      agenda,
    },
    autoRecord: draft.autoRecord,
    settings: { ...draft.settings },
    ...(draft.sessionId ? { sessionId: draft.sessionId } : {}),
  };
}
