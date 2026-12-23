import { CloudIcon } from 'lucide-react';
import { defineProFeature } from '../types';

export const accountSync = defineProFeature({
  id: 'account-sync',
  group: 'progress',
  icon: CloudIcon,
  title: 'Account sync',
  tagline: 'Your learning saves to your account and is there on every device.',
  entitlement: { kind: 'flag', key: 'personalization' },
  free: 'Progress, notes, drafts, plans and review history save in this browser. A free account keeps your bookmarks and tags.',
  pro: 'All of it saves to your account and syncs every device, or stays on one device if you prefer.',
  details: [
    {
      title: 'Everything you make',
      body: 'Progress, notes, code drafts, plans, review history and preferences.',
    },
    {
      title: 'Bring your browser with you',
      body: 'What you did in this browser before you upgraded moves into your account.',
    },
    {
      title: 'Your choice of where',
      body: 'Switch back to this device only at any time from your profile.',
    },
  ],
  steps: [
    'Sign in on each device you study on.',
    'Keep learning. Saving happens as you go.',
    'Open Saved learning in your profile to check or change where it is saved.',
  ],
  open: { page: 'profile', to: '#data', label: 'Open Saved learning' },
});
