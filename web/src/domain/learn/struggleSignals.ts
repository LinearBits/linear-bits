/**
 * Pure struggle detection for the code studio.
 *
 * Turns raw practice signals (how many hints the learner has opened, how many
 * canonical attempts failed in a row, idle time, time on task) into a single
 * decision: are they struggling, and what is the lightest useful intervention.
 * Rule-based today; the same inputs are emitted as `'practice'` learning events
 * so a learned classifier can replace these thresholds later without changing
 * callers.
 *
 * No React, no I/O — trivially testable and safe to call on every signal change.
 */

type StruggleIntervention =
  | 'none'
  | 'offer_hint'
  | 'suggest_prerequisite'
  | 'encourage_persistence';

type StruggleSeverity = 'none' | 'low' | 'medium' | 'high';

export interface StruggleInput {
  /** Highest hint tier the learner has opened (0 = none, 3 = full solution). */
  hintLevelReached: number;
  /** Failed canonical runs / high-mistake reassembles in an unbroken streak. */
  consecutiveFailures: number;
  /** Milliseconds since the learner last did something meaningful. */
  idleMs: number;
  /** Total milliseconds spent on the current attempt. */
  timeOnTaskMs: number;
}

export interface StruggleSignal {
  struggling: boolean;
  intervention: StruggleIntervention;
  severity: StruggleSeverity;
  /** Short, learner-facing rationale for the nudge. */
  reason: string;
}

/** Full solution tier — once opened, more hints can't help; repair prerequisites instead. */
export const MAX_HINT_LEVEL = 3;
/** Two failures in a row is the first sign of a stall. */
export const FAILURE_NUDGE_THRESHOLD = 2;
/** Three+ failures means the current approach isn't converging. */
export const FAILURE_HARD_THRESHOLD = 3;
/** 90s idle mid-attempt usually means stuck, not thinking. */
export const IDLE_NUDGE_MS = 90_000;

export const NO_STRUGGLE: StruggleSignal = {
  struggling: false,
  intervention: 'none',
  severity: 'none',
  reason: '',
};

function clampHintLevel(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_HINT_LEVEL, Math.floor(value)));
}

/**
 * Decide the intervention from the current signals. Priority is
 * failures → idle: a repeatedly-failing learner needs help more than an idle
 * one. Interventions escalate from a hint to a prerequisite repair once the
 * learner has already exhausted hints or failed many times in a row.
 */
export function detectStruggle(input: StruggleInput): StruggleSignal {
  const hintLevel = clampHintLevel(input.hintLevelReached);
  const failures = Math.max(0, Math.floor(input.consecutiveFailures));
  const idleMs = Math.max(0, input.idleMs);
  const hintsExhausted = hintLevel >= MAX_HINT_LEVEL;

  if (failures >= FAILURE_HARD_THRESHOLD) {
    return hintsExhausted
      ? {
          struggling: true,
          intervention: 'suggest_prerequisite',
          severity: 'high',
          reason:
            'Several attempts and every hint used — a prerequisite refresher may unblock this.',
        }
      : {
          struggling: true,
          intervention: 'offer_hint',
          severity: 'high',
          reason: 'A few attempts in a row missed — a targeted hint can get you unstuck.',
        };
  }

  if (failures >= FAILURE_NUDGE_THRESHOLD) {
    return hintsExhausted
      ? {
          struggling: true,
          intervention: 'suggest_prerequisite',
          severity: 'medium',
          reason: 'Still not passing after the last hint — try shoring up the prerequisite.',
        }
      : {
          struggling: true,
          intervention: 'offer_hint',
          severity: 'low',
          reason: 'Two misses in a row — want a hint?',
        };
  }

  if (idleMs >= IDLE_NUDGE_MS) {
    return hintsExhausted
      ? {
          struggling: true,
          intervention: 'suggest_prerequisite',
          severity: 'low',
          reason: 'Stuck for a bit — revisiting a prerequisite might spark the next step.',
        }
      : {
          struggling: true,
          intervention: 'offer_hint',
          severity: 'low',
          reason: 'Stuck for a bit — a hint is available whenever you want one.',
        };
  }

  return NO_STRUGGLE;
}
