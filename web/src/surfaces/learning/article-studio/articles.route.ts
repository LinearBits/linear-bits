import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'articles',
  path: '/learn/articles',
  label: 'Articles',
  load: () => import('./ArticleStudio').then((m) => ({ default: m.ArticleStudio })),
  nested: true,
  flags: { keys: ['learn', 'articles'], feature: 'Articles Studio' },
  access: 'adminTier',
  core: 'learn',
  analytics: 'articles',
  chrome: { sidebar: 'immersive' },
  nav: { items: ['articles'], navigators: { enterArticles: '' } },
  seo: {
    index: {
      key: 'learn-articles',
      audience: 'admin',
      title: pageTitle('Articles'),
      description:
        'Research-backed articles on memory, spatial learning, study methods, and the history of machine learning.',
      summary:
        'The articles front page: a featured story, every series, topics and the newest articles, each built as a walk through illustrated memory rooms.',
      changefreq: 'weekly',
      priority: 0.7,
      section: 'learn',
    },
    disallow: [
      { path: '/articles', reason: 'Articles — admin preview assets and feed' },
      { reason: 'Articles — admin preview' },
    ],
  },
});
