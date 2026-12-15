export const MICRO_CODING_COURSE_IDS = [
  'golang-tiny',
  'java-micro-coding',
  'python-micro-coding',
] as const;

export type MicroCodingCourseId = (typeof MICRO_CODING_COURSE_IDS)[number];

const MICRO_CODING_LANGUAGE_LABELS: Record<MicroCodingCourseId, string> = {
  'golang-tiny': 'Go',
  'java-micro-coding': 'Java',
  'python-micro-coding': 'Python',
};

export function isMicroCodingCourseId(value: string | undefined): value is MicroCodingCourseId {
  return MICRO_CODING_COURSE_IDS.some((id) => id === value);
}

export function microCodingLanguageLabel(courseId: string | undefined): string | null {
  return isMicroCodingCourseId(courseId) ? MICRO_CODING_LANGUAGE_LABELS[courseId] : null;
}

export function microCodingCourseOrder(courseId: string): number {
  const index = MICRO_CODING_COURSE_IDS.findIndex((id) => id === courseId);
  return index < 0 ? MICRO_CODING_COURSE_IDS.length : index;
}
