import { describe, expect, it } from 'vitest';
import { MEMORY_LANGUAGE_CIPHER_ART } from '@/content/_generated/memoryLanguageCipherArt';
import { MODIFIER_ART_SLUGS, modifierArtSlug, quizQuestionIdFor } from './memoryLanguageSigns';

describe('memoryLanguageSigns', () => {
  it('points every modifier at cipher art the manifest actually has', () => {
    for (const [name, slug] of Object.entries(MODIFIER_ART_SLUGS)) {
      expect(MEMORY_LANGUAGE_CIPHER_ART[`modifier/${slug}`], `${name} → ${slug}`).toBeDefined();
    }
    const modifierKeys = Object.keys(MEMORY_LANGUAGE_CIPHER_ART).filter((key) =>
      key.startsWith('modifier/'),
    );
    expect(new Set(Object.values(MODIFIER_ART_SLUGS).map((slug) => `modifier/${slug}`))).toEqual(
      new Set(modifierKeys),
    );
  });

  it('folds authored spellings onto one sign before looking it up', () => {
    expect(modifierArtSlug('counting')).toBe('frequency-counting');
    expect(modifierArtSlug('Frequency counting')).toBe('frequency-counting');
    expect(modifierArtSlug('visited')).toBe('visited-or-seen');
    expect(modifierArtSlug('Visited or seen')).toBe('visited-or-seen');
    expect(modifierArtSlug('Prefix accumulation')).toBe('running-total-or-prefix-accumulation');
    expect(modifierArtSlug('running_total')).toBe('running-total-or-prefix-accumulation');
    expect(modifierArtSlug('Duplicate detection')).toBe('duplicate-detection');
    expect(modifierArtSlug(' Sorting ')).toBe('sorting');
    expect(modifierArtSlug('partitioning')).toBe('partitioning');
    expect(modifierArtSlug('Reversal')).toBe('reversal');
    expect(modifierArtSlug('a freeform staging phrase')).toBeNull();
    expect(modifierArtSlug('constructor')).toBeNull();
  });

  it('finds the City Decoder question for a sign under either naming', () => {
    expect(quizQuestionIdFor('beacon/long-arms')).toBe('beacon-long-arms');
    expect(quizQuestionIdFor('beacon/two-windows')).toBe('two-windows');
    expect(quizQuestionIdFor('setting/key-cabinet')).toBe('setting-key-cabinet');
    expect(quizQuestionIdFor('tone/steady-craft')).toBeNull();
    expect(quizQuestionIdFor('')).toBeNull();
  });
});
