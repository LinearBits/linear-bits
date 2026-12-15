import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'code-to-pattern',
  path: '/code-to-pattern',
  label: 'Code to Pattern',
  title: 'Code-to-Pattern Reverse Anchor Finder',
  load: () => import('./CodeToPatternTool').then((m) => ({ default: m.CodeToPatternTool })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterCodeToPattern: '' } },
  seo: {
    index: {
      key: 'code-to-pattern',
      title: pageTitle('Code-to-pattern memory anchor'),
      description:
        'Paste a brute-force coding attempt. A pattern matcher spots common computational patterns and maps them to a BigO City memory room.',
      summary:
        'Text pattern matcher mapping common computational bottlenecks to memory palace rooms.',
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:code-to-pattern',
      title: 'Code to Pattern Finder',
      hint: 'action',
      keywords: [
        'code to pattern',
        'pattern matcher',
        'reverse lookup',
        'snippet',
        'detect pattern',
      ],
    },
  ],
});
