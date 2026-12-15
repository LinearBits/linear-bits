/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { seoRoute } from '@/lib/seo';
import { PATTERN_VERSE_CHARACTERS } from './patternVerseCharacters';
import { PatternVersePage } from './PatternVersePage';

vi.mock('@/shell/AppHeaderContext', () => ({ useAppHeader: vi.fn() }));

const appHeader = vi.mocked(useAppHeader);

beforeEach(() => {
  appHeader.mockClear();
  document.title = 'Before pattern verse';
});

describe('PatternVersePage', () => {
  it('introduces BigO City, the cast, and the memory districts', () => {
    render(<PatternVersePage />);

    // One name for the city. This page called it "Algorithm City" while every
    // other surface — the landing cast, the nav pill, the memory-language page
    // — called it BigO City.
    expect(screen.getByText('City cast', { exact: true })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Enter BigO City.' })).toBeTruthy();
    expect(document.querySelector('.pattern-verse-hero [data-content-mark]')).toBeTruthy();
    expect(screen.getByText(/Free to explore without an account/)).toBeTruthy();
    expect(appHeader).toHaveBeenCalledWith({ title: 'City cast' });
    // The head comes from the row sitemap.xml and llms.txt are generated from,
    // so the crawler cannot be promised one title and served another.
    expect(document.title).toBe(seoRoute('learn-pattern-verse').title);

    expect(screen.getByRole('link', { name: /Explore the cast/ }).getAttribute('href')).toBe(
      '#city-cast',
    );
    expect(screen.getByRole('heading', { name: 'Choose your guide.' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'See where every pattern lives.' })).toBeTruthy();
    expect(screen.getByText(String(PATTERN_VERSE_CHARACTERS.length))).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'String Lightworks', level: 3 })).toBeTruthy();
    expect(
      document.querySelectorAll('.pattern-verse-feature-room [data-content-mark]'),
    ).toHaveLength(1);
    expect(document.querySelectorAll('.pattern-verse-room [data-content-mark]')).toHaveLength(
      PATTERN_VERSE_CHARACTERS.length,
    );
    expect(screen.getByRole('button', { name: 'View Buffer one by one' })).toBeTruthy();
  });

  it('describes every guide with their own district, and names only real cast members', () => {
    const names = new Set(PATTERN_VERSE_CHARACTERS.map((character) => character.name));
    for (const character of PATTERN_VERSE_CHARACTERS) {
      // Buffer's bio named "Dash", who is in no cast list in the repo.
      for (const word of character.description.match(/\b[A-Z][a-zA-Z]+\b/g) ?? []) {
        if (names.has(word)) continue;
        expect(
          word,
          `${character.name}'s bio names "${word}", which is not a cast member`,
        ).not.toMatch(/^(Dash|Lumen|Cogs)$/);
      }
    }
    // LINK's bio described linked lists while his district and pattern are Arrays.
    const link = PATTERN_VERSE_CHARACTERS.find((character) => character.id === 'link');
    expect(link?.room.pattern).toBe('Arrays');
    expect(link?.description).not.toMatch(/chain|linked/i);
  });
});
