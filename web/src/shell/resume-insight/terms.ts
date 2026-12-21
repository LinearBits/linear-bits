import { escapeRegExp } from '@linearbits/shared/escapeRegExp';
import type { ResumeTerm } from '@/platform/api/resumesApi';
import { canonicalSkill, findEntitySpans, skillDedupKey, type EntityTextSpan } from './vocabulary';

/**
 * Finds and explains the terms of one résumé: every skill the vocabulary knows,
 * plus the terms its reader explained when it was uploaded (its glossary).
 */
export interface TermFinder {
  /** Explainable mentions in `text`, sorted by start, non-overlapping. */
  find: (text: string) => EntityTextSpan[];
  /** What the upload said about a term; null when it said nothing. */
  note: (key: string) => ResumeTerm | null;
}

/** Matches `term` as whole words. Short names keep their case: "ICU" is a unit, "icu" a typo. */
export function termPattern(term: string): RegExp {
  const words = term.trim().split(/\s+/).map(escapeRegExp).join('\\s+');
  return new RegExp(`(?<![\\w.])(?:${words})(?![\\w+#])`, term.trim().length <= 3 ? 'g' : 'gi');
}

function keepLongest(candidates: EntityTextSpan[]): EntityTextSpan[] {
  const ordered = [...candidates].sort(
    (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start),
  );
  const spans: EntityTextSpan[] = [];
  let lastEnd = -1;
  for (const span of ordered) {
    if (span.start < lastEnd) continue;
    spans.push(span);
    lastEnd = span.end;
  }
  return spans;
}

/** Knows the vocabulary only, titles included. */
export const VOCABULARY_FINDER: TermFinder = { find: findEntitySpans, note: () => null };

export function createTermFinder(
  glossary: readonly ResumeTerm[] | undefined,
  { titles = false }: { titles?: boolean } = {},
): TermFinder {
  const notes = new Map<string, ResumeTerm>();
  const patterns: { key: string; re: RegExp }[] = [];
  for (const entry of glossary ?? []) {
    const term = entry.term.trim();
    if (!term || notes.has(skillDedupKey(term))) continue;
    notes.set(skillDedupKey(term), entry);
    // The vocabulary already finds the skills it knows, and tells "Go" from "go".
    if (!canonicalSkill(term)) patterns.push({ key: term, re: termPattern(term) });
  }
  return {
    note: (key) => notes.get(skillDedupKey(key)) ?? null,
    find: (text) => {
      if (!text) return [];
      const spans = [...findEntitySpans(text)];
      for (const { key, re } of patterns) {
        for (const match of text.matchAll(re)) {
          spans.push({
            start: match.index,
            end: match.index + match[0].length,
            kind: 'skill',
            key,
          });
        }
      }
      const kept = patterns.length > 0 ? keepLongest(spans) : spans;
      return titles ? kept : kept.filter((span) => span.kind !== 'title');
    },
  };
}
