import { describe, expect, it } from 'vitest';
import type { CourseEvidenceItemRow } from '@linearbits/shared/api/learningRows';
import { courseEvidenceGap } from './courseEvidenceSummary';

const item = (
  itemId: string,
  reason: CourseEvidenceItemRow['reason'],
  complete = false,
): CourseEvidenceItemRow => ({
  itemId,
  kind: 'problem',
  contentVersion: 'v1',
  complete,
  reason,
  assisted: false,
});

describe('courseEvidenceGap', () => {
  it('is nothing once the server counts the course complete', () => {
    expect(courseEvidenceGap({ courseId: 'c', complete: true, items: [] }, (id) => id)).toBeNull();
  });

  it('lists what each open item still needs, a few at a time', () => {
    const gap = courseEvidenceGap(
      {
        courseId: 'c',
        complete: false,
        items: [
          item('read-me', 'read', true),
          item('lesson', 'not_read'),
          item('check', 'checkpoint_not_passed'),
          item('stale', 'needs_verified_run'),
          item('fresh', 'needs_verified_run_or_recall'),
        ],
      },
      (id) => id.toUpperCase(),
      2,
    );
    expect(gap?.count).toBe(4);
    expect(gap?.short).toBe('4 items to finish');
    expect(gap?.detail).toBe(
      'Not complete on your account yet. LESSON: not read yet; CHECK: checkpoint not passed yet (+2 more).',
    );
  });
});
