import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEME_FONT_FAMILIES, THEME_LABELS } from './catalog.generated';
import {
  BASE_THEME_IDS,
  DEFAULT_THEME_PRESET,
  HYBRID_THEME_IDS,
  THEME_META,
  THEME_PRESETS,
  getThemeSource,
  normalizeThemePreset,
  type ThemePreset,
} from './registry';

/**
 * These used to be `toHaveLength(20)` / `toHaveLength(12)` / `toHaveLength(8)`.
 * A count is not an invariant: it passes for any twenty ids, so it caught
 * nothing that mattered and failed on every deliberate addition, which taught
 * whoever added a preset to edit the number rather than read the test. What is
 * asserted below instead are relationships that must hold for ANY number of
 * presets, so adding a raw stylesheet needs no edit here at all.
 */
describe('theme catalog invariants', () => {
  it('is exactly the base ids followed by the hybrid ids, with no duplicates', () => {
    expect(THEME_PRESETS).toEqual([...BASE_THEME_IDS, ...HYBRID_THEME_IDS]);
    expect(new Set(THEME_PRESETS).size).toBe(THEME_PRESETS.length);
    expect(BASE_THEME_IDS.length).toBeGreaterThan(0);
    expect(HYBRID_THEME_IDS.length).toBeGreaterThan(0);
    for (const id of BASE_THEME_IDS) {
      expect(HYBRID_THEME_IDS as readonly string[]).not.toContain(id);
    }
  });

  it('normalizes every preset id to itself', () => {
    for (const id of THEME_PRESETS) {
      expect(normalizeThemePreset(id)).toBe(id);
      // normalizeThemePreset lower-cases before matching, so an id that is not
      // already lower-case kebab could never round-trip from a share URL.
      expect(id).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
    }
  });

  it('exposes one metadata entry per preset, in catalog order', () => {
    expect(THEME_META.map((meta) => meta.id)).toEqual([...THEME_PRESETS]);
    for (const meta of THEME_META) {
      expect(meta.label).toBe(THEME_LABELS[meta.id]);
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.swatch.length).toBeGreaterThan(0);
      expect(meta.kind).toBe(
        (BASE_THEME_IDS as readonly string[]).includes(meta.id) ? 'base' : 'hybrid',
      );
    }
  });

  it('keeps the generated ids a literal union rather than plain string', () => {
    // The catalog is emitted with `as const` precisely so ThemePreset stays a
    // union of the twenty ids. If it ever widened to `string`, the directive
    // below would become an unused-expect-error and fail this file — so the
    // guarantee is checked in both directions, not just asserted.
    const valid: ThemePreset = 'mint-saas';
    // @ts-expect-error not a preset id
    const invalid: ThemePreset = 'not-a-theme';
    expect(THEME_PRESETS).toContain(valid);
    expect(normalizeThemePreset(invalid)).toBe(DEFAULT_THEME_PRESET);
  });

  it('defaults to a preset that exists', () => {
    expect(THEME_PRESETS).toContain(DEFAULT_THEME_PRESET);
  });

  it('falls back to default for unknown values', () => {
    expect(normalizeThemePreset(undefined)).toBe(DEFAULT_THEME_PRESET);
    expect(normalizeThemePreset('not-a-theme')).toBe(DEFAULT_THEME_PRESET);
  });

  it('keeps semantic state and team colors coherent in every mode', () => {
    const expected = {
      light: { good: '#18794e', warn: '#946800', bad: '#b42318' },
      dark: { good: '#6ce9a6', warn: '#fec84b', bad: '#f97066' },
    } as const;

    for (const id of THEME_PRESETS) {
      const source = getThemeSource(id);
      if (!source) throw new Error(`Missing generated theme source: ${id}`);
      for (const mode of ['light', 'dark'] as const) {
        const tokens = source[mode];
        expect(tokens.focus).toBe(tokens.ring);
        expect(tokens['edge-clash']).toBe(tokens.bad);
        expect(tokens.good).toBe(expected[mode].good);
        expect(tokens.warn).toBe(expected[mode].warn);
        expect(tokens.bad).toBe(expected[mode].bad);
        expect(tokens['team1-text']).toContain(tokens['team1-stroke']);
        expect(tokens['team2-text']).toContain(tokens['team2-stroke']);
        expect(tokens['text-3']).not.toContain('transparent');
      }
    }
  });
});

/* ------------------------------------------------------------------------ *
 * Font requests
 * ------------------------------------------------------------------------ */

/**
 * The boot families are re-derived here from the runtime module that builds the
 * first-paint request, NOT imported from the generated catalog. The whole point
 * of this block is to catch a generator that subtracts the wrong set, so it has
 * to read the same source the browser obeys rather than trust the generator's
 * own answer.
 */
const bootFontFamilies = new Set(
  [
    ...readFileSync(
      new URL('../../lib/runtime/externalFonts.ts', import.meta.url),
      'utf8',
    ).matchAll(/[?&]family=([^&'"`\s]+)/g),
  ].map((match) => (match[1] ?? '').split(':')[0]?.replace(/\+/g, ' ') ?? ''),
);

/** Keywords a browser resolves without a download; mirrors the generator's list. */
const LOCALLY_RESOLVED_FAMILIES = new Set([
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'system-ui',
  '-apple-system',
  'blinkmacsystemfont',
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
]);

/** The family a browser actually tries to download first, or null if none. */
function primaryFontFamily(stack: string): string | null {
  const first = (stack.split(',')[0] ?? '').trim().replace(/^['"]|['"]$/g, '');
  if (!first) return null;
  return LOCALLY_RESOLVED_FAMILIES.has(first.toLowerCase()) ? null : first;
}

/** `Plus+Jakarta+Sans:wght@400;500;600` -> `Plus Jakarta Sans`. */
function familyOfSpec(spec: string): string {
  return spec.split(':')[0]?.replace(/\+/g, ' ') ?? spec;
}

/**
 * Families a preset renders in and must therefore fetch: the primary sans and
 * mono of BOTH its token sets (rose-future uses a different sans in dark mode),
 * minus what index.html already loaded.
 */
function requiredFamilies(id: (typeof THEME_PRESETS)[number]): string[] {
  const source = getThemeSource(id);
  if (!source) throw new Error(`Missing generated theme source: ${id}`);
  const required = new Set<string>();
  for (const mode of ['light', 'dark'] as const) {
    for (const role of ['sans', 'mono'] as const) {
      const family = primaryFontFamily(source[mode][role]);
      if (family && !bootFontFamilies.has(family)) required.add(family);
    }
  }
  return [...required];
}

describe('theme font requests', () => {
  it('parses the first-paint families out of externalFonts.ts', () => {
    // A failed parse would make every family look un-requested and turn the two
    // assertions below into no-ops in one direction each.
    expect(bootFontFamilies.size).toBeGreaterThan(0);
  });

  it("covers the primary sans and mono of both of every preset's token sets", () => {
    for (const id of THEME_PRESETS) {
      const requested = THEME_FONT_FAMILIES[id].map(familyOfSpec);
      for (const family of requiredFamilies(id)) {
        expect(
          requested,
          `${id} renders in ${family} but never requests it — it falls back to system-ui`,
        ).toContain(family);
      }
    }
  });

  it('requests nothing a preset does not render in', () => {
    // The other direction, so the rule can only shrink: a family left behind
    // after a raw stylesheet changes is a download nothing on the page names.
    for (const id of THEME_PRESETS) {
      const required = requiredFamilies(id);
      for (const spec of THEME_FONT_FAMILIES[id]) {
        expect(
          required,
          `${id} requests ${familyOfSpec(spec)}, which none of its token sets name`,
        ).toContain(familyOfSpec(spec));
      }
    }
  });

  it('asks each family for a weight axis', () => {
    for (const id of THEME_PRESETS) {
      for (const spec of THEME_FONT_FAMILIES[id]) {
        // Google Fonts drops the whole stylesheet when an axis is malformed, so
        // a spec without one silently removes the font for that preset.
        expect(spec, `${id} font spec`).toMatch(/^[^:]+:[a-z,]*wght@[\d.;]+$/);
      }
    }
  });
});
