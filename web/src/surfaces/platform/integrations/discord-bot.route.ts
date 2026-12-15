import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'discord-bot',
  path: '/integrations/discord',
  label: 'Discord coding riddles',
  title: 'Discord coding riddles',
  load: () =>
    import('./DiscordIntegrationPage').then((m) => ({ default: m.DiscordIntegrationPage })),
  analytics: 'landing',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterDiscordBot: '' } },
  seo: {
    index: {
      key: 'discord-bot',
      title: pageTitle('Discord coding riddles'),
      description:
        'Choose a coding riddle for your Discord study group. Copy the JSON and use your own scheduler to post it through a Discord webhook.',
      summary: 'A Discord webhook template for sharing coding riddles with a study group.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
});
