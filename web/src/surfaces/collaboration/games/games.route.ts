import { defineRoute } from '@linearbits/sdk';

/**
 * The arcade: party games, board classics, and the shared timer in live rooms.
 * `/games/{tools,timer,room/<code>,play/<id>}` are its own screens.
 */
export default defineRoute({
  id: 'games',
  path: '/games',
  label: 'Games',
  title: 'Games arcade',
  load: () => import('./GamesApp').then((m) => ({ default: m.GamesApp })),
  router: true,
  nested: true,
  redirects: [{ from: '/erp/games', subtree: true }],
  flags: { keys: ['games'], feature: 'Games' },
  core: 'games',
  // The multiplayer arcade sits with the dojo's practice games.
  analytics: 'dojo',
  chrome: { sidebar: 'rail', sidebarHidden: true },
  seo: {
    disallow: 'live multiplayer rooms — per-session state',
  },
});
