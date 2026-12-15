import { defineRoute } from '@linearbits/sdk';

export default defineRoute({
  id: 'reset-password',
  path: '/reset-password',
  label: 'Reset password',
  title: 'Reset your password',
  load: () => import('./ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
  analytics: 'reset_password',
  chrome: { header: false, sidebar: false, tabs: false },
  seo: {
    disallow: 'tokenized auth flow',
  },
});
