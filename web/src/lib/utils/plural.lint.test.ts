import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Guard for the biggest single defect class in the 2026-08 content audit: a
 * computed count rendered beside a hardcoded plural noun, so every one-item case
 * read "1 problems", "1 tests", "1 topics", "1 moves", "Delete 1 reports?".
 *
 * The rule: a `${…length}` / `${…Count}` / `{count}` interpolation may not be
 * immediately followed by a bare plural noun. Use `countLabel`/`plural` from
 * `@/lib/utils/plural`, or an inline `n === 1 ? … : …` ternary.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '../..');

/** Nouns this codebase actually counts in copy. Narrow on purpose: a wide list
 *  would flag identifiers and CSS rather than sentences. */
const NOUNS = [
  'problems',
  'tests',
  'topics',
  'items',
  'questions',
  'cases',
  'runs',
  'steps',
  'moves',
  'reports',
  'drafts',
  'keys',
  'rooms',
  'scenes',
  'cards',
  'samples',
  'faults',
  'sockets',
  'rebuilds',
  'lessons',
  'plans',
  'actions',
  'collaborators',
  // Second sweep: nouns the first pass's list missed but this codebase counts
  // in copy just as often.
  'blocks',
  'axes',
  'plates',
  'characters',
  'districts',
  'nodes',
  'projects',
  'words',
  'values',
  'checks',
  'bridges',
  'meetings',
  'prompts',
  'moments',
  'sections',
  'minutes',
  'tabs',
  'rows',
  'cues',
  'rules',
  'guides',
  'people',
  'entries',
  'files',
  'results',
  'matches',
  'hints',
  'notes',
  'tags',
  'levels',
  'attempts',
  'reviews',
  'courses',
  'chapters',
  'mistakes',
  'seconds',
  'buckets',
  'badges',
];

const COUNTED = new RegExp(
  String.raw`\$\{[^}]*(?:\.length|Count|count)[^}]*\}\s+(${NOUNS.join('|')})\b`,
);
/** JSX form: `{foo.length} problems` */
const COUNTED_JSX = new RegExp(String.raw`\{[^}<>]*(?:\.length|Count)\}\s+(${NOUNS.join('|')})\b`);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === 'node_modules' || entry === '_generated') return [];
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry) && !/\.(test|testSupport)\.tsx?$/.test(entry) ? [full] : [];
  });
}

describe('counted nouns in user-visible copy', () => {
  it('never renders a computed count beside a hardcoded plural', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        // A ternary on the same line is the inline form of the same fix.
        if (/\?\s*''\s*:\s*'s'|=== 1 \?|!== 1 \?/.test(line)) return;
        // `foo.length > 1 && …` proves the branch cannot render "1 noun".
        if (/\.length > 1\s*&&/.test(line)) return;
        // `arr[arr.length - 1]` interpolates an ELEMENT, not a count.
        if (/\.length - 1\]/.test(line)) return;
        // "N of M nouns" agrees with M, which the noun already matches; the
        // verb after it is what needs care, and that is not mechanical.
        if (/(\}|\b\d+)\s+of\s+(these\s+)?\$?\{/.test(line)) return;
        // "earned/total badges" is the same ratio written with a slash.
        if (/\}\/\$\{[^}]*\}\s+[a-z]+/.test(line)) return;
        if (COUNTED.test(line) || COUNTED_JSX.test(line)) {
          offenders.push(`${file.replace(SRC, 'src')}:${index + 1}  ${line.trim().slice(0, 110)}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});
