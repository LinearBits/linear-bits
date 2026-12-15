import { getInterviewCompany } from '@/content/interviewCompanies';
import {
  BIGO_CITY_CAST_SUMMARY_BY_ID,
  type BigOCityGuideId,
} from '@/lib/memory/bigOCityCastSummary';

export type RoleFocus = 'general' | 'frontend' | 'backend' | 'data' | 'mobile';
export type ExperienceLevel = 'early' | 'mid' | 'senior';

/** Why the learner is here — answered once on the `/start` walk. Empty = never asked. */
export type LearningGoal = 'loop' | 'first' | 'sharp' | 'curious' | '';
/** How far out the interview is, as a bucket rather than a date. Empty = never asked. */
export type PrepWindow = 'sprint' | 'month' | 'quarter' | 'open' | '';

export type CompanionId = BigOCityGuideId;
export const DEFAULT_COMPANION_ID: CompanionId = 'buffer';

const COMPANION_VOICES = ['coach', 'story', 'quiet'] as const;
export type CompanionVoice = (typeof COMPANION_VOICES)[number];
const DEFAULT_COMPANION_VOICE: CompanionVoice = 'coach';

const LEARNING_GOALS: readonly Exclude<LearningGoal, ''>[] = ['loop', 'first', 'sharp', 'curious'];
const PREP_WINDOWS: readonly Exclude<PrepWindow, ''>[] = ['sprint', 'month', 'quarter', 'open'];

export function normalizeCompanionId(value: unknown): CompanionId {
  return typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(BIGO_CITY_CAST_SUMMARY_BY_ID, value)
    ? (value as CompanionId)
    : DEFAULT_COMPANION_ID;
}

export function normalizeCompanionVoice(value: unknown): CompanionVoice {
  return COMPANION_VOICES.includes(value as CompanionVoice)
    ? (value as CompanionVoice)
    : DEFAULT_COMPANION_VOICE;
}

/** What the learner is called back — free text, so it is bounded on read. */
export function normalizeLearnerName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 24) : '';
}

export interface LearningProfile {
  targetRole: string;
  /**
   * Reported interview company. Empty means not chosen; only ids from
   * `INTERVIEW_COMPANIES` survive normalization.
   */
  targetCompanyId: string;
  interviewDate: string;
  dailyMinutes: number;
  roleFocus: RoleFocus;
  experienceLevel: ExperienceLevel;
  /** Onboarding answer: what the learner is preparing for. */
  goal: LearningGoal;
  /** Onboarding answer: the prep horizon. Distinct from `interviewDate` — a bucket, never a date. */
  prepWindow: PrepWindow;
  /** BigO City guide who walks the dashboard with the learner. */
  guideId: CompanionId;
  /** How much that guide says: numbers, in-character, or nothing. */
  guideVoice: CompanionVoice;
  /** What the guide calls the learner; empty means "don't use a name". */
  learnerName: string;
  /** Guide badges beside each queue step. Opt-out, so it defaults on. */
  guideChips: boolean;
}

export const DEFAULT_LEARNING_PROFILE: LearningProfile = {
  targetRole: '',
  targetCompanyId: '',
  interviewDate: '',
  dailyMinutes: 30,
  roleFocus: 'general',
  experienceLevel: 'mid',
  goal: '',
  prepWindow: '',
  guideId: DEFAULT_COMPANION_ID,
  guideVoice: DEFAULT_COMPANION_VOICE,
  learnerName: '',
  guideChips: true,
};

function normalizeTargetCompanyId(value: unknown): string {
  if (typeof value !== 'string') return '';
  return getInterviewCompany(value)?.id ?? '';
}

function clampMinutes(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_LEARNING_PROFILE.dailyMinutes;
  return Math.max(10, Math.min(240, Math.round(parsed / 5) * 5));
}

export function normalizeLearningProfile(value: unknown): LearningProfile {
  if (!value || typeof value !== 'object') return { ...DEFAULT_LEARNING_PROFILE };
  const candidate = value as Partial<LearningProfile>;
  const roleFocus: RoleFocus = ['general', 'frontend', 'backend', 'data', 'mobile'].includes(
    candidate.roleFocus ?? '',
  )
    ? (candidate.roleFocus as RoleFocus)
    : DEFAULT_LEARNING_PROFILE.roleFocus;
  const experienceLevel: ExperienceLevel = ['early', 'mid', 'senior'].includes(
    candidate.experienceLevel ?? '',
  )
    ? (candidate.experienceLevel as ExperienceLevel)
    : DEFAULT_LEARNING_PROFILE.experienceLevel;
  return {
    targetRole: typeof candidate.targetRole === 'string' ? candidate.targetRole.slice(0, 100) : '',
    targetCompanyId: normalizeTargetCompanyId(candidate.targetCompanyId),
    interviewDate:
      typeof candidate.interviewDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(candidate.interviewDate)
        ? candidate.interviewDate
        : '',
    dailyMinutes: clampMinutes(candidate.dailyMinutes),
    roleFocus,
    experienceLevel,
    goal: (LEARNING_GOALS as readonly string[]).includes(candidate.goal ?? '')
      ? (candidate.goal as LearningGoal)
      : '',
    prepWindow: (PREP_WINDOWS as readonly string[]).includes(candidate.prepWindow ?? '')
      ? (candidate.prepWindow as PrepWindow)
      : '',
    guideId: normalizeCompanionId(candidate.guideId),
    guideVoice: normalizeCompanionVoice(candidate.guideVoice),
    learnerName: normalizeLearnerName(candidate.learnerName),
    // Absent on every profile written before guides existed, so only an
    // explicit `false` turns the badges off.
    guideChips: candidate.guideChips !== false,
  };
}

/**
 * What a profile edit writes: the edited fields, sanitized, merged into the
 * stored raw profile. Normalizing the whole profile on write dropped every
 * field and value (a company id) that a newer client stored and this build
 * does not know.
 */
export function learningProfileWithEdit(
  stored: unknown,
  edit: Partial<LearningProfile>,
): Record<string, unknown> {
  const base =
    stored && typeof stored === 'object' && !Array.isArray(stored)
      ? (stored as Record<string, unknown>)
      : {};
  const sanitized = normalizeLearningProfile({ ...base, ...edit });
  const written: Record<string, unknown> = { ...base };
  for (const key of Object.keys(edit) as (keyof LearningProfile)[]) written[key] = sanitized[key];
  return written;
}
