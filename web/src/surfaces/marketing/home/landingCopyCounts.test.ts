import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Guardrail: landing copy never types a library count or a retired claim.
 * Problem, free, map, room and district numbers come from
 * `@/shell/config/siteStats`; a literal in source drifts the day the catalog
 * changes (the 2026-11-03 audit found 391, 380+, 20 free and "15-Topic" on
 * one site). Comments may cite numbers; strings and JSX may not.
 */
const HOME_DIR = fileURLToPath(new URL('.', import.meta.url));

/** `city/` is the cast data; `LandingPricing*` belongs to the pricing surface. */
function isLandingSource(path: string): boolean {
  const rel = relative(HOME_DIR, path);
  if (!/\.(ts|tsx)$/.test(rel) || /\.test\.(ts|tsx)$/.test(rel)) return false;
  return !rel.startsWith('city/') && !rel.startsWith('LandingPricing');
}

function landingSources(dir: string = HOME_DIR): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return landingSources(path);
    return isLandingSource(path) ? [path] : [];
  });
}

/**
 * Blanks block comments (keeping their newlines, so line numbers hold) and `//`
 * line comments (a URL's `://` is not one).
 */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ''))
    .replace(/(^|\s)\/\/.*$/gm, '$1');
}

const FORBIDDEN: readonly { label: string; re: RegExp }[] = [
  { label: 'a typed library size (380–399)', re: /\b3[89]\d\b/ },
  { label: 'an "N+" library count', re: /\b\d+\+/ },
  { label: 'an "N-Topic" count', re: /\b\d+-topic\b/i },
  { label: 'an "N free" count', re: /\b\d+ free\b/i },
  { label: 'a typed problem count', re: /\b\d+ (?:core |interview )*problems?\b/i },
  { label: 'a typed district count', re: /\b\d+ (?:BigO City )?districts?\b/i },
  { label: 'a typed map count', re: /\b\d+ (?:mind )?maps?\b/i },
  { label: 'a typed room count', re: /\b\d+ rooms?\b/i },
  { label: 'a typed topic count', re: /\b\d+ topics?\b/i },
  { label: 'a "3D" room claim (rooms are 2D paintings)', re: /\b3D\b/ },
  { label: 'an unexplained "1:12" scale claim', re: /\b1:12\b/ },
  { label: 'a misspelled brand (BigO City)', re: /\bBig[- ]O City\b/ },
  {
    label: 'the retired Interview Day Guarantee',
    re: /Interview ?Day Guarantee|InterviewGuarantee/,
  },
];

describe('landing copy guardrail', () => {
  it('scans the landing sources', () => {
    const files = landingSources().map((path) => relative(HOME_DIR, path));
    expect(files).toContain('LandingExperience.tsx');
    expect(files).toContain('LandingSiteFooter.tsx');
    expect(files).toContain('homeContent.ts');
    expect(files.some((file) => file.startsWith('city/'))).toBe(false);
  });

  it('catches the counts the 2026-11-03 audit found', () => {
    for (const sample of [
      '391, a room for each',
      'the complete 380+ problem library',
      '15-Topic Interactive Mind Maps',
      'Explore 20 free',
      'Explore 20 core problems',
      '11 BigO City districts',
      'Walk this 3D Room',
      'a 1:12 diorama',
      'Big-O City',
    ]) {
      expect(FORBIDDEN.some(({ re }) => re.test(sample))).toBe(true);
    }
    expect(FORBIDDEN.some(({ re }) => re.test('{countLabel(problemCount, "problem")}'))).toBe(
      false,
    );
  });

  it('types no library count or retired claim into landing copy', () => {
    const hits: string[] = [];
    for (const path of landingSources()) {
      const lines = stripComments(readFileSync(path, 'utf8')).split('\n');
      lines.forEach((line, index) => {
        for (const { label, re } of FORBIDDEN) {
          if (re.test(line)) {
            hits.push(`${relative(HOME_DIR, path)}:${index + 1} ${label}: ${line.trim()}`);
          }
        }
      });
    }
    expect(hits).toEqual([]);
  });
});
