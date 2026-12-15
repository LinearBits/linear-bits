import { defineRoute } from '@linearbits/sdk';
import { prefetchPublicBookingPage } from '@/shell/prefetchRouteChunks';

/**
 * A public invitee half of the interview product: it must close with it, or a disabled product
 * keeps taking bookings through shared links.
 */
export default defineRoute({
  id: 'book',
  path: '/book',
  label: 'Booking',
  title: 'Book a meeting',
  load: () => prefetchPublicBookingPage().then((m) => ({ default: m.PublicBookingPage })),
  nested: true,
  flags: { keys: ['interview'], feature: 'Booking' },
  core: 'interview',
  analytics: 'booking',
  chrome: { header: false, sidebar: false, tabs: false },
  seo: {
    disallow: 'booking flow — per-invitee links',
  },
  prefetch: { boot: 'booking' },
});
