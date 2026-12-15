import { platformFetchStatus } from '@linearbits/shared/api/client';

export type AdminCourseSource = {
  id: string;
  title: string;
  /** Set when an extension pack's catalog installed the course; absent for built-in courses. */
  packId?: string;
  archived: boolean;
  topics: number;
  lessons: number;
  problems: number;
  checkpoints: number;
};

export type AdminCourseSources = {
  catalogDigest: string;
  courses: AdminCourseSource[];
};

const COUNTS = ['topics', 'lessons', 'problems', 'checkpoints'] as const;

function isCourse(value: unknown): value is AdminCourseSource {
  if (!value || typeof value !== 'object') return false;
  const course = value as Record<string, unknown>;
  return (
    typeof course.id === 'string' &&
    typeof course.title === 'string' &&
    (course.packId === undefined || typeof course.packId === 'string') &&
    typeof course.archived === 'boolean' &&
    COUNTS.every((key) => Number.isInteger(course[key]))
  );
}

export async function fetchAdminCourseSources(): Promise<AdminCourseSources> {
  const res = await platformFetchStatus<AdminCourseSources>('/api/content/admin/courses', {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(res.error || `Could not load courses (${res.status}).`);
  const data = res.data;
  if (
    !data ||
    typeof data.catalogDigest !== 'string' ||
    !Array.isArray(data.courses) ||
    !data.courses.every(isCourse)
  ) {
    throw new Error('The courses response was malformed.');
  }
  return data;
}
