import { defineRoute } from '@linearbits/sdk';

export default defineRoute({
  id: 'connect',
  path: '/connect',
  label: 'Connect assistant',
  title: 'Connect an AI assistant · LinearBits',
  load: () => import('./ConnectAppPage').then((m) => ({ default: m.ConnectAppPage })),
  sync: true,
  analytics: 'profile',
  seo: {
    disallow: 'OAuth consent screen',
  },
});
