export function checkCoursePractice(input: {
  pack: Record<string, unknown>;
  curriculum: { courses: readonly Record<string, unknown>[] } & Record<string, unknown>;
  practice: Record<string, unknown>;
  references: Record<string, unknown>;
  review?: Record<string, unknown>;
}): void;
