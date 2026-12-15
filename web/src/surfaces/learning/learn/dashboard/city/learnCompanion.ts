import { countLabel } from '@/lib/utils/plural';
import {
  DEFAULT_COMPANION_ID,
  normalizeCompanionId,
  normalizeCompanionVoice,
  normalizeLearnerName,
  type CompanionId,
  type CompanionVoice,
} from '@/domain/learn/learnProfile';

export {
  DEFAULT_COMPANION_ID,
  normalizeCompanionId,
  normalizeCompanionVoice,
  normalizeLearnerName,
  type CompanionId,
  type CompanionVoice,
};

export const COMPANION_VOICE_OPTIONS = [
  { id: 'coach', label: 'Coach', detail: 'Plain numbers — what’s due, what’s left.' },
  { id: 'story', label: 'In character', detail: 'The same facts, in your guide’s voice.' },
  { id: 'quiet', label: 'Quiet', detail: 'Portrait only. No line at all.' },
] as const satisfies readonly Readonly<{ id: CompanionVoice; label: string; detail: string }>[];

/**
 * The learner's guide — one BigO City character who walks My Learning with
 * them.
 *
 * The guide is fiction over instruments, exactly like the rest of the city
 * layer: every line it speaks is rendered from numbers the dashboard already
 * computed (reviews due, steps left, streak), so the character can change the
 * *wording* of the page but never its *claims*. `quiet` removes the line
 * entirely rather than replacing it with filler.
 */

/**
 * The guide slice of the learning profile. Declared here rather than picked
 * off `LearningProfile` so this module stays the leaf of the import graph —
 * `learningInsights` normalizes with it.
 */
export type CompanionSettings = Readonly<{
  guideId: CompanionId;
  guideVoice: CompanionVoice;
  learnerName: string;
  guideChips: boolean;
}>;

/**
 * The four situations the dashboard can be in. Order matters in
 * `companionState`: a first-run learner has no reviews to owe, and reviews
 * outrank new work everywhere else on this page.
 */
export type CompanionState = 'cold' | 'review' | 'open' | 'clear';

export type CompanionSignals = Readonly<{
  firstRun: boolean;
  dueCount: number;
  stepsDone: number;
  stepsTotal: number;
  todayMinutes: number;
  streak: number;
}>;

export function companionState(signals: CompanionSignals): CompanionState {
  if (signals.firstRun) return 'cold';
  if (signals.dueCount > 0) return 'review';
  if (signals.stepsTotal > 0 && signals.stepsDone >= signals.stepsTotal) return 'clear';
  return 'open';
}

type GuideScript = Readonly<{
  /** The guide's standing line — shown under their name in the picker. */
  signature: string;
  lines: Readonly<Record<CompanionState, string>>;
}>;

/**
 * One script per cast member, four states each. Written from the character
 * bible in `bigOCityCast.ts` — a guide only ever speaks about the structure
 * they own, so the fiction stays a mnemonic rather than decoration.
 */
const GUIDE_SCRIPTS: Readonly<Record<CompanionId, GuideScript>> = {
  buffer: {
    signature: 'Slow is smooth. Smooth is fast.',
    lines: {
      cold: 'Start with one problem. I’ll keep the order.',
      review: 'Some letters are fading. Let’s relight them before we add more.',
      open: 'One at a time — I’ll hold your place.',
      clear: 'Every symbol in sequence. Rest; the buffer is full.',
    },
  },
  bitty: {
    signature: 'One flip at a time.',
    lines: {
      cold: 'Flip your first switch. The pattern shows up after a few.',
      review: 'A few bits drifted back to zero. Toggle them true again.',
      open: 'Queue’s loaded. Flip the first one and watch the branch light up.',
      clear: 'All switches set. The garden’s blooming.',
    },
  },
  dex: {
    signature: 'Every problem is a graph if you squint.',
    lines: {
      cold: 'Draw the first node. I’ll help you connect the rest.',
      review: 'Some connections went dark on the map. Re-trace those first.',
      open: 'Your route is plotted. Walk the first edge.',
      clear: 'The whole constellation is lit tonight.',
    },
  },
  leo: {
    signature: 'A place for every clue.',
    lines: {
      cold: 'File your first clue. Everything after has somewhere to go.',
      review: 'These drawers are due for a check. Retrieve before you file more.',
      open: 'Filed and waiting. Take the top drawer.',
      clear: 'Archive’s in order. Nothing misplaced today.',
    },
  },
  gigabyte: {
    signature: 'Feed me a bug.',
    lines: {
      cold: 'One problem. Chew it slowly — it’s your first.',
      review: 'Old cards taste stale. Chew those before the fresh ones.',
      open: 'Something’s still on the plate. Go on.',
      clear: 'Plate cleaned. Nothing left but crumbs.',
    },
  },
  bruno: {
    signature: 'Separate parts, one structure.',
    lines: {
      cold: 'Lay the first piece. We join the rest to it.',
      review: 'A few joints are loose. Tighten them before you build higher.',
      open: 'Pieces are on the floor. Weld the first one in.',
      clear: 'Every piece connected. Solid work.',
    },
  },
  ness: {
    signature: 'Follow the pointer.',
    lines: {
      cold: 'Start at the head. One node is enough today.',
      review: 'Links you haven’t walked in a while go stale. Walk them.',
      open: 'The chain holds. Next node is waiting.',
      clear: 'Whole route holds, end to end.',
    },
  },
  link: {
    signature: 'Index zero. Let’s move.',
    lines: {
      cold: 'Start at index zero. That’s all today asks.',
      review: 'A few addresses need a visit before the street forgets them.',
      open: 'Next stop is on the avenue. Keep the pace.',
      clear: 'Every door on the avenue answered.',
    },
  },
  h: {
    signature: 'One direction at a time.',
    lines: {
      cold: 'Pick a direction. Any of them beats standing still.',
      review: 'Some squares are fogging over. Clear those first.',
      open: 'You’ve got the coordinates. Go.',
      clear: 'Grid’s fully mapped for today. Go rest.',
    },
  },
  quest: {
    signature: 'First in, first out. No queue-jumping.',
    lines: {
      cold: 'Every expedition starts with one step. Take it.',
      review: 'Older finds need re-cataloguing before the new dig.',
      open: 'Front of the queue is yours. No jumping ahead.',
      clear: 'Queue’s empty. Expedition complete!',
    },
  },
  tya: {
    signature: 'Newest clue, first one back out.',
    lines: {
      cold: 'Push your first clue onto the stack.',
      review: 'Pop the old clues first — they’re falling out of order.',
      open: 'One more on the stack before it topples.',
      clear: 'Stack’s clean. Every clue accounted for.',
    },
  },
};

/** The `coach` voice: the same four states, said in plain sentences. */
function coachLine(state: CompanionState, signals: CompanionSignals): string {
  const estimate =
    signals.todayMinutes > 0
      ? ` Your plan adds about ${countLabel(signals.todayMinutes, 'minute')}.`
      : '';
  switch (state) {
    case 'cold':
      return 'Nothing logged yet — one problem starts the record.';
    case 'review':
      return `${countLabel(signals.dueCount, 'review')} ${signals.dueCount === 1 ? 'is' : 'are'} due first.${estimate}`;
    case 'clear':
      return signals.streak > 0
        ? `Today’s queue is clear · ${countLabel(signals.streak, 'day')} in a row.`
        : 'Today’s queue is clear.';
    case 'open':
      return signals.stepsTotal === 0
        ? 'Nothing queued right now.'
        : `${countLabel(signals.stepsTotal - signals.stepsDone, 'step')} left today.${estimate}`;
  }
}

/** The line under the portrait, or `null` when the learner asked for quiet. */
export function companionLine(
  guideId: CompanionId,
  voice: CompanionVoice,
  signals: CompanionSignals,
): string | null {
  if (voice === 'quiet') return null;
  const state = companionState(signals);
  return voice === 'story' ? GUIDE_SCRIPTS[guideId].lines[state] : coachLine(state, signals);
}

export function companionSignature(guideId: CompanionId): string {
  return GUIDE_SCRIPTS[guideId].signature;
}

/** Time-of-day greeting; `hour` is injected so the caller owns the clock. */
export function companionSalute(learnerName: string, hour: number): string {
  const part =
    hour < 5
      ? 'Working late'
      : hour < 12
        ? 'Good morning'
        : hour < 18
          ? 'Good afternoon'
          : 'Good evening';
  const name = normalizeLearnerName(learnerName);
  return name ? `${part}, ${name}.` : `${part}.`;
}
