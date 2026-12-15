import type { ProblemSimilarDialogProps } from '@/lib/memory/memoryRoomHost';

/**
 * Fallback when the sibling `../../linear-memory-language-oss` checkout is not present
 * (standalone Learn builds and typechecks): the Memory Language UI renders nothing.
 */
export function ProblemSimilarDialog(_props: ProblemSimilarDialogProps) {
  return null;
}
