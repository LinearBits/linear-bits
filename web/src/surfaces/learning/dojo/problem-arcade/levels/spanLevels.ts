import {
  simulateCanonical,
  walkOrder,
  type SpanLevel,
  type SpanMode,
} from '@/surfaces/learning/dojo/games/interval-dp/engine/span';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

interface SpanSlotCopy {
  title: string;
  /** Must state the law the slot's own mode runs — nothing wider than that. */
  mechanic: string;
}

/** The matching-ends branch, told in the language of each hall. */
const MATCHING_ENDS: Record<SpanMode, SpanSlotCopy> = {
  lps: {
    title: 'The first arches',
    mechanic:
      'Longest palindromic subsequence fills dp by span: matching ends keep the pair and add two to the answer already stored strictly inside them.',
  },
  insert: {
    title: 'Count what is missing',
    mechanic:
      'Minimum insertions counts what is missing, so equal ends cost nothing and the value passes straight through from the span tucked inside.',
  },
};

/** The branch where the ends disagree and one shorter span has to be named. */
const ENDS_DIFFER: Record<SpanMode, SpanSlotCopy> = {
  lps: {
    title: 'Ends that disagree',
    mechanic:
      'When the two ends of a span disagree, the run stands on the longer of the two spans one character shorter, and never on both of them at once.',
  },
  insert: {
    title: 'The cheaper neighbour',
    mechanic:
      'Unequal ends force one insertion on top of the cheaper of the two spans one character shorter, which is the same triangle read in a different key.',
  },
};

const BOTH_BRANCHES: Record<SpanMode, SpanSlotCopy> = {
  lps: {
    title: 'Both reads in one hall',
    mechanic:
      'Every cell is one of two reads: equal ends add two to the span tucked inside, and unequal ends keep whichever span one character shorter holds more.',
  },
  insert: {
    title: 'Both reads in one hall',
    mechanic:
      'Every cell is one of two reads: equal ends cost nothing and pass the inside straight through, and unequal ends pay one insertion on whichever shorter span costs less.',
  },
};

/** The one slot that runs the other hall, so the contrast is felt once. */
const CONTRAST: Record<SpanMode, SpanSlotCopy> = {
  lps: {
    title: 'The same triangle, another key',
    mechanic:
      'Read as a longest palindromic subsequence, the same triangle adds two to the inside on equal ends and stands on the longer of the two spans one character shorter when they differ.',
  },
  insert: {
    title: 'The same triangle, another key',
    mechanic:
      'Read as minimum insertions, the same triangle charges nothing for equal ends and one insertion on top of the cheaper of the two spans one character shorter when they differ.',
  },
};

/** True for every hall either mode can raise: the fill order itself. */
const WHOLE_HALL: SpanSlotCopy = {
  title: 'The whole hall',
  mechanic:
    'A cell is only legal once every shorter span it stands on is already written, so the walk climbs span by span and never row by row.',
};

/**
 * Which hall this problem actually asks for. A palindromic-subsequence problem
 * spending three of its five levels counting insertions teaches a quantity it
 * never needs, so the ladder is read off the problem's own words instead of a
 * fixed array.
 */
function primaryMode(spec: ProblemArcadeSpec): SpanMode {
  return /insertion/i.test(`${spec.title} ${spec.pattern} ${spec.statement}`) ? 'insert' : 'lps';
}

/** Four slots in the problem's own hall, and one that reads it the other way. */
function slotPlan(spec: ProblemArcadeSpec): { mode: SpanMode; copy: SpanSlotCopy }[] {
  const primary = primaryMode(spec);
  const contrast: SpanMode = primary === 'lps' ? 'insert' : 'lps';
  return [
    { mode: primary, copy: MATCHING_ENDS[primary] },
    { mode: primary, copy: ENDS_DIFFER[primary] },
    { mode: primary, copy: BOTH_BRANCHES[primary] },
    { mode: contrast, copy: CONTRAST[contrast] },
    { mode: primary, copy: WHOLE_HALL },
  ];
}

/** Calibrated against the authored Span Hall ladder (6, 10, 6, 15, 21 cells). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 5, max: 16 },
  { min: 9, max: 22 },
  { min: 9, max: 22 },
  { min: 9, max: 22 },
  { min: 14, max: 29 },
];

/** Base width per slot; difficulty widens the hall, and eight is the ceiling. */
const WIDTHS = [4, 5, 5, 5, 6];

/** No `e`, `h` or `j`: no control key ever appears on the axes as data. */
const ALPHABET = ['a', 'b', 'c', 'd', 'g', 'm', 'p', 't'] as const;

/**
 * Letters for one hall. Text drawn at random is nearly all mismatches, and a
 * hall whose ends never agree drills only half the recurrence — so mirrored
 * pairs are planted on purpose. The last plant is never overwritten, so at
 * least one matching span always survives.
 *
 * The other half needs the same care: an all-one-letter draw (about seven in a
 * thousand) leaves a hall where the mismatch branch never fires and the slot's
 * own mechanic line is false for the whole level. Par is a pure function of the
 * width, so no par window can filter that hall out downstream — it is cut here
 * instead, by re-drawing one letter that no surviving mirror depends on.
 */
function spanText(rng: ArcadeRng, width: number, mirrors: number): string {
  const letters: string[] = Array.from({ length: width }, () => rng.pick(ALPHABET));
  let keptLeft = 0;
  let keptRight = width - 1;
  for (let planted = 0; planted < mirrors; planted += 1) {
    const l = rng.int(0, width - 2);
    const r = rng.int(l + 1, width - 1);
    letters[r] = letters[l]!;
    keptLeft = l;
    keptRight = r;
  }
  if (new Set(letters).size === 1) {
    const free = letters
      .map((_, index) => index)
      .filter((index) => index !== keptLeft && index !== keptRight);
    const spot = free[rng.int(0, free.length - 1)]!;
    const others = ALPHABET.filter((letter) => letter !== letters[spot]);
    letters[spot] = rng.pick(others);
  }
  return letters.join('');
}

/** One interval-DP ladder — this problem's own triangle to fill by span. */
export function buildSpanArcadeLevels(spec: ProblemArcadeSpec): SpanLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|span`);
  const step = difficultyStep(spec.difficulty);
  return slotPlan(spec).map((slot, index) => {
    return pickArcadeLevel<SpanLevel>(() => {
      const { mode } = slot;
      const width = Math.min(WIDTHS[index]! + step, 8);
      const text = spanText(rng, width, rng.int(1, 2));
      const cells = walkOrder(width).length;
      const draft: SpanLevel = {
        id: arcadeLevelId(index),
        title: slot.copy.title,
        objective:
          mode === 'lps'
            ? `Raise ${countLabel(cells, 'arch', 'arches')} over “${text}” in span order — the widest one holds the longest palindromic subsequence.`
            : `Raise ${countLabel(cells, 'arch', 'arches')} over “${text}” in span order — the widest one holds the insertions a palindrome costs.`,
        lesson: arcadeLesson(spec, index, slot.copy.mechanic),
        mode,
        text,
        par: cells,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A generated hall the canonical walk cannot finish is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
