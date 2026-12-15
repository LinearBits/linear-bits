import { statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MEMORY_LANGUAGE_TECHNICAL_CAST } from './memoryLanguageTechnicalCast';

const here = dirname(fileURLToPath(import.meta.url));

describe('Memory Language technical cast', () => {
  it('keeps the eleven sheets content/memory-language/TECHNICAL_CAST.md describes', () => {
    const technical = MEMORY_LANGUAGE_TECHNICAL_CAST.filter((entry) => entry.kind === 'technical');
    const outcomes = MEMORY_LANGUAGE_TECHNICAL_CAST.filter((entry) => entry.kind === 'outcome');
    expect(MEMORY_LANGUAGE_TECHNICAL_CAST).toHaveLength(11);
    expect(technical).toHaveLength(9);
    expect(outcomes.map((entry) => entry.characterId)).toEqual(['prof-quest', 'prof-quest']);
    const ids = MEMORY_LANGUAGE_TECHNICAL_CAST.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('ships the sheet each entry points at', () => {
    for (const entry of MEMORY_LANGUAGE_TECHNICAL_CAST) {
      expect(entry.sheet.endsWith(`assets/memory-language/technical-cast/${entry.id}.webp`)).toBe(
        true,
      );
      const path = join(
        here,
        '../../../public/assets/memory-language/technical-cast',
        `${entry.id}.webp`,
      );
      expect(statSync(path).size, entry.id).toBeGreaterThan(0);
    }
  });
});
