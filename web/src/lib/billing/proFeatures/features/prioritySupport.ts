import { LifeBuoy } from 'lucide-react';
import { defineProFeature } from '../types';

export const prioritySupport = defineProFeature({
  id: 'priority-support',
  group: 'career',
  icon: LifeBuoy,
  title: 'Priority support',
  tagline: 'Your messages to the team are marked priority.',
  entitlement: { kind: 'flag', key: 'priority_support' },
  free: 'Support by message, with replies in your profile and by email.',
  pro: 'The same support, with your threads marked priority.',
  details: [
    {
      title: 'Ahead in the queue',
      body: 'A message you send on Pro sorts above normal ones in the team’s inbox. It is not a promised reply time.',
    },
    {
      title: 'One place for replies',
      body: 'Everything you sent and every answer stays in your profile, and arrives by email.',
    },
  ],
  steps: [
    'Open Support in your profile.',
    'Describe what happened and what you expected.',
    'Read the reply there or in your email.',
  ],
  open: { page: 'profile', to: '#support', label: 'Open Support' },
});
