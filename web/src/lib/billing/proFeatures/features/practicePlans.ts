import { ClipboardList } from 'lucide-react';
import { defineProFeature } from '../types';

export const practicePlans = defineProFeature({
  id: 'practice-plans',
  group: 'practice',
  icon: ClipboardList,
  title: 'Practice plans',
  tagline: 'Follow a curated plan, or build a session around the time you have.',
  entitlement: { kind: 'flag', key: 'plans' },
  free: 'The Free Practice Plan and Junior company playbooks.',
  pro: 'Every curated plan, company problem sets, saved plans and the session builder.',
  details: [
    {
      title: 'Curated plans',
      body: 'Work through problems in an order that builds one pattern on the last.',
    },
    {
      title: 'Company sets',
      body: 'Practice the problems asked at the company you are interviewing with.',
    },
    {
      title: 'Session builder',
      body: 'Choose topics, difficulty and length, then save the result as your own plan.',
    },
  ],
  steps: [
    'Open Practice and pick a plan or a company.',
    'Start the plan and solve each step in order.',
    'Come back to the plan to pick up where you stopped.',
  ],
  open: { page: 'plans', label: 'Open Practice' },
});
