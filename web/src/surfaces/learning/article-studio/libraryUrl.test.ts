import { describe, expect, it } from 'vitest';
import { ARTICLE_SERIES, ARTICLE_CATEGORIES, filterArticles } from './catalog';
import { libraryViewFromSearch, writeLibraryView } from './libraryUrl';

describe('library view in the URL', () => {
  const topic = ARTICLE_CATEGORIES[0]!.id;
  const series = ARTICLE_SERIES[0]!.id;

  it('reads the filters, and the topic under its pre-`topic` name', () => {
    expect(
      libraryViewFromSearch(
        `?topic=${encodeURIComponent(topic)}&series=${series}&q=%20memory%20&sort=newest`,
      ),
    ).toEqual({ category: topic, seriesId: series, query: 'memory', sort: 'newest' });
    expect(libraryViewFromSearch(`?category=${encodeURIComponent(topic)}`)).toEqual({
      category: topic,
    });
    expect(libraryViewFromSearch('?series=not-a-series&sort=oldest')).toEqual({});
  });

  it.each(['shortest', 'longest', 'title'] as const)(
    'restores %s order after narrowing to a series',
    (sort) => {
      const view = libraryViewFromSearch(`?series=${series}&sort=${sort}`);
      expect(view.sort).toBe(sort);
      const results = filterArticles(view);
      expect(results.length).toBeGreaterThan(0);
      for (const [index, item] of results.entries()) {
        const previous = results[index - 1];
        if (!previous) continue;
        if (sort === 'title')
          expect(previous.title.localeCompare(item.title)).toBeLessThanOrEqual(0);
        if (sort === 'shortest')
          expect(previous.readingMinutes).toBeLessThanOrEqual(item.readingMinutes);
        if (sort === 'longest')
          expect(previous.readingMinutes).toBeGreaterThanOrEqual(item.readingMinutes);
      }
    },
  );

  it('writes the view and leaves every other parameter alone', () => {
    const url = new URL('https://example.test/learn/articles/library?track=a&q=old&tag=x#top');
    writeLibraryView(url, { seriesId: series, sort: 'newest' });
    expect(url.searchParams.get('track')).toBe('a');
    expect(url.searchParams.get('series')).toBe(series);
    expect(url.searchParams.get('sort')).toBe('newest');
    expect(url.searchParams.has('q')).toBe(false);
    expect(url.searchParams.has('tag')).toBe(false);
    expect(url.hash).toBe('#top');
  });
});
