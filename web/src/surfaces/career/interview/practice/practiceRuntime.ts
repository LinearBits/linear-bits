/**
 * Practice-run pure logic — cue cycling and clock math for the solo mock
 * interview. Kept free of React/DOM so the self-serve question deck and the
 * countdown are unit-testable in isolation; the HUD is a thin shell over these.
 */
import type {
  InterviewLaunchConfig,
  InterviewLaunchQuestion,
} from '@/lib/interview/interviewLaunch';
import type { QuestionCue } from '../console/studioStore';

export interface PracticeCueView {
  /** The cue to surface in chrome, or null when the deck is empty. */
  cue: QuestionCue | null;
  /** Clamped 0-based position in the deck. */
  index: number;
  /** Total prompts in the deck. */
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
}

/** The self-serve question deck for a run (prep bank / question library). */
function practiceQuestions(config: InterviewLaunchConfig | null): InterviewLaunchQuestion[] {
  return config?.questions ?? [];
}

export function practiceCueCount(config: InterviewLaunchConfig | null): number {
  return practiceQuestions(config).length;
}

/** Clamp an arbitrary index into the deck's bounds (empty deck → 0). */
export function clampCueIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  if (!Number.isFinite(index) || index < 0) return 0;
  if (index > total - 1) return total - 1;
  return Math.floor(index);
}

/** Build a display cue for a deck position — `at` is filled by the caller. */
export function cueForIndex(
  config: InterviewLaunchConfig | null,
  index: number,
  at = 0,
): QuestionCue | null {
  const questions = practiceQuestions(config);
  if (questions.length === 0) return null;
  const q = questions[clampCueIndex(index, questions.length)];
  if (!q) return null;
  return { id: q.id, text: q.text, at, asked: false };
}

export function practiceCueView(
  config: InterviewLaunchConfig | null,
  index: number,
  at = 0,
): PracticeCueView {
  const total = practiceCueCount(config);
  const clamped = clampCueIndex(index, total);
  return {
    cue: cueForIndex(config, clamped, at),
    index: clamped,
    total,
    hasPrev: total > 0 && clamped > 0,
    hasNext: total > 0 && clamped < total - 1,
  };
}

export function practiceDurationMs(config: InterviewLaunchConfig | null): number {
  const minutes = config?.durationMinutes;
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.round(minutes * 60_000);
}

/** Milliseconds left on the practice clock, never negative. */
export function practiceRemainingMs(
  config: InterviewLaunchConfig | null,
  startedAt: number | null,
  now: number,
): number {
  const total = practiceDurationMs(config);
  if (total <= 0) return 0;
  if (startedAt == null) return total;
  return Math.max(0, total - (now - startedAt));
}
