import type { memoryLanguageSeoChapter } from '@/lib/memory/memoryLanguageSeo';

/**
 * Fallback when the sibling `../../linear-memory-language-oss` checkout is not present:
 * no chapters. The chapters generator skips without the checkout, so the
 * committed `content/_generated/memoryLanguageChapters.ts` stays as it is.
 */
export const MEMORY_LANGUAGE_QUIZ_CHAPTERS: readonly Parameters<
  typeof memoryLanguageSeoChapter
>[0][] = [];
