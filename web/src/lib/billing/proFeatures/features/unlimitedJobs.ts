import { ListPlusIcon } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

const JOBS = ['job', 'jobs'] as const;

export const unlimitedJobs = defineProFeature({
  id: 'unlimited-jobs',
  group: 'career',
  icon: ListPlusIcon,
  title: 'Unlimited jobs',
  tagline: 'Add, follow and apply to as many jobs as you want each day.',
  entitlement: { kind: 'allowance', meter: 'tracked_jobs' },
  free: (facts) =>
    `Add or apply to ${quota(facts.free('tracked_jobs'), JOBS, 'a set number of jobs a day')}.`,
  pro: (facts) =>
    `${sentence(quota(facts.pro('tracked_jobs'), JOBS, 'more jobs a day'))} in your pipeline.`,
  details: [
    {
      title: 'One count everywhere',
      body: 'Jobs you add on the website and with Job Companion share one count. A job counts once a day, so adding it and applying the same day is one job.',
    },
    {
      title: 'Your pipeline stays yours',
      body: 'Jobs you already added stay in your pipeline. You can edit them and move them through interviews and offers on any plan.',
    },
  ],
  steps: [
    'Open Jobs and search for roles, or paste a link to any job.',
    'Save the ones you want to follow, or mark them applied.',
    'Keep going. Pro has no daily stop.',
  ],
  open: { page: 'jobs', to: '/search', label: 'Open Jobs' },
  rollout: 'jobs_customers',
});
