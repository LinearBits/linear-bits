import { describe, expect, it } from 'vitest';
import { MEMORY_LANGUAGE_SHOWCASE } from '@/content/_generated/memoryLanguageShowcase';
import { MEMORY_ROOM_LEXICON } from '@/content/_generated/memoryRoomLexicon';
import { SETTING_ART_IDS, cipherArtKey, cipherArtKeysFor, climbArtId } from './cipherArtKeys';

describe('cipherArtKeys', () => {
  it('gives every showcase entry a unique key', () => {
    const keys = cipherArtKeysFor(MEMORY_LANGUAGE_SHOWCASE).map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(
      MEMORY_LANGUAGE_SHOWCASE.beacons.length +
        MEMORY_LANGUAGE_SHOWCASE.states.length +
        MEMORY_LANGUAGE_SHOWCASE.modifiers.length +
        MEMORY_LANGUAGE_SHOWCASE.settings.length +
        MEMORY_LANGUAGE_SHOWCASE.props.length +
        MEMORY_LANGUAGE_SHOWCASE.tones.length +
        MEMORY_LANGUAGE_SHOWCASE.difficulties.length +
        MEMORY_LANGUAGE_SHOWCASE.climbs.length +
        MEMORY_LANGUAGE_SHOWCASE.inferences.length,
    );
  });

  it('keeps O(n) and O(n²) apart, which a plain slug would not', () => {
    expect(climbArtId('O(n)')).not.toBe(climbArtId('O(n²)'));
    expect(climbArtId('O(n log n)')).toBe('run-with-switchback-landings');
    expect(cipherArtKey.climb('`O(2ⁿ)`')).toBe('climb/stairs-splitting-at-every-landing');
  });

  it('maps every showcase structure to a workstation setting id the lexicon knows', () => {
    const lexiconIds = new Set(MEMORY_ROOM_LEXICON.settings.map((s) => s.id));
    for (const setting of MEMORY_LANGUAGE_SHOWCASE.settings) {
      const id = SETTING_ART_IDS[setting.structure];
      expect(id, setting.structure).toBeDefined();
      expect(lexiconIds.has(id!), `${setting.structure} → ${id}`).toBe(true);
    }
  });

  it('keys states, modifiers and tones by a slug of their name', () => {
    expect(cipherArtKey.state('Comparison — midpoint')).toBe('state/comparison-midpoint');
    expect(cipherArtKey.modifier('Running total or prefix accumulation')).toBe(
      'modifier/running-total-or-prefix-accumulation',
    );
    expect(cipherArtKey.tone('Hushed wonder')).toBe('tone/hushed-wonder');
    expect(cipherArtKey.difficulty('Hard')).toBe('difficulty/hard');
  });
});
