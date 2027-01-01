import type { Catalog } from '@/content/catalog';
import type { AssessmentData, ProgressData, SrsCard, SrsData } from '@/store/persistence';
import { reviewForecast } from '../progressSignals';

export interface RetentionPoint {
  day: number;
  retentionPct: number;
  reviewState: 'optimal' | 'stable' | 'fading' | 'critical';
}

export interface SkillRadarAxis {
  axis: string;
  learnerScore: number; // 0 - 100
  targetBenchmark: number; // 0 - 100
}

export interface PillarScore {
  name: string;
  iconName: string;
  /** 0 - 100, or null while nothing measures this pillar yet. */
  score: number | null;
  rating: string;
  description: string;
}

export const NOT_ENOUGH_DATA = 'Not enough data';

/** Computes Ebbinghaus retention curve points based on learner's active SRS stability */
export function computeRetentionCurve(
  srs?: SrsData,
  now: number = Date.now(),
): {
  points: RetentionPoint[];
  dueToday: number;
  dueThisWeek: number;
  stabilityScore: number | null;
} {
  const cards: SrsCard[] =
    srs && typeof srs === 'object' && 'cards' in srs && srs.cards
      ? (Object.values(srs.cards) as SrsCard[])
      : Array.isArray(srs)
        ? (srs as SrsCard[])
        : [];
  // Calendar days, as the dashboard's Reviews widget counts them. A rolling
  // `now + 24h` window labelled "due today" counted tomorrow morning's cards.
  const forecast = reviewForecast(
    Object.fromEntries(cards.map((card, index) => [index, { due: card?.due ?? 0 }])),
    new Date(now),
  );
  const dueToday = forecast.today;
  const dueThisWeek = forecast.week;

  const gradedCards = cards.filter((card) => card?.reps > 0);
  if (gradedCards.length === 0) {
    return { points: [], dueToday, dueThisWeek, stabilityScore: null };
  }
  const avgInterval =
    gradedCards.reduce((sum, card) => sum + (card.intervalDays || 1), 0) / gradedCards.length;

  const S = Math.max(2, Math.min(30, avgInterval * 1.8));

  const days = [1, 2, 4, 7, 14, 21, 30];
  const points: RetentionPoint[] = days.map((day) => {
    // Ebbinghaus exponential decay model: R = e^(-t/S)
    const rawPct = Math.round(Math.exp(-day / S) * 100);
    const retentionPct = Math.max(15, Math.min(100, rawPct));

    let reviewState: RetentionPoint['reviewState'] = 'stable';
    if (retentionPct >= 85) reviewState = 'optimal';
    else if (retentionPct >= 70) reviewState = 'stable';
    else if (retentionPct >= 50) reviewState = 'fading';
    else reviewState = 'critical';

    return { day, retentionPct, reviewState };
  });

  return {
    points,
    dueToday,
    dueThisWeek,
    stabilityScore: Math.round(Math.min(100, S * 5)),
  };
}

/**
 * Radar axes by whole tag slug. Substring patterns put problems on the wrong
 * axis: "memo" matched `memory-room` (two-pointer problems scored as DP) and
 * "sort" matched `topological-sort` (graph problems scored as Binary Search).
 */
const RADAR_DOMAINS: readonly { axis: string; tags: ReadonlySet<string>; target: number }[] = [
  {
    axis: 'Arrays & Strings',
    tags: new Set([
      'array',
      'arrays',
      'string',
      'strings',
      'two-pointer',
      'two-pointers',
      'sliding-window',
      'fixed-window',
      'prefix-sum',
      'subarrays',
      'intervals',
      'matrix',
      'matrices',
    ]),
    target: 85,
  },
  {
    axis: 'Dynamic Prog.',
    tags: new Set(['dp', 'dynamic-programming', 'memoization', 'tabulation', 'knapsack']),
    target: 80,
  },
  {
    axis: 'Graphs & Trees',
    tags: new Set([
      'graph',
      'graphs',
      'tree',
      'trees',
      'tree-traversal',
      'bfs',
      'dfs',
      'trie',
      'tries',
      'topological-sort',
      'union-find',
      'dsu',
      'dijkstra',
      'mst',
      'minimum-spanning-tree',
      'flood-fill',
    ]),
    target: 85,
  },
  {
    axis: 'Heaps & Stacks',
    tags: new Set([
      'heap',
      'heaps',
      'max-heap',
      'min-heap',
      'binary-heap',
      'two-heaps',
      'priority-queue',
      'top-k',
      'stack',
      'monotonic-stack',
      'queue',
      'deque',
      'stacks-queues',
    ]),
    target: 80,
  },
  { axis: 'Binary Search', tags: new Set(['binary-search', 'bisect']), target: 90 },
  {
    axis: 'Math & Bitwise',
    tags: new Set([
      'math',
      'mathematics',
      'bit',
      'bits',
      'bitwise',
      'bit-manipulation',
      'bitmask',
      'bit-reasoning',
      'math-bits',
      'xor',
      'geometry',
      'binary-exponentiation',
    ]),
    target: 75,
  },
];

/** Computes multi-axis DSA mastery radar chart in a single catalog pass */
export function computeSkillRadar(catalog?: Catalog, progress?: ProgressData): SkillRadarAxis[] {
  if (!catalog || !progress || !progress.stats) {
    return RADAR_DOMAINS.map((d) => ({ axis: d.axis, learnerScore: 0, targetBenchmark: d.target }));
  }

  const stats = progress.stats;
  const domainAttempts = new Float64Array(RADAR_DOMAINS.length);
  const domainCorrect = new Float64Array(RADAR_DOMAINS.length);

  for (const item of catalog.items) {
    // Problems only, like the difficulty breakdown: lessons and quizzes
    // carry tags too, and a right quiz answer is not a solved problem.
    if (!item.pluginId || !item.tags?.length) continue;
    const stat = stats[item.id];
    if (!stat) continue;

    const attempts = stat.attempts > 0 ? stat.attempts : stat.runPassed ? 1 : 0;
    const correct = stat.attempts > 0 ? stat.correct : stat.runPassed ? 1 : 0;
    if (attempts === 0 && correct === 0) continue;

    let matchedMask = 0;
    for (const rawTag of item.tags) {
      const normalized = rawTag.trim().toLowerCase();
      if (!normalized) continue;
      for (let i = 0; i < RADAR_DOMAINS.length; i++) {
        const bit = 1 << i;
        if ((matchedMask & bit) === 0 && RADAR_DOMAINS[i]!.tags.has(normalized)) {
          matchedMask |= bit;
          domainAttempts[i]! += attempts;
          domainCorrect[i]! += correct;
        }
      }
    }
  }

  return RADAR_DOMAINS.map((d, i) => {
    const attempts = domainAttempts[i]!;
    const correct = domainCorrect[i]!;
    const calculated = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;

    return {
      axis: d.axis,
      learnerScore: Math.max(0, Math.min(100, calculated)),
      targetBenchmark: d.target,
    };
  });
}

/**
 * Computes interview readiness pillars from measured evidence only.
 *
 * Pacing and code quality have no signal in local progress yet, so they read
 * "Not enough data" instead of a score built from floors and offsets — those
 * told a learner with one wrong attempt they were "Optimal" on speed.
 */
export function computeReadinessPillars(
  progress?: ProgressData,
  assessments?: AssessmentData,
): { pillars: PillarScore[]; overallScore: number | null; tier: string } {
  void assessments;
  const stats = progress?.stats ? Object.values(progress.stats) : [];
  const practiced = stats.filter(
    (s) => s.attempts > 0 || s.runPassed === true || s.mastered === true,
  );
  const totalCorrect = practiced.reduce(
    (sum, s) => sum + (s.attempts > 0 ? s.correct : s.runPassed || s.mastered ? 1 : 0),
    0,
  );
  const totalAttempts = practiced.reduce(
    (sum, s) => sum + (s.attempts > 0 ? s.attempts : s.runPassed || s.mastered ? 1 : 0),
    0,
  );
  const masteredCount = practiced.filter((s) => s.mastered || s.correct >= 3).length;
  const started = totalAttempts > 0;

  const accuracyScore = started
    ? Math.max(0, Math.min(100, Math.round((totalCorrect / totalAttempts) * 100)))
    : null;
  const coverageScore = started ? Math.round((masteredCount / practiced.length) * 100) : null;
  const measured = [accuracyScore, coverageScore].filter(
    (score): score is number => score !== null,
  );
  const overallScore = measured.length
    ? Math.round(measured.reduce((sum, score) => sum + score, 0) / measured.length)
    : null;

  let tier = 'Not started';
  if (overallScore !== null) {
    tier = 'Apprentice';
    if (overallScore >= 85) tier = 'Interview Ready';
    else if (overallScore >= 72) tier = 'Contender';
    else if (overallScore >= 60) tier = 'Developing';
  }

  return {
    pillars: [
      {
        name: 'Concept Accuracy',
        iconName: 'Target',
        score: accuracyScore,
        rating:
          accuracyScore === null
            ? NOT_ENOUGH_DATA
            : accuracyScore >= 80
              ? 'Strong'
              : 'Needs Practice',
        description: 'Correct answers across every problem and quiz attempt.',
      },
      {
        name: 'Mastery Coverage',
        iconName: 'Brain',
        score: coverageScore,
        rating:
          coverageScore === null ? NOT_ENOUGH_DATA : coverageScore >= 75 ? 'Sharp' : 'Developing',
        description: 'Share of the problems you practiced that you have mastered.',
      },
      {
        name: 'Pacing & Speed',
        iconName: 'Zap',
        score: null,
        rating: NOT_ENOUGH_DATA,
        description: 'Solve times are not measured yet.',
      },
      {
        name: 'Code Cleanliness',
        iconName: 'Sparkles',
        score: null,
        rating: NOT_ENOUGH_DATA,
        description: 'Code quality is not measured yet.',
      },
    ],
    overallScore,
    tier,
  };
}

/** Computes Difficulty breakdown for Easy, Medium, Hard */
export function computeDifficultyDistribution(
  catalog?: Catalog,
  progress?: ProgressData,
): {
  easy: { solved: number; total: number; targetRatio: number };
  medium: { solved: number; total: number; targetRatio: number };
  hard: { solved: number; total: number; targetRatio: number };
} {
  const counts = {
    easy: { solved: 0, total: 0, targetRatio: 20 },
    medium: { solved: 0, total: 0, targetRatio: 60 },
    hard: { solved: 0, total: 0, targetRatio: 20 },
  };

  if (!catalog || !progress) return counts;

  for (const item of catalog.items) {
    if (!item.pluginId) continue;
    const diff = item.difficulty?.toLowerCase();
    const stat = progress?.stats ? progress.stats[item.id] : undefined;
    const isSolved = (stat?.correct ?? 0) > 0 || stat?.runPassed;

    if (diff === 'easy') {
      counts.easy.total += 1;
      if (isSolved) counts.easy.solved += 1;
    } else if (diff === 'medium') {
      counts.medium.total += 1;
      if (isSolved) counts.medium.solved += 1;
    } else if (diff === 'hard') {
      counts.hard.total += 1;
      if (isSolved) counts.hard.solved += 1;
    }
  }

  return counts;
}
