import type {
  CourseEvidenceItemRow,
  CourseEvidenceReason,
  CourseEvidenceRow,
} from '@linearbits/shared/api/learningRows';

const STILL_NEEDS: Partial<Record<CourseEvidenceReason, string>> = {
  not_read: 'not read yet',
  checkpoint_not_passed: 'checkpoint not passed yet',
  needs_verified_run: 'needs a verified run on the current version',
  needs_verified_run_or_recall: 'needs a verified run or a Recall Dojo pass',
  unsupported_kind: 'cannot be completed yet',
};

type CourseEvidenceGap = Readonly<{ count: number; short: string; detail: string }>;

/**
 * What the server still needs before the course counts as complete, or null
 * when it already does. Titles come from the caller's catalog.
 */
export function courseEvidenceGap(
  evidence: CourseEvidenceRow,
  titleOf: (itemId: string) => string,
  shown = 3,
): CourseEvidenceGap | null {
  if (evidence.complete) return null;
  const open = evidence.items.filter((item: CourseEvidenceItemRow) => !item.complete);
  if (!open.length) return null;
  const listed = open
    .slice(0, shown)
    .map((item) => `${titleOf(item.itemId)}: ${STILL_NEEDS[item.reason] ?? 'not complete yet'}`);
  const more = open.length > shown ? ` (+${open.length - shown} more)` : '';
  return {
    count: open.length,
    short: `${open.length} ${open.length === 1 ? 'item' : 'items'} to finish`,
    detail: `Not complete on your account yet. ${listed.join('; ')}${more}.`,
  };
}
