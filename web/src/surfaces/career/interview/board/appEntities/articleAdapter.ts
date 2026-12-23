/**
 * Articles: the memory-article shelf. Only admins can read its card preview.
 * The shelf index loads on first use; article bodies never do.
 */
import { NewspaperIcon } from 'lucide-react';
import { pagePath } from '@/lib/navigation/appRoute';
import { countLabel } from '@/lib/utils/plural';
import type { AppEntityAdapter } from './appEntityTypes';
import { pageTail, rankByText } from './appEntityText';

const loadShelf = () => import('@/surfaces/learning/article-studio/catalog');

function articlePath(slug: string): string {
  return `${pagePath('articles')}/${encodeURIComponent(slug)}`;
}

export const articleAdapter: AppEntityAdapter = {
  type: 'article',
  label: 'Article',
  icon: NewspaperIcon,
  color: 'rose',
  load: async (slug) => {
    const { articleFor, seriesFor } = await loadShelf();
    const article = articleFor(slug);
    if (!article) return null;
    const series = seriesFor(article.seriesId);
    return {
      view: {
        title: article.title,
        subtitle: series ? `${series.title} · Part ${article.part}` : 'Article',
        blurb: article.dek || article.bigIdea,
        facts: [
          `${article.readingMinutes} min read`,
          article.sceneCount ? countLabel(article.sceneCount, 'scene') : '',
          article.video ? 'Video' : '',
          article.category,
        ].filter(Boolean),
        thumb: article.cover.src || article.highlight.src || undefined,
      },
      gate: { type: 'admin' },
    };
  },
  href: articlePath,
  search: async (query, limit) => {
    const { ALL_ARTICLES } = await loadShelf();
    return rankByText(
      ALL_ARTICLES,
      query,
      (article) => [article.title, article.dek, article.tags.join(' '), article.category],
      limit,
    ).map((article) => ({
      type: 'article' as const,
      id: article.slug,
      title: article.title,
      detail: `${article.readingMinutes} min read`,
    }));
  },
  // `/learn/articles/{slug}`; the shelf itself (no slug) is not an article.
  parseUrl: (url) => pageTail(url, pagePath('articles')),
};
