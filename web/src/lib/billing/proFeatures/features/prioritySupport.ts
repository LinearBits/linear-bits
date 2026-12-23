import { LifeBuoyIcon } from 'lucide-react';
import { defineProFeature } from '../types';

export const prioritySupport = defineProFeature({
  id: 'priority-support',
  group: 'career',
  icon: LifeBuoyIcon,
  title: 'Priority support',
  tagline: 'Your requests to the team are filed as high priority.',
  entitlement: { kind: 'flag', key: 'priority_support' },
  free: 'Support by message, with replies in your profile and by email.',
  pro: 'The same support, with new requests filed as high priority.',
  details: [
    {
      title: 'Marked high priority',
      body: 'New requests you send on Pro are filed as high priority. It is not a promised reply time.',
    },
    {
      title: 'One place for replies',
      body: 'Everything stays in your profile. Replies and status updates also arrive by email.',
    },
  ],
  steps: [
    'Open Support in your profile.',
    'Describe what happened and what you expected.',
    'Read the reply there or in your email.',
  ],
  open: { page: 'profile', to: '#support', label: 'Open Support' },
});
