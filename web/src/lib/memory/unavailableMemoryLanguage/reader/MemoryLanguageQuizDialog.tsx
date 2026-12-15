import type { MemoryLanguageQuizDialogProps } from '@/lib/memory/memoryLanguageQuizHost';

/**
 * Fallback when the sibling `../../linear-memory-language-oss` checkout is not present
 * (standalone Learn builds and typechecks): the Memory Language UI renders nothing.
 */
export function MemoryLanguageQuizDialog(_props: MemoryLanguageQuizDialogProps) {
  return null;
}
