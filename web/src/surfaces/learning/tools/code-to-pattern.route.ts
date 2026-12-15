import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'code-to-pattern',
  path: '/code-to-pattern',
  label: 'Code to Pattern',
  title: 'Code to Pattern',
  load: () => import('./CodeToPatternTool').then((m) => ({ default: m.CodeToPatternTool })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterCodeToPattern: '' } },
  seo: {
    index: {
      key: 'code-to-pattern',
      title: pageTitle('Find a pattern in your code'),
      description:
        'Paste a code snippet to get a suggested algorithm pattern and a related practice example. The tool matches text and can miss patterns.',
      summary: 'Text-based suggestions for coding patterns and lessons to practice.',
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:code-to-pattern',
      title: 'Code to Pattern',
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
