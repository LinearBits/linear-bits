import { defineRoute } from '@linearbits/sdk';

export default defineRoute({
  id: 'embed-room',
  path: '/embed/room',
  label: 'Embed Room',
  title: 'Embed Memory Room',
  load: () => import('./EmbedRoomPage').then((m) => ({ default: m.EmbedRoomPage })),
  analytics: 'landing',
  chrome: { header: false },
  nav: { navigators: { enterEmbedRoom: '' } },
  seo: {
    disallow: [{ path: '/embed', reason: 'iframe embed surface — rendered inside external sites' }],
  },
});
