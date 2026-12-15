import { Rating } from 'ts-fsrs';
import type { MasteryBand } from '@/lib/mastery/proficiency';
import type { SrsCard } from '@/store/persistence/srs';
import {
  ARRAY_MEMORY_FAMILIES,
  ARRAY_MEMORY_FAMILIES_BY_ID,
  ARRAY_MEMORY_PROBLEMS,
  getArrayMemoryProblemsByFamily,
  type ArrayMemoryFamily,
  type ArrayMemoryProblem,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import type { MemorizeArrayCanvasId } from '@/store/learn/memorizeArrayState';
import { MEMORY_SCENE_VISUALS } from '@/surfaces/learning/learn/memory-scenes/memorySceneVisuals';
import { ARRAY_CITY_CAST } from './arrayStoryForgePrompt';

type MechanismCastMember = {
  name: string;
  job: string;
};

const THEATER_ROLE_NAMES = ['Scout', 'Keeper', 'Mover', 'Closer', 'Verifier', 'Guide', 'Bell'];

function markerLabel(marker: string): string {
  return marker
    .split('-')
    .map((word) => {
      if (word === 'xor') return 'XOR';
      if (word === 'k') return 'k';
      return `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`;
    })
    .join(' ');
}

export function mechanismCastFor(problem: ArrayMemoryProblem): readonly MechanismCastMember[] {
  if (problem.landmark?.mechanismCast) return problem.landmark.mechanismCast;
  const scene = MEMORY_SCENE_VISUALS[problem.id];
  const districtGuide = ARRAY_CITY_CAST.find(({ family }) => family === problem.family);
  return [
    {
      name: districtGuide?.mascot ?? 'District guide',
      job: districtGuide?.role ?? 'keeps the district rule visible.',
    },
    ...problem.steps.map((step, index) => ({
      name: `${markerLabel(scene.markers[index % scene.markers.length]!)} ${THEATER_ROLE_NAMES[index] ?? 'Guide'}`,
      job: step,
    })),
  ];
}

export function mechanismSketchFor(problem: ArrayMemoryProblem): string {
  if (problem.landmark?.mechanismSketch) return problem.landmark.mechanismSketch;
  const scene = MEMORY_SCENE_VISUALS[problem.id];
  const markerRoute = scene.markers.map((marker) => `[${markerLabel(marker)}]`).join(' → ');
  const familyMotion = (() => {
    switch (problem.family) {
      case 'lookup-gate':
        return 'check before filing, or squeeze the ordered ends';
      case 'in-place-workshop':
        return 'protect the unread street while the write boundary moves';
      case 'windows-train':
        return 'slide one boundary, then shrink only when the carriage rule breaks';
      case 'greedy-station':
        return 'retain only the decisive state for the next safe platform';
      case 'product-forge':
        return 'carry both directional products or signs across the current mold';
      case 'waterworks':
        return 'move the limiting wall or close the skyline stack at its first shorter bar';
      case 'anomaly-lab':
        return 'let numbered doors encode the state instead of opening a new ledger';
      case 'sorting-observatory':
        return 'grow the region the telescope can certify as final';
    }
  })();
  return `${markerRoute}\n${familyMotion}`;
}

export function pitfallMonsterFor(problem: ArrayMemoryProblem): { name: string; detail: string } {
  if (problem.landmark?.pitfallMonster) return problem.landmark.pitfallMonster;
  const scene = MEMORY_SCENE_VISUALS[problem.id];
  return {
    name: `The ${markerLabel(scene.markers[1]!)} Snare`,
    detail: problem.pitfall,
  };
}

export function edgeCaseDoorsFor(
  problem: ArrayMemoryProblem,
): readonly { name: string; detail: string }[] {
  if (problem.landmark?.edgeCaseDoors) return problem.landmark.edgeCaseDoors;
  const scene = MEMORY_SCENE_VISUALS[problem.id];
  return problem.edgeCases.map((detail, index) => ({
    name: `The ${markerLabel(scene.markers[index % scene.markers.length]!)} side door`,
    detail,
  }));
}

export function contrastPropFor(problem: ArrayMemoryProblem): string {
  if (problem.landmark?.contrastProp) return problem.landmark.contrastProp;
  const counterpartId = problem.contrastIds[0];
  const counterpart = counterpartId
    ? ARRAY_MEMORY_PROBLEMS.find(({ id }) => id === counterpartId)
    : undefined;
  if (!counterpart) return 'The district rule is the contrast prop for this landmark.';
  const currentScene = MEMORY_SCENE_VISUALS[problem.id];
  const counterpartScene = MEMORY_SCENE_VISUALS[counterpart.id];
  const propName = (title: string) =>
    title.replace(/^(?:The|A|An)\s+/i, (article) => article.toLowerCase());
  return `Carry ${propName(currentScene.title)}; unlike ${propName(counterpartScene.title)} for ${counterpart.title}, this landmark obeys: ${problem.invariant}`;
}

export function activeRecallQuizFor(problem: ArrayMemoryProblem, family: ArrayMemoryFamily) {
  if (problem.landmark?.quiz) return problem.landmark.quiz;
  const scene = MEMORY_SCENE_VISUALS[problem.id];
  const pitfall = pitfallMonsterFor(problem);
  return [
    {
      prompt: 'Which district and mascot should receive this recognition cue?',
      answer: `${family.title} · ${ARRAY_CITY_CAST.find(({ family: id }) => id === family.id)?.mascot ?? 'district guide'} · ${scene.title}`,
    },
    {
      prompt: 'Complete the invariant before reading the mechanism.',
      answer: problem.invariant,
    },
    {
      prompt: 'What exact physical action opens step one?',
      answer: problem.steps[0] ?? '',
    },
    {
      prompt: 'Name the pitfall monster that would break the landmark.',
      answer: `${pitfall.name}: ${pitfall.detail}`,
    },
    {
      prompt: 'Which contrast prop keeps this landmark from being confused with its cousin?',
      answer: contrastPropFor(problem),
    },
  ] as const;
}

export function dueLabel(
  problemId: string,
  cards: Record<string, SrsCard>,
  now: number = Date.now(),
): string {
  const card = cards[problemId];
  if (!card) return 'Unseen';
  if (card.due <= now) return 'Due now';
  const hours = Math.max(1, Math.round((card.due - now) / 3_600_000));
  return hours < 48 ? `Due in ${hours}h` : `Due in ${Math.round(hours / 24)}d`;
}

export const ATLAS_LAUNCHER_CANVASES = [
  'flashcards',
  'story',
  'forge',
  'mnemonics',
  'contrasts',
  'rebuild',
  'teach-back',
] as const satisfies readonly MemorizeArrayCanvasId[];

export function canvasLauncherLabel(id: (typeof ATLAS_LAUNCHER_CANVASES)[number]): string {
  if (id === 'teach-back') return 'Teach-back';
  if (id === 'forge') return 'Story Forge';
  return id.charAt(0).toUpperCase() + id.slice(1);
}

export const RATING_BUTTONS = [
  { rating: Rating.Again, label: 'Again', key: '1', hint: '< 1 min' },
  { rating: Rating.Hard, label: 'Hard', key: '2', hint: 'Needs work' },
  { rating: Rating.Good, label: 'Good', key: '3', hint: 'Remembered' },
  { rating: Rating.Easy, label: 'Easy', key: '4', hint: 'Automatic' },
] as const;

export function toggledSet<T>(current: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(current);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

export const CONTRAST_SETS = [
  {
    title: 'Sorted vs. unsorted Two Sum',
    question: 'Does order let pointer motion eliminate pairs, or must lookup remember history?',
    ids: ['prep-arrays-two-sum', 'two-sum-sorted'],
  },
  {
    title: 'Merge vs. intersection',
    question: 'Are you emitting every item in order, or only equal values seen by both streams?',
    ids: ['prep-arrays-merge-two-sorted-arrays', 'prep-arrays-find-intersection-of-two-sorted'],
  },
  {
    title: 'Move zeroes vs. dedupe',
    question:
      'Does the write pointer keep all nonzero values, or only the first value in each run?',
    ids: ['prep-arrays-move-all-zeros-to-end', 'prep-arrays-remove-duplicates-in-place'],
  },
  {
    title: 'Reverse, rotate, permutation',
    question: 'Is the transform a mirror, a cyclic shift, or the next lexicographic arrangement?',
    ids: ['prep-arrays-reverse-array', 'prep-arrays-rotate-array', 'prep-arrays-next-permutation'],
  },
  {
    title: 'Fixed vs. variable windows',
    question: 'Does the window keep length k, or shrink only while a constraint is violated?',
    ids: ['prep-arrays-max-sum-of-subarray-size-k', 'max-subarray-sum-k', 'longest-substring'],
  },
  {
    title: 'The two product memories',
    question: 'Do you need products around each index, or min/max products ending at each index?',
    ids: ['prep-arrays-self-exclude-product', 'prep-arrays-max-product-of-subarray'],
  },
  {
    title: 'Water geometry',
    question: 'Are boundaries at both ends, on both sides of each bar, or in a monotonic stack?',
    ids: [
      'prep-arrays-trap-most-water',
      'prep-arrays-trap-rain-water',
      'prep-arrays-max-rectangle-in-histogram',
    ],
  },
  {
    title: 'Anomaly signatures',
    question: 'Are two values wrong in a permutation, or does one duplicate form a pointer cycle?',
    ids: ['prep-arrays-find-duplicate-and-missing', 'prep-arrays-find-duplicate-number'],
  },
  {
    title: 'Six sorting invariants',
    question: 'Which region is already sorted, and what structural move grows it?',
    ids: [
      'bubble-sort',
      'selection-sort',
      'insertion-sort',
      'merge-sort',
      'quick-sort',
      'heap-sort',
    ],
  },
] as const satisfies readonly {
  title: string;
  question: string;
  ids: readonly ArrayMemoryProblemId[];
}[];

export function shiftedSteps(problem: ArrayMemoryProblem): string[] {
  if (problem.steps.length < 2) return [...problem.steps];
  return [...problem.steps.slice(1), problem.steps[0]!];
}

/** Swaps the step at `index` with its neighbour; returns `order` itself when the move is out of range. */
export function swapStep(order: string[], index: number, delta: -1 | 1): string[] {
  const target = index + delta;
  const moving = order[index];
  const displaced = order[target];
  if (moving === undefined || displaced === undefined) return order;
  const next = [...order];
  next[index] = displaced;
  next[target] = moving;
  return next;
}

export function isStepOrderCorrect(order: readonly string[], steps: readonly string[]): boolean {
  return order.length === steps.length && order.every((step, index) => step === steps[index]);
}

/** Picks the first substantive code line (no package/import/comment) as the rebuild blank. */
export function codeGapFor(codeText: string | undefined) {
  const codeLines = codeText?.split('\n') ?? [];
  const gapIndex = Math.max(
    0,
    codeLines.findIndex((line) => {
      const trimmed = line.trim();
      return trimmed.length > 8 && !/^(?:package|import|from|#|\/\/|\/\*)/.test(trimmed);
    }),
  );
  const previewStart = Math.max(0, gapIndex - 2);
  return {
    gapIndex,
    gapLine: codeLines[gapIndex]?.trim() ?? '',
    previewStart,
    previewLines: codeLines.slice(previewStart, gapIndex + 3),
  };
}

export function teachBackPromptsFor(problem: ArrayMemoryProblem) {
  return [
    {
      id: 'recognize',
      title: 'Recognize',
      prompt: 'What words in the prompt tell you this pattern belongs here?',
      checklist: [
        problem.recognitionCue,
        `District: ${ARRAY_MEMORY_FAMILIES_BY_ID[problem.family].title}`,
      ],
    },
    {
      id: 'plan',
      title: 'Plan',
      prompt: 'Name the state and narrate the algorithm without code.',
      checklist: [...problem.steps],
    },
    {
      id: 'prove',
      title: 'Prove',
      prompt: 'Why is every move safe, and what stays true after it?',
      checklist: [problem.invariant, problem.pitfall],
    },
    {
      id: 'analyze',
      title: 'Analyze',
      prompt: 'Give time, space, and the edge cases you would test.',
      checklist: [
        `${problem.timeComplexity} time`,
        `${problem.spaceComplexity} space`,
        ...problem.edgeCases,
      ],
    },
  ];
}

const WEAK_PROFICIENCY = 0.55;
const STRONG_PROFICIENCY = 0.82;

type ReviewCounts = { due: number; weak: number; unseen: number; strong: number };

const emptyReviewCounts = (): ReviewCounts => ({ due: 0, weak: 0, unseen: 0, strong: 0 });

export function reviewSummaryFor(
  srsCards: Record<string, SrsCard>,
  proficiencyFor: (id: string) => number,
  bandFor: (id: string) => MasteryBand,
  now: number,
) {
  const rows = ARRAY_MEMORY_FAMILIES.map((family) => {
    const entries = getArrayMemoryProblemsByFamily(family.id);
    const counts = entries.reduce((result, problem) => {
      const card = srsCards[problem.id];
      const proficiency = proficiencyFor(problem.id);
      if (!card) result.unseen += 1;
      else if (card.due <= now) result.due += 1;
      if (card && proficiency < WEAK_PROFICIENCY) result.weak += 1;
      if (bandFor(problem.id) === 'Mastered' || proficiency >= STRONG_PROFICIENCY)
        result.strong += 1;
      return result;
    }, emptyReviewCounts());
    return { family, entries, ...counts };
  });
  const totals = rows.reduce(
    (result, row) => ({
      due: result.due + row.due,
      weak: result.weak + row.weak,
      unseen: result.unseen + row.unseen,
      strong: result.strong + row.strong,
    }),
    emptyReviewCounts(),
  );
  return { rows, totals };
}

/**
 * The landmark chip's state. Weakness is judged on the raw proficiency, the same
 * threshold the summary counts use, so a 54.6% card is "weak" in both places.
 */
export function landmarkReviewState(
  card: SrsCard | undefined,
  proficiency: number,
  now: number,
): 'unseen' | 'due' | 'weak' | 'scheduled' {
  if (!card) return 'unseen';
  if (card.due <= now) return 'due';
  return proficiency < WEAK_PROFICIENCY ? 'weak' : 'scheduled';
}
