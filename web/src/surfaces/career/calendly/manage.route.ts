import { defineRoute } from '@linearbits/sdk';
import { prefetchPublicBookingPage } from '@/shell/prefetchRouteChunks';

/**
 * A public invitee half of the interview product: it must close with it, or a disabled product
 * keeps taking bookings through shared links.
 */
export default defineRoute({
  id: 'manage',
  path: '/manage',
  label: 'Booking',
  title: 'Manage your booking',
  load: () => prefetchPublicBookingPage().then((m) => ({ default: m.PublicBookingPage })),
  nested: true,
  flags: { keys: ['interview'], feature: 'Booking' },
  core: 'interview',
  // The public booking-management page, not a billing surface — reporting it as
  // one put invitee traffic in the revenue funnel.
  analytics: 'booking',
  chrome: { header: false, sidebar: false, tabs: false },
  seo: {
    disallow: 'booking management — per-invitee links',
  },
  prefetch: { boot: 'booking' },
});
