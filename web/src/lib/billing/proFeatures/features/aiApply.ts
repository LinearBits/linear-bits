import { Briefcase } from 'lucide-react';
import { defineProFeature } from '../types';

export const aiApply = defineProFeature({
  id: 'ai-apply',
  group: 'career',
  icon: Briefcase,
  title: 'AI Apply',
  tagline: 'Pick the jobs. AI Apply fills in each application for you to review.',
  entitlement: { kind: 'flag', key: 'auto_apply' },
  free: 'Job search, the manual Apply Kit and application tracking.',
  pro: 'Managed AI Apply: each application is filled in, then submitted after you review it.',
  details: [
    {
      title: 'You stay in control',
      body: 'You choose every job, and nothing is sent until you have reviewed it.',
    },
    {
      title: 'Two ways to apply',
      body: 'Applications go through the Chrome runner or by email.',
    },
    {
      title: 'Tracked for you',
      body: 'Each application lands in your pipeline with its status.',
    },
  ],
  steps: [
    'Open Jobs and search for roles.',
    'Choose the jobs you want to apply to.',
    'Review each filled application, then submit it.',
  ],
  open: { page: 'jobs', to: '/search', label: 'Open Jobs' },
  rollout: 'jobs_customers',
});
