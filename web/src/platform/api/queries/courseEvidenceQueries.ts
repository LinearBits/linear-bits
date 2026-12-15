/** The server's course-completion verdict, item by item. */
import type { CourseEvidenceRow } from '@linearbits/shared/api/learningRows';
import { platformFetchResult } from '../platformClient';
import { accountQuery, platformData, type AccountQuery } from '../query/accountQuery';

export function courseEvidenceQuery(courseId: string): AccountQuery<CourseEvidenceRow | null> {
  const id = courseId.trim();
  return accountQuery(['learning', 'course-evidence', id], (signal) =>
    platformData(
      platformFetchResult<CourseEvidenceRow>(
        `/api/enrollments/${encodeURIComponent(id)}/evidence`,
        {
          cache: 'no-store',
          signal,
        },
      ),
    ),
  );
}
