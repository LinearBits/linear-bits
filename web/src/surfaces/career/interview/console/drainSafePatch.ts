import type { UpdateInterviewPatch } from '@/platform/api/interviewApi';

/**
 * The PATCH fields the server still writes while the `interview` release flag
 * drains the product: the debrief (notes, rubric, recommendation) and turning
 * the invite link off. Any other field in the same PATCH gets the whole request
 * refused with 503, so a batch that also carries the timeline, the board lock,
 * questions or settings would keep the debrief from ever saving.
 *
 * Mirrors `interviewPatchDrainSafe` in backend/internal/domains/career/interview/api.go;
 * TestInterviewPatchDrainSafeFieldsArePinned (release_flags_test.go) reads this
 * list and fails when the two disagree.
 */
const DRAIN_SAFE_PATCH_FIELDS = ['notes', 'rubric', 'recommendation'] as const;

type DrainSafeField = (typeof DRAIN_SAFE_PATCH_FIELDS)[number];

const isDrainSafeField = (key: string): key is DrainSafeField =>
  (DRAIN_SAFE_PATCH_FIELDS as readonly string[]).includes(key);

export interface DrainSplit {
  /** What a draining server still accepts. */
  safe: UpdateInterviewPatch;
  /** What it refuses until the product is back. */
  held: UpdateInterviewPatch;
}

/**
 * Split a batch into what a draining server accepts and what it refuses.
 * `expectedUpdatedAt` is a guard, not a field: it belongs to the request, so
 * neither half carries it.
 */
export function splitDrainSafePatch(patch: UpdateInterviewPatch): DrainSplit {
  const safe: Record<string, unknown> = {};
  const held: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'expectedUpdatedAt' || value === undefined) continue;
    if (isDrainSafeField(key) || (key === 'guestLinkEnabled' && value === false)) {
      safe[key] = value;
    } else {
      held[key] = value;
    }
  }
  return { safe: safe as UpdateInterviewPatch, held: held as UpdateInterviewPatch };
}

export const hasPatchFields = (patch: UpdateInterviewPatch): boolean =>
  Object.keys(patch).some((key) => key !== 'expectedUpdatedAt');

/** Held fields that are more than background bookkeeping (the beat timeline). */
export const holdsForegroundFields = (patch: UpdateInterviewPatch): boolean =>
  Object.keys(patch).some((key) => key !== 'timeline' && key !== 'expectedUpdatedAt');
