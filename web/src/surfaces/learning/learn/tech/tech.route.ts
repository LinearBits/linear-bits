import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'tech',
  path: '/learn/tech',
  label: 'Tech Encyclopedia',
  title: 'Tech Encyclopedia — skills & tools knowledge base',
  load: () => import('./TechEncyclopediaPage').then((m) => ({ default: m.TechEncyclopediaPage })),
  nested: true,
  flags: { keys: ['tech'], feature: 'Tech Encyclopedia' },
  disabledRedirect: 'library',
  core: 'tech',
  analytics: 'tech',
  chrome: { sidebar: 'rail', sidebarHidden: true },
  nav: { items: ['tech'] },
  seo: {
    index: {
      key: 'learn-tech',
      title: pageTitle('Tech encyclopedia'),
      description:
        'Interview-relevant tools, languages and systems — searchable reference, not another problem list.',
      summary:
        'Reference entries for languages, tools, and systems concepts that come up in technical interviews.',
      changefreq: 'weekly',
      priority: 0.6,
      section: 'learn',
    },
  },
});
