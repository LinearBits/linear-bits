import { LESSON_LIST } from '@/content/lessons/registry';
import { DISCOVERED_PACK_CURRICULA } from '@/plugins/_generated/discoveredCurricula';

export const runnerCompatibilityLessons = [
  ...LESSON_LIST,
  ...DISCOVERED_PACK_CURRICULA.flatMap(({ curriculum }) =>
    curriculum.courses.flatMap(({ topics }) => topics.flatMap(({ lessons }) => lessons ?? [])),
  ),
];
