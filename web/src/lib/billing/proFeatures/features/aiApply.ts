import { BriefcaseIcon } from 'lucide-react';
import { defineProFeature } from '../types';

export const aiApply = defineProFeature({
  id: 'ai-apply',
  group: 'career',
  icon: BriefcaseIcon,
  title: 'AI Apply',
  tagline: 'Pick the jobs. AI Apply fills in and submits each application.',
  entitlement: { kind: 'flag', key: 'auto_apply' },
  free: 'Job search, the manual Apply Kit and application tracking.',
  pro: 'Managed AI Apply: it fills in and submits applications for the jobs you pick, from your monthly application credits.',
  details: [
    {
      title: 'You stay in control',
      body: 'You choose every job. By default AI Apply stops before Submit when AI wrote an answer or your cover letter, and waits for your approval. Other applications are sent without stopping.',
    },
    {
      title: 'Two ways to apply',
      body: 'Applications go by email, or through the Job Companion Chrome extension for job sites.',
    },
    {
      title: 'Tracked for you',
      body: 'Each application lands in your pipeline with its status.',
    },
  ],
  steps: [
    'Open Jobs and search for roles.',
    'Choose AI Apply on each job you want.',
    'Approve any answers AI wrote. AI Apply then submits the application.',
  ],
  open: { page: 'jobs', to: '/search', label: 'Open Jobs' },
  release: ['jobs_ai_apply'],
  rollout: 'jobs_customers',
});
