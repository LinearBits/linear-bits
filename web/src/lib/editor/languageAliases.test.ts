import { describe, expect, it } from 'vitest';
import { LANGUAGE_ALIASES, normalizeEditorLanguage } from './languageAliases';
import { normalizeProgrammingLanguage, PROGRAMMING_LANGUAGES } from '@/lib/programmingLanguage';
import { normalizeRunLang } from '@/lib/run/runnerTypes';

/**
 * THE GATE that replaced a "keep these in sync" comment.
 *
 * Three normalizers resolve language ids for three different jobs — the editor's
 * grammar/indent choice, the sandbox's engine choice, and the closed enum the
 * runner-variant generators read. They used to carry three hand-copied alias lists,
 * and the drift was silent rather than loud: content tagged `golang` ran as Go in
 * the sandbox while the editor fell through to plain text (no highlighting, no Go
 * grammar, spaces instead of tabs). Nothing failed; it just looked broken.
 *
 * So: walk the one table and assert all three agree on every entry. Any alias added
 * to LANGUAGE_ALIASES is covered the moment it is added, and an entry deleted from
 * the table while a normalizer still special-cases it shows up as a fixed-point
 * failure below.
 */

const aliases = Object.entries(LANGUAGE_ALIASES);
const canonicalIds = [...new Set(Object.values(LANGUAGE_ALIASES))];

/** The closed enum's answer for a canonical id: itself when a member, else null. */
function expectedEnumAnswer(canonical: string): string | null {
  return (PROGRAMMING_LANGUAGES as readonly string[]).includes(canonical) ? canonical : null;
}

describe('LANGUAGE_ALIASES', () => {
  it('has entries', () => {
    expect(aliases.length).toBeGreaterThan(0);
  });

  it.each(aliases)('resolves %s consistently across all three normalizers', (alias, canonical) => {
    expect(normalizeEditorLanguage(alias)).toBe(canonical);
    expect(normalizeRunLang(alias)).toBe(canonical);
    expect(normalizeProgrammingLanguage(alias)).toBe(expectedEnumAnswer(canonical));
  });

  it.each(aliases)('resolves %s the same when padded and upper-cased', (alias, canonical) => {
    const messy = `  ${alias.toUpperCase()}\t`;
    expect(normalizeEditorLanguage(messy)).toBe(canonical);
    expect(normalizeRunLang(messy)).toBe(canonical);
    expect(normalizeProgrammingLanguage(messy)).toBe(expectedEnumAnswer(canonical));
  });

  it.each(canonicalIds)(
    'leaves the canonical id %s alone (no alias resolves to another alias)',
    (canonical) => {
      expect(normalizeEditorLanguage(canonical)).toBe(canonical);
      expect(normalizeRunLang(canonical)).toBe(canonical);
      expect(normalizeProgrammingLanguage(canonical)).toBe(expectedEnumAnswer(canonical));
    },
  );

  it.each([...PROGRAMMING_LANGUAGES])('leaves the enum member %s alone', (language) => {
    expect(normalizeEditorLanguage(language)).toBe(language);
    expect(normalizeRunLang(language)).toBe(language);
    expect(normalizeProgrammingLanguage(language)).toBe(language);
  });

  it('keeps the enum closed: a shared alias does not widen it', () => {
    // `js`/`ts`/`node`/`jsx`/`tsx` are real aliases in the shared table, and the
    // editor and runner both honour them. The enum must still answer null — its
    // null is what tells runnerVariantIdentity a variant is not executable.
    for (const alias of ['js', 'jsx', 'ts', 'tsx', 'node']) {
      expect(normalizeRunLang(alias)).not.toBe(alias);
      expect(normalizeProgrammingLanguage(alias)).toBeNull();
    }
    expect(normalizeProgrammingLanguage('rust')).toBeNull();
    expect(normalizeProgrammingLanguage('typescript')).toBeNull();
    expect(normalizeProgrammingLanguage(undefined)).toBeNull();
  });

  it('passes unknown ids through unchanged in the two open normalizers', () => {
    expect(normalizeEditorLanguage('Rust')).toBe('rust');
    expect(normalizeRunLang(' RUST ')).toBe('rust');
    expect(normalizeEditorLanguage()).toBe('');
    expect(normalizeRunLang()).toBe('');
  });
});
