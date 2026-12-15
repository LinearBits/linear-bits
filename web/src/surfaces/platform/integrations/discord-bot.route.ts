import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'discord-bot',
  path: '/integrations/discord',
  label: 'Discord daily post',
  title: 'Daily BigO Paradox post',
  load: () =>
    import('./DiscordIntegrationPage').then((m) => ({ default: m.DiscordIntegrationPage })),
  analytics: 'landing',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterDiscordBot: '' } },
  seo: {
    index: {
      key: 'discord-bot',
      title: pageTitle('Daily BigO paradox post'),
      description:
        'A daily algorithm riddle as a Discord or Slack webhook payload for study groups and CS clubs. Paste it into a webhook you schedule; LinearBits does not send it.',
      summary: 'Daily algorithm riddle webhook template for Discord and Slack study communities.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
});
