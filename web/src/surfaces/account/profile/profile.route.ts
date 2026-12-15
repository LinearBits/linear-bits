import { defineRoute } from '@linearbits/sdk';

export default defineRoute({
  id: 'profile',
  path: '/profile',
  label: 'Profile',
  title: 'Your profile',
  load: () => import('./ProfilePage').then((m) => ({ default: m.ProfilePage })),
  sync: true,
  analytics: 'profile',
  nav: { navigators: { enterProfile: '', enterJobsPreferences: '#jobs' } },
  seo: {
    disallow: 'account settings',
  },
});
