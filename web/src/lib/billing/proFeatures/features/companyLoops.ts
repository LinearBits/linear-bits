import { Building2Icon } from 'lucide-react';
import { defineProFeature } from '../types';

export const companyLoops = defineProFeature({
  id: 'company-loops',
  group: 'practice',
  icon: Building2Icon,
  title: 'Mid & Senior company loops',
  tagline: 'See each interview round, what it tests and where candidates get cut.',
  entitlement: { kind: 'flag', key: 'company_loops' },
  free: 'Junior company loops and basic company counts.',
  pro: 'Mid & Senior company interview loops, exact frequency and recency, and timed Tech Prep drills.',
  details: [
    {
      title: 'Round by round',
      body: 'Each round lists its length, what it tests and tips for that level.',
    },
    {
      title: 'High-cut rounds',
      body: 'Rounds that end many loops are marked, with the reason.',
    },
    {
      title: 'Company frequency',
      body: 'See a 0–100 frequency score and the latest report date for each problem, and sort the library by Most asked.',
    },
    {
      title: 'Tech Prep drills',
      body: 'Timed interview drills, plus every incident answer after the first for each skill.',
    },
  ],
  steps: [
    'Open Practice, choose a company and select Playbook.',
    'Choose the level you are interviewing for.',
    'Select Mark prepared on each round as you finish it.',
  ],
  open: { page: 'plans', to: '?practiceView=companies', label: 'Choose a company' },
  links: [{ page: 'tech', label: 'Open Tech Prep drills' }],
});
