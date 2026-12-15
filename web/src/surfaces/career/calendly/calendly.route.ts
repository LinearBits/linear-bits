import { defineRoute } from '@linearbits/sdk';

/**
 * Also open while the Free plan grants booking links.
 */
export default defineRoute({
  id: 'calendly',
  path: '/calendly',
  label: 'Scheduling',
  title: 'Scheduling — availability & bookings',
  load: () => import('./CalendlyRoute').then((m) => ({ default: m.CalendlyRoute })),
  flags: { keys: ['interview'], feature: 'Interviews' },
  plan: 'scheduling',
  sync: true,
  core: 'interview',
  analytics: 'booking',
  nav: { items: ['calendly'] },
  seo: {
    disallow: 'authenticated scheduling',
  },
});
