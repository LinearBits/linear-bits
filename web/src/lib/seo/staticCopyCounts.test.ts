import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUTE_LIST } from './routes';
import * as site from './site';
import { TITLE_SUFFIX } from './site';

/**
 * Guardrails for the copy that ships as static HTML.
 *
 * The audit found five different problem counts on the site (391, 380+, 395,
 * "20 free" vs 19 vs 24, "15-Topic" maps vs 22) because each page typed its own.
 * Live pages render counts from `useSiteStats()`; the crawler shells, the boot
 * HTML and the SEO constants are static, so they must not carry one at all.
 */
const linearLearn = join(__dirname, '..', '..', '..');
const STATIC_ARTIFACTS = {
  'public/seo-route-shells.json': readFileSync(
    join(linearLearn, 'public', 'seo-route-shells.json'),
    'utf8',
  ),
  'index.html': readFileSync(join(linearLearn, 'index.html'), 'utf8'),
  'public/llms.txt': readFileSync(join(linearLearn, 'public', 'llms.txt'), 'utf8'),
};

const HARD_CODED_COUNTS: readonly [string, RegExp][] = [
  ['391', /(?<![\d.])391(?![\d.])/],
  ['380+', /380\+/],
  ['20 free', /\b20 free\b/i],
  ['15-Topic', /\b15-topic\b/i],
];

const siteStrings = Object.entries(site).filter(
  (entry): entry is [string, string] => typeof entry[1] === 'string',
);

/** Proper nouns and acronyms a sentence-case route title may capitalise. */
const PROPER_WORDS = new Set([
  'BigO',
  'City',
  'Memory',
  'House',
  'Scene',
  'Book',
  'Game',
  'Dojo',
  'Dojos',
  'DSA',
  'Anki',
  'LinearBits',
  'Pro',
]);

describe('static copy', () => {
  it.each(Object.keys(STATIC_ARTIFACTS))('%s carries no hard-coded library count', (name) => {
    const text = STATIC_ARTIFACTS[name as keyof typeof STATIC_ARTIFACTS];
    for (const [label, pattern] of HARD_CODED_COUNTS) {
      const match = pattern.exec(text);
      expect(
        match ? text.slice(Math.max(0, match.index - 60), match.index + 40) : null,
        `${name} hard-codes "${label}"`,
      ).toBeNull();
    }
  });

  it('keeps counts out of the SEO constants and the route table', () => {
    const strings = [
      ...siteStrings.map(([key, value]) => [`site.${key}`, value] as const),
      ...ROUTE_LIST.flatMap((route) => [
        [`${route.key}.title`, route.title] as const,
        [`${route.key}.description`, route.description] as const,
        [`${route.key}.summary`, route.summary] as const,
      ]),
    ];
    for (const [where, value] of strings) {
      for (const [label, pattern] of HARD_CODED_COUNTS) {
        expect(pattern.test(value), `${where} hard-codes "${label}"`).toBe(false);
      }
    }
  });

  it('describes routes without the unexplained "3D" and "1:12" claims', () => {
    for (const route of ROUTE_LIST) {
      for (const value of [route.title, route.description, route.summary]) {
        expect(value, route.key).not.toMatch(/\b3D\b|1:12/);
      }
    }
  });

  it('titles every route in sentence case with one brand suffix and no pipe', () => {
    // The platform root and Learn's landing lead with the brand (`LinearBits — …`)
    // instead of a suffix.
    for (const route of ROUTE_LIST.filter(
      (row) => row.key !== 'home' && row.key !== 'learn-landing',
    )) {
      expect(route.title.endsWith(` ${TITLE_SUFFIX}`), route.key).toBe(true);
      const label = route.title.slice(0, -` ${TITLE_SUFFIX}`.length);
      expect(label, route.key).not.toMatch(/[|·]/);
      const capitalised = label
        .split(/\s+/)
        .slice(1)
        .filter((word) => /^[A-Z]/.test(word) && !PROPER_WORDS.has(word.replace(/[^A-Za-z]/g, '')));
      expect(capitalised, `${route.key}: "${label}"`).toEqual([]);
    }
  });
});
