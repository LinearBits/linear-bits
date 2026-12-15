import { normalizeProgrammingLanguage, type ProgrammingLanguage } from '@/lib/programmingLanguage';
import {
  codeDraftsSnapshot,
  RUN_LANGUAGE_PREFIX,
  RUN_RECALL_LANGUAGE_PREFIX,
} from '@/store/persistence/codeDrafts';

export interface LearnerDraft {
  code: string;
  updatedAt: number;
  /**
   * Language of *this buffer*, read off the row key. The problem's own language
   * is no substitute: a learner solving a Go-authored problem in Python would
   * otherwise have their Python read with brace-nesting rules, which produces a
   * confident and completely wrong estimate rather than no estimate.
   */
  language: ProgrammingLanguage | null;
}

/**
 * The most recently edited saved Run Studio buffer. A current row, including
 * a clear, takes precedence over the legacy row for the same method.
 */
export function latestRunDraft(itemId: string): LearnerDraft | null {
  const drafts = codeDraftsSnapshot().drafts[itemId];
  if (!drafts) return null;
  let best: LearnerDraft | null = null;
  for (const [rowKey, entry] of Object.entries(drafts)) {
    const current = rowKey.startsWith(RUN_RECALL_LANGUAGE_PREFIX);
    if (!current && !rowKey.startsWith(RUN_LANGUAGE_PREFIX)) continue;
    const prefix = current ? RUN_RECALL_LANGUAGE_PREFIX : RUN_LANGUAGE_PREFIX;
    const methodKey = rowKey.slice(prefix.length);
    if (!current && drafts[`${RUN_RECALL_LANGUAGE_PREFIX}${methodKey}`]) continue;
    if (!entry.code.trim() || (best && entry.updatedAt <= best.updatedAt)) continue;
    best = {
      code: entry.code,
      updatedAt: entry.updatedAt,
      language: normalizeProgrammingLanguage(methodKey.split(':')[0]),
    };
  }
  return best;
}

export interface ReferenceVariant {
  text: string;
  lang?: string | undefined;
}

/**
 * The reference written in the same language as the learner's buffer, when the
 * problem ships one. Comparing a Python buffer against the Go reference would
 * never match, so the "this is still the untouched reference" guard below would
 * silently stop working for every language port.
 */
export function referenceForLanguage(
  variants: readonly ReferenceVariant[],
  language: ProgrammingLanguage | null,
): ReferenceVariant | undefined {
  const usable = variants.filter((variant) => variant.text.trim());
  if (!language) return usable[0];
  return usable.find((variant) => normalizeProgrammingLanguage(variant.lang) === language);
}

/**
 * True when the buffer is the learner's own work rather than the reference
 * solution sitting untouched in the editor. Reviewing the reference back to the
 * learner would be worse than saying nothing.
 */
export function isOwnWork(code: string, reference: string | undefined): boolean {
  if (!reference?.trim()) return true;
  const normalize = (value: string) => value.replace(/\r\n/g, '\n').trim();
  return normalize(code) !== normalize(reference);
}
