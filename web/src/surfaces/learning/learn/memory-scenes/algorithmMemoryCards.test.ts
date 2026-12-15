import { describe, expect, it } from 'vitest';
import { getItemsForCategory } from '@/content/browse';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { ALGORITHM_MEMORY_FAMILIES, algorithmMemoryDistrictFor } from './memoryHubRegistry';
import { algorithmMemoryCardContent } from './algorithmMemoryCards';
import { problemMemoryCardFor } from '@/content/problemMemoryCards';

describe('algorithmMemoryCardContent', () => {
  it('builds a complete recall card for every remaining algorithm item', () => {
    let covered = 0;

    for (const family of ALGORITHM_MEMORY_FAMILIES) {
      const items = getItemsForCategory(family.id, authoringCatalog);
      expect(items.length).toBeGreaterThan(0);

      for (const item of items) {
        const district = algorithmMemoryDistrictFor(item, family);
        const card = algorithmMemoryCardContent(
          item,
          family,
          district,
          problemMemoryCardFor(item.id, item.pluginId),
        );

        expect(card.cue.length).toBeGreaterThan(0);
        expect(card.invariant.length).toBeGreaterThan(0);
        expect(card.recipe).toHaveLength(4);
        expect(card.recipe.every((step) => step.body.length > 0)).toBe(true);
        expect(
          card.recipe.some((step) =>
            family.ritual.steps.some((ritualStep) => ritualStep === step.body),
          ),
        ).toBe(false);
        expect(card.recipe.map((step) => step.body).join(' ')).not.toMatch(
          /animation|watch how state evolves|step by step/i,
        );
        expect(card.checks.length).toBeGreaterThan(0);
        const reviewed = problemMemoryCardFor(item.id, item.pluginId);
        if (reviewed) {
          // A reviewed card is used verbatim; it never falls back to family copy.
          expect(card.reviewed).toBe(true);
          expect(card.cue).toBe(reviewed.recognitionCue);
          expect(card.pitfall).toBe(reviewed.pitfall);
          expect(card.applications).toBe(reviewed.applications);
          expect(card.memoryHook).toBe(reviewed.anchor);
          expect(card.checks).toEqual(reviewed.edgeChecks);
        } else {
          expect(card.pitfall.toLowerCase()).toContain(item.title.toLowerCase());
          expect(card.memoryHook.toLowerCase()).toContain(item.title.toLowerCase());
        }
        expect(card.invariant).not.toMatch(/animation|watch how state evolves|step by step/i);
        covered += 1;
      }
    }

    // Three retired twins fold into their primaries' listings (migration 375);
    // Find Repeated Substrings of Size K joins Sliding Window (migration 374).
    expect(covered).toBe(154);
  });

  it('uses the sorting invariant rather than Bubble Sort animation copy', () => {
    const family = ALGORITHM_MEMORY_FAMILIES.find(({ id }) => id === 'sorting');
    const item = getItemsForCategory('sorting', authoringCatalog).find(
      ({ title }) => title.toLowerCase() === 'bubble sort',
    );
    if (!family || !item) throw new Error('Missing Bubble Sort catalog fixture');

    const district = algorithmMemoryDistrictFor(item, family);
    expect(
      algorithmMemoryCardContent(
        item,
        family,
        district,
        problemMemoryCardFor(item.id, item.pluginId),
      ).invariant,
    ).toBe('After each pass, the largest unsorted value is fixed at the right edge.');
  });
});
