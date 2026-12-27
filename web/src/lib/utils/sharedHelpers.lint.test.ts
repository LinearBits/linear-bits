import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Guard against re-introducing local copies of helpers that already have a
 * canonical home in `src/lib/utils/`.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '../..');
const UTILS_DIR = join(SRC, 'lib/utils');

const HELPER_NAMES = [
  'plural',
  'countLabel',
  'isRecord',
  'clamp',
  'escapeHtml',
  'escapeHtmlAttribute',
  'escapeRegExp',
  'shuffle',
] as const;

const TOP_LEVEL_DECLARATION = new RegExp(
  String.raw`^(?:export\s+)?(?:const|let|var|function)\s+(${HELPER_NAMES.join('|')})\b`,
);

/**
 * Intentional exceptions with distinct semantics or runtime constraints.
 */
const ALLOWLIST: ReadonlyMap<string, string> = new Map([
  [
    'src/surfaces/learning/article-studio/articleDocInline.ts:escapeHtml',
    'Runs in plain Node via --experimental-strip-types without path aliases; must import types only.',
  ],
]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === 'node_modules' || entry === '_generated') return [];
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry) && !/\.(test|testSupport)\.tsx?$/.test(entry) ? [full] : [];
  });
}

describe('shared helpers in src/lib/utils', () => {
  it('forbids local re-declarations outside src/lib/utils', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(SRC)) {
      if (file.startsWith(UTILS_DIR)) continue;
      const rel = file.replace(SRC, 'src');
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        const match = TOP_LEVEL_DECLARATION.exec(line);
        if (!match) return;
        const key = `${rel}:${match[1]}`;
        if (ALLOWLIST.has(key)) return;
        offenders.push(`${rel}:${index + 1}  ${line.trim().slice(0, 110)}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
