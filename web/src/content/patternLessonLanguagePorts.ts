import patternReference from '@linearbits/course-algorithms/pattern-reference';

interface PatternLessonLanguagePort {
  title: string;
  summary: string;
  lang: 'python' | 'java';
  code: string;
}

export const PATTERN_LESSON_LANGUAGE_PORTS = patternReference.ports as Record<
  string,
  PatternLessonLanguagePort[]
>;
