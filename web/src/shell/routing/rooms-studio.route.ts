import { defineRoute } from '@linearbits/sdk';

export default defineRoute({
  id: 'rooms-studio',
  path: '/learn/rooms-studio',
  label: '3D Rooms Studio',
  load: () => import('./RoomsStudioRoute').then((m) => ({ default: m.RoomsStudioRoute })),
  flags: { keys: ['learn', 'rooms_studio'], feature: '3D Rooms Studio' },
  sync: true,
  core: 'learn',
  analytics: 'rooms_studio',
  chrome: { sidebar: 'rail', sidebarHidden: true },
  nav: { items: ['rooms-studio'], navigators: { enterRoomsStudio: '' } },
});
