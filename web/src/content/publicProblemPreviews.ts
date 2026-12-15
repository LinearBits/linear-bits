import { PUBLIC_PROBLEM_PREVIEW_SNAPSHOT } from './_generated/publicProblemPreviews';
import {
  PUBLIC_PROBLEM_PREVIEW_VERSION,
  type PublicProblemPreview,
} from './publicProblemPreviewContract';

export { PUBLIC_PROBLEM_PREVIEW_VERSION };
export type { PublicProblemPreview };

export const PUBLIC_PROBLEM_PREVIEWS: readonly PublicProblemPreview[] = Object.freeze(
  PUBLIC_PROBLEM_PREVIEW_SNAPSHOT.map((preview) =>
    Object.freeze({
      ...preview,
      room: preview.room ? Object.freeze(preview.room) : null,
      recall: Object.freeze(preview.recall),
      relatedItemIds: Object.freeze(preview.relatedItemIds),
    }),
  ),
);

const BY_ID = new Map(PUBLIC_PROBLEM_PREVIEWS.map((preview) => [preview.itemId, preview]));

export function publicProblemPreview(
  itemId: string | null | undefined,
): PublicProblemPreview | null {
  const key = itemId?.trim();
  return key ? (BY_ID.get(key) ?? null) : null;
}
