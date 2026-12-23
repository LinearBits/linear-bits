import { lazy } from 'react';
import { GiftIcon } from 'lucide-react';

const CompsWorkbench = lazy(() =>
  import('@admin/modules/comps/CompsWorkbench').then((m) => ({ default: m.CompsWorkbench })),
);

export const compsModule = {
  id: 'comps' as const,
  title: 'Free Access',
  eyebrow: 'Gifted subscriptions',
  description: 'Give someone Pro on the house for a week, two weeks, a month, or a year.',
  capabilities: ['Gift by email', 'Invitation links', 'Revoke access'],
  group: 'Customers' as const,
  // Nominal only — every route is owner-gated server-side, and `ownerOnly` is
  // what hides the card. Gifting a paid plan is not something a `billing`
  // grant should carry.
  resource: 'billing' as const,
  ownerOnly: true,
  icon: GiftIcon,
  path: 'comps',
  component: CompsWorkbench,
  accent: '#34d399',
};
