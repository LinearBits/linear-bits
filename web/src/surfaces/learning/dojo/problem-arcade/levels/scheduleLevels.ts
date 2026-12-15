import {
  exhaustiveOptimum,
  type Meeting,
  type ScheduleLevel,
} from '@/surfaces/learning/dojo/games/greedy-intervals/engine/schedule';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = [
  'Three of a kind',
  'Busy morning',
  'The long tempter',
  'Packed day',
  'Boss calendar',
];

const MECHANICS = [
  'Booking the compatible meeting that ends earliest leaves the most room for the rest.',
  'Cross out everything the booking clashes with, then repeat — that is the whole sweep.',
  'A long meeting swallows the slots of several short ones; ending soonest beats starting soonest.',
  'Back-to-back never overlaps: an end time equal to the next start time is legal.',
  'The exchange argument is the proof — any schedule can swap in the earliest finisher for free.',
];

/** Calibrated against the authored Meeting Mania ladder (2, 3, 3, 4, 5 bookings). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 2, max: 3 },
  { min: 2, max: 4 },
  { min: 3, max: 5 },
  { min: 3, max: 6 },
  { min: 4, max: 7 },
];

const NAMES = [
  'Standup',
  'Kickoff',
  '1:1 with Maya',
  'Design sync',
  'Lunch & learn',
  'Demo',
  'Retro',
  'Interview',
  'Postmortem',
];

/** One earliest-finish-first ladder — this problem's own calendar. */
export function buildScheduleArcadeLevels(spec: ProblemArcadeSpec): ScheduleLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|schedule`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const count = Math.min(NAMES.length, 3 + index + step);
    const dayStart = 540;
    const dayEnd = 540 + 60 * (4 + index);
    return pickArcadeLevel<ScheduleLevel>(() => {
      const meetings: Meeting[] = Array.from({ length: count }, (_, order) => {
        const start = dayStart + rng.int(0, (dayEnd - dayStart) / 15 - 4) * 15;
        const long = index === 2 && order === 0;
        const end = Math.min(dayEnd, start + (long ? rng.int(6, 8) : rng.int(2, 5)) * 15);
        return { name: NAMES[order % NAMES.length]!, start, end };
      }).sort((a, b) => a.start - b.start || a.end - b.end);
      const draft: ScheduleLevel = {
        id: arcadeLevelId(index),
        title,
        objective: 'Book as many non-overlapping meetings as possible.',
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        dayStart,
        dayEnd,
        meetings,
        par: count,
      };
      return { ...draft, par: exhaustiveOptimum(draft) };
    }, PAR_WINDOWS[index]!);
  });
}
