import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MEMORY_DISTRICTS, MEMORY_LANGUAGE_RETIRED_NAMES, guideName } from './memoryLanguage';
import { MEMORY_ROOM_CHARACTER_IDS } from './memoryRoomCharacters';

/**
 * Guardrail: marketing and funnel pages read guides, districts and room objects
 * from `memoryLanguage.ts`. A name typed into page copy is how Two Sum II came
 * to be "Ness and the balance scale" on one page and Leo with a caliper in the
 * room — so these pages may not spell a guide or district at all.
 */
const SRC = resolve(__dirname, '../..');

const GUARDED_ROOTS = [
  'surfaces/marketing/atlas',
  'surfaces/marketing/company',
  'surfaces/marketing/showcase',
  'surfaces/platform/integrations',
  'surfaces/platform/embed',
  'surfaces/learning/dojo/duel',
  'surfaces/account/onboarding',
  'surfaces/learning/learn/pattern-verse',
  'surfaces/learning/tools',
  'lib/integrations',
  'lib/ast',
  'lib/badges',
];

/** Cast and room data — the registry's sources — may spell names. */
const ALLOWED_FILES = new Set([
  'surfaces/learning/learn/pattern-verse/patternVerseCharacters.ts',
  'surfaces/learning/learn/pattern-verse/patternVersePortraitAssets.ts',
]);

/** UI phrases that contain a guide's name as an ordinary word. */
const ALLOWED_PHRASES = ['Challenge Link Copied'];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.|\.testSupport\./.test(name) ? [path] : [];
  });
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "H" and "Link" are ordinary letters and words, so only their forms that can only be names count. */
const AMBIGUOUS = new Set(['H', 'Link']);

const guideNames = [...new Set(MEMORY_ROOM_CHARACTER_IDS.map((id) => guideName(id)))].filter(
  (name) => !AMBIGUOUS.has(name),
);

const FORBIDDEN: readonly RegExp[] = [
  ...guideNames.map((name) => new RegExp(`\\b${escape(name)}\\b`)),
  // Shouted cast names ("LEO", "LINK:") read as data typed into copy.
  ...[...guideNames, 'Link'].map((name) => new RegExp(`\\b${escape(name.toUpperCase())}\\b`)),
  /\bLink\b/,
  /\bH ·/,
  ...MEMORY_DISTRICTS.map((d) => new RegExp(escape(d.district))),
  ...MEMORY_LANGUAGE_RETIRED_NAMES.map((name) => new RegExp(`\\b${escape(name)}\\b`)),
];

describe('memory-language guardrail', () => {
  it('keeps guide and district names out of page copy (read them from memoryLanguage.ts)', () => {
    const offenders: string[] = [];
    for (const root of GUARDED_ROOTS) {
      for (const file of sourceFiles(join(SRC, root))) {
        const rel = relative(SRC, file);
        if (ALLOWED_FILES.has(rel)) continue;
        let text = stripComments(readFileSync(file, 'utf8'));
        for (const phrase of ALLOWED_PHRASES) text = text.split(phrase).join('');
        text.split('\n').forEach((line, index) => {
          if (/^\s*import\b/.test(line)) return;
          for (const pattern of FORBIDDEN) {
            if (pattern.test(line)) offenders.push(`${rel}:${index + 1} ${pattern} ${line.trim()}`);
          }
        });
      }
    }
    expect(offenders).toEqual([]);
  });

  it('catches a typed guide or district name', () => {
    const hits = (line: string) => FORBIDDEN.some((pattern) => pattern.test(line));
    expect(hits("cue: 'Ness & the Balance Scale'")).toBe(true);
    expect(hits('<span>Guide: Link · Array Avenue</span>')).toBe(true);
    expect(hits("district: 'Array Ave & Hall of Scales'")).toBe(true);
    expect(hits('<b>LINK:</b>')).toBe(true);
    expect(hits('<CtaLink href="/start">')).toBe(false);
    expect(hits('Walk this room (3 min)')).toBe(false);
  });
});
