import type { LessonDef } from './types';
import { graphsLessons } from './graphs';
import { dynamicProgrammingLessons } from './dynamic-programming';
import { backtrackingLessons } from './backtracking';
import { binarySearchLessons } from './binary-search';
import { arraysLessons } from './arrays';
import { treesLessons } from './trees';
import { heapsLessons } from './heaps';
import { linkedListsLessons } from './linked-lists';
import { greedyLessons } from './greedy';
import { foundationTopicLessons } from './foundationTopics';
import { patternsScanningLessons } from './patternsScanning';
import { patternsSearchOrderLessons } from './patternsSearchOrder';
import { patternsLinksBitsLessons } from './patternsLinksBits';
import { patternsGraphTraversalLessons } from './patternsGraphTraversal';
import { patternsGraphConnectivityLessons } from './patternsGraphConnectivity';
import { patternsChoicesLessons } from './patternsChoices';
import { twoPointerMemoryClassLessons } from './twoPointerMemoryClass';
import { loadCommunityLessons } from '../community';

/**
 * Authored lesson registry. Kept off the offline snapshot so tools that only
 * need code blocks (the runner compatibility gate) do not pull generated
 * catalog dumps into their import closure.
 */
const ALL: LessonDef[] = [
  ...graphsLessons,
  ...dynamicProgrammingLessons,
  ...backtrackingLessons,
  ...binarySearchLessons,
  ...arraysLessons,
  ...treesLessons,
  ...heapsLessons,
  ...linkedListsLessons,
  ...greedyLessons,
  ...patternsScanningLessons,
  ...patternsSearchOrderLessons,
  ...patternsLinksBitsLessons,
  ...patternsGraphTraversalLessons,
  ...patternsGraphConnectivityLessons,
  ...patternsChoicesLessons,
  ...twoPointerMemoryClassLessons,
  ...foundationTopicLessons,
  ...loadCommunityLessons(),
];

export const LESSONS: Record<string, LessonDef> = Object.fromEntries(
  ALL.map((lesson) => [lesson.id, lesson]),
);

export const LESSON_LIST: LessonDef[] = ALL;
