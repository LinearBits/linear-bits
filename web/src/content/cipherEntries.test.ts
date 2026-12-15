import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MEMORY_LANGUAGE_CIPHER_ART } from '@/content/_generated/memoryLanguageCipherArt';
import { MEMORY_LANGUAGE_SHOWCASE } from '@/content/_generated/memoryLanguageShowcase';
import { cipherArtKeysFor } from '@/lib/memory/cipherArtKeys';
import {
  CIPHER_CATEGORIES,
  CIPHER_CATEGORY_RULES,
  buildCipherEntries,
  cipherCategoryCounts,
} from './cipherEntries';

describe('cipherEntries', () => {
  const entries = buildCipherEntries();

  it('lists every showcase entry exactly once, in the art-key order', () => {
    expect(entries.map((e) => e.key)).toEqual(
      cipherArtKeysFor(MEMORY_LANGUAGE_SHOWCASE).map((e) => e.key),
    );
  });

  it('pictures every entry — the cipher ships no glyph-only cards', () => {
    const unpictured = entries.filter((e) => !e.art).map((e) => e.key);
    expect(unpictured).toEqual([]);
    for (const entry of entries) {
      expect(entry.art!.alt.length, entry.key).toBeGreaterThan(20);
      expect(entry.art!.thumb).toMatch(
        /^\/assets\/memory-language\/cipher\/[a-z]+\/[a-z0-9-]+\.webp$/,
      );
      expect(entry.art!.sheet).toMatch(/-sheet\.webp$/);
    }
  });

  it('matches the authored crop manifest key for key and alt for alt', () => {
    // The bake is a script; this is the drift check vitest can run without it.
    const crops = JSON.parse(
      readFileSync(new URL('../lib/memory/cipherArtCrops.json', import.meta.url), 'utf8'),
    ) as Record<string, { alt: string }>;
    expect(Object.keys(MEMORY_LANGUAGE_CIPHER_ART).sort()).toEqual(Object.keys(crops).sort());
    for (const [key, crop] of Object.entries(crops)) {
      expect(MEMORY_LANGUAGE_CIPHER_ART[key]?.alt, key).toBe(crop.alt);
    }
  });

  it('has no art for keys the showcase does not have', () => {
    const keys = new Set(entries.map((e) => e.key));
    expect(Object.keys(MEMORY_LANGUAGE_CIPHER_ART).filter((k) => !keys.has(k))).toEqual([]);
  });

  it('uses only the public showcase facts for signs and props', () => {
    const bigHead = entries.find((e) => e.key === 'beacon/big-head')!;
    expect(bigHead.facts.map((f) => f.label)).toEqual(['Always means', 'Id']);
    const dummy = entries.find((e) => e.key === 'prop/dummy-ring')!;
    expect(dummy.title).toBe('Dummy ring');
    expect(dummy.facts.find((f) => f.label === 'Code idea')?.value).toContain('dummy head node');
    expect(dummy.kindLabel).toBe('Code prop');
  });

  it('shows the whole state recipe and every carrier, and gives modifiers their code', () => {
    const invalid = entries.find((e) => e.key === 'state/invalidity')!;
    expect(invalid.facts.find((f) => f.label === 'Face & body')?.value.startsWith('Mr. Null')).toBe(
      true,
    );
    const success = entries.find((e) => e.key === 'state/success-value-returned')!;
    expect(success.facts.find((f) => f.label === 'Carried by')?.value).toContain('the finder');
    const sorting = entries.find((e) => e.key === 'modifier/sorting')!;
    expect(sorting.facts.map((f) => f.label)).toEqual([
      'Natural cue',
      'You infer',
      'Confusable with → the guard',
    ]);
    const pantry = entries.find((e) => e.key === 'setting/pantry-run')!;
    expect(pantry.meaning).toBe('One long run of identical bins.');
  });

  it('counts the categories the filter bar shows', () => {
    const counts = cipherCategoryCounts(entries);
    expect(CIPHER_CATEGORIES.map((c) => counts[c])).toEqual([
      31,
      MEMORY_LANGUAGE_SHOWCASE.states.length,
      7,
      18,
      43,
      15,
      MEMORY_LANGUAGE_SHOWCASE.inferences.length,
    ]);
  });

  it('keeps difficulty stripes separate from environmental runtime danger', () => {
    const rugs = entries.filter((entry) => entry.kind === 'difficulty');
    expect(rugs).toHaveLength(3);
    expect(rugs.map((entry) => entry.meaning)).toEqual([
      'Neutral rug, 1 border stripe.',
      'Neutral rug, 2 border stripes.',
      'Neutral rug, 3 border stripes.',
    ]);
    for (const rug of rugs) {
      expect(rug.kindLabel).toBe('Room code · Difficulty');
      expect(rug.facts.some((fact) => fact.label === 'About this illustration')).toBe(false);
      expect(rug.facts.find((fact) => fact.label === 'Read the stripes')?.value).toContain(
        'Only the countable border stripes encode difficulty',
      );
    }
    const dangers = entries.filter((entry) => entry.kind === 'climb');
    expect(dangers).toHaveLength(7);
    for (const danger of dangers) {
      expect(danger.kindLabel).toBe('Room code · Runtime danger');
      expect(danger.facts.some((fact) => fact.label === 'About this illustration')).toBe(false);
      expect(danger.facts.find((fact) => fact.label === 'Environmental signature')?.value).toBe(
        danger.meaning,
      );
    }
    expect(CIPHER_CATEGORY_RULES['Room codes'].rule).toContain('independently of difficulty');
    expect(CIPHER_CATEGORY_RULES['Inference cues'].rule).toContain('runtime danger');
  });

  it('exposes complete inference chains and guards as searchable public facts', () => {
    for (const rule of MEMORY_LANGUAGE_SHOWCASE.inferences) {
      const entry = entries.find((item) => item.key === `inference/${rule.id}`)!;
      expect(entry.category).toBe('Inference cues');
      expect(entry.meaning).toBe(rule.meaning);
      for (const value of [
        rule.observation,
        rule.inference,
        rule.code,
        rule.when,
        rule.guard,
        rule.budget,
        rule.prompt,
        rule.question,
        rule.hint,
        rule.nearMiss,
        rule.nearMissRequires,
      ]) {
        expect(
          entry.facts.some((fact) => fact.value === value),
          rule.id,
        ).toBe(true);
        expect(entry.searchText, rule.id).toContain(value.toLowerCase());
      }
    }
  });

  it('searches on title, meaning, facts and id', () => {
    // The id also appears in the public state that carries it.
    const byId = entries.filter((e) => e.searchText.includes('too-hot-too-cold'));
    expect(byId.map((e) => e.key)).toContain('beacon/too-hot-too-cold');
    expect(byId.map((e) => e.key)).toContain('state/comparison-midpoint');
    const byMeaning = entries.filter((e) => e.searchText.includes('top-down memo lookup'));
    expect(byMeaning.map((e) => e.key)).toContain('beacon/big-head');
  });
});

describe('withoutSectionRefs', () => {
  it('drops section references but keeps the sentence', async () => {
    const { withoutSectionRefs } = await import('./cipherEntries');
    expect(
      withoutSectionRefs(
        'order by the key (size, position, a sorted collection from §3.3), take the best',
      ),
    ).toBe('order by the key (size, position, a sorted collection), take the best');
    expect(
      withoutSectionRefs('The data structure itself is the idea (structure-star rooms, §4.3)'),
    ).toBe('The data structure itself is the idea (structure-star rooms)');
    expect(withoutSectionRefs('binding in frame (§13 Beacon law). Next')).toBe(
      'binding in frame. Next',
    );
    expect(withoutSectionRefs('`memo[state]` before recursing')).toBe(
      '`memo[state]` before recursing',
    );
    // Code calls keep their parentheses.
    expect(withoutSectionRefs('`peek()` vs `next()` / `hasNext()` (§5)')).toBe(
      '`peek()` vs `next()` / `hasNext()`',
    );
  });
});
