import {
  BUILT_IN_BROWSE_SOURCES,
  COURSE_LESSON_LEAF_IDS,
  PACK_BROWSE_NAVIGATION,
} from '@/lib/_generated/catalogBoot';

/** Top-level browse tracks — the entry points for organizing content. */
export type TrackId = string;

interface BrowseCategorySource {
  courseId: string;
  /** When set, only include these topics from the course; otherwise all topics. */
  topicIds?: string[];
}

type BrowseCategoryItemMode = 'problems' | 'curriculum';
type BrowseCategoryCurriculumContract = 'teach-practice-assess' | 'lesson-only';

export interface BrowseCategory {
  id: string;
  title: string;
  summary?: string;
  /** Longer, two-sentence framing shown on the category board header. */
  description?: string;
  icon?: string;
  /** Defaults to problem-only browse behavior; curriculum mode includes readings and quizzes. */
  itemMode?: BrowseCategoryItemMode;
  /** Defaults to the standard teach-practice-assess readiness contract. */
  curriculumContract?: BrowseCategoryCurriculumContract;
  sources: BrowseCategorySource[];
}

export interface BrowseTrack {
  id: TrackId;
  title: string;
  summary: string;
  icon: string;
  categoryIds: string[];
}

const [dataStructures, algorithms, design] = BUILT_IN_BROWSE_SOURCES;
const courseLessonLeafCategories = new Set(COURSE_LESSON_LEAF_IDS);
const practiceAlgorithmCategories = algorithms.categories.filter(
  ({ id }) => !courseLessonLeafCategories.has(id),
);
const patternCategories = algorithms.categories.filter(({ id }) =>
  courseLessonLeafCategories.has(id),
);

export const CATEGORIES: BrowseCategory[] = [
  ...dataStructures.categories,
  ...practiceAlgorithmCategories,
  ...design.categories,
  ...PACK_BROWSE_NAVIGATION.flatMap(({ courseId, chapters }) =>
    chapters.map((chapter): BrowseCategory => ({
      ...chapter,
      itemMode: 'curriculum',
      curriculumContract: 'lesson-only',
      sources: [{ courseId, topicIds: [chapter.id] }],
    })),
  ),
  ...patternCategories,
];

type DataStructureCategory =
  | 'arrays'
  | 'strings'
  | 'hash-maps'
  | 'linked-lists'
  | 'stacks-queues'
  | 'trees'
  | 'tries'
  | 'heaps'
  | 'matrices'
  | 'database';
type AlgorithmCategory =
  | 'backtracking'
  | 'graphs'
  | 'binary-search'
  | 'dynamic-programming'
  | 'greedy'
  | 'sliding-window'
  | 'sorting'
  | 'intervals'
  | 'prefix-sum'
  | 'math'
  | 'streams-io';

export const DS_IDS = dataStructures.track.categoryIds as unknown as readonly [
  DataStructureCategory,
  ...DataStructureCategory[],
];
export const ALG_IDS = practiceAlgorithmCategories.map(
  ({ id }) => id,
) as readonly AlgorithmCategory[];
export const DESIGN_IDS = design.track.categoryIds as readonly 'design'[];

export const TRACKS: BrowseTrack[] = [
  dataStructures.track,
  algorithms.track,
  design.track,
  ...PACK_BROWSE_NAVIGATION.map(({ courseId, title, summary, icon, chapters }) => ({
    id: courseId,
    title,
    summary,
    icon,
    categoryIds: chapters.map((chapter) => chapter.id),
  })),
  {
    id: 'interview-prep',
    title: 'Interview Preparation',
    summary: 'Every category — browse all problems by topic.',
    icon: 'Target',
    categoryIds: [...DS_IDS, ...ALG_IDS, ...DESIGN_IDS],
  },
];
