import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

/**
 * Member help: the CMS `help` page; `/help/refund` opens the refund form.
 */
export default defineRoute({
  id: 'help',
  path: '/help',
  label: 'Help',
  load: () => import('./HelpPageRoute').then((m) => ({ default: m.HelpPage })),
  nested: true,
  analytics: 'published_page',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: {
      key: 'help',
      title: pageTitle('Help'),
      description:
        'What is free, what Pro adds, how to cancel, how to ask for a refund, and what to do if the app is down.',
      summary:
        'Member help: free vs Pro, cancelling, refunds, account deletion and export, status.',
      changefreq: 'monthly',
      priority: 0.4,
      section: 'optional',
    },
  },
});
