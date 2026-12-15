import { defineRoute } from '@linearbits/sdk';

/**
 * `sync` is read for the current route only, so it costs nothing until someone is in the lab,
 * and stays right when an operator turns the flag on mid-session.
 */
export default defineRoute({
  id: 'experiments',
  path: '/experiments',
  label: 'Experiments',
  title: 'Experiment Project — living systems lab',
  load: () => import('./ExperimentsRoute').then((m) => ({ default: m.ExperimentsRoute })),
  eager: true,
  nested: true,
  flags: { keys: ['experiments'], feature: 'Experiments Lab' },
  sync: true,
  core: 'experiments',
  analytics: 'experiments',
  chrome: { sidebar: 'rail', sidebarHidden: true },
  nav: { items: ['experiments'] },
  seo: {
    disallow: 'local-dev sandbox; 404s in production',
  },
});
