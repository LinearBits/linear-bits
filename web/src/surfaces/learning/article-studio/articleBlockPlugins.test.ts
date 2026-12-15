import { describe, expect, it } from 'vitest';
import { blockRegistry } from '@linearbits/block-editor/blockRegistry';
import { getFilteredMenuItems, getMenuCategories } from '@linearbits/block-editor/slashMenuItems';
import { ARTICLE_EDITOR_SCOPE, registerArticleBlocks } from './articleBlockPlugins';

describe('article blocks in the block editor', () => {
  it('offers rooms, house callouts and sources only in article editors', () => {
    registerArticleBlocks();
    expect(getMenuCategories().some((category) => category.label === 'Article')).toBe(false);
    expect(getFilteredMenuItems('room').some((item) => item.type === 'article-scene')).toBe(false);

    const article = getMenuCategories(ARTICLE_EDITOR_SCOPE);
    expect(article[0]?.label).toBe('Article');
    expect(article[0]?.items.map((item) => item.type)).toEqual([
      'article-scene',
      'article-callout',
      'article-sources',
    ]);
    // The rest of the editor's blocks are still there for an article.
    expect(article.some((category) => category.label === 'Basic')).toBe(true);
    expect(getFilteredMenuItems('memory', ARTICLE_EDITOR_SCOPE).map((item) => item.type)).toContain(
      'article-scene',
    );
  });

  it('gives a duplicated memory room no stop number of its own, so it takes the next one', () => {
    registerArticleBlocks();
    const scene = blockRegistry.get('article-scene');
    expect(
      scene?.duplicateProps?.({
        room: 'Hall',
        stop: 3,
        locus: 'stop-03',
        anchorId: 'x',
        cast: 'tya',
      }),
    ).toEqual({ room: 'Hall', cast: 'tya' });
  });
});
