import { Building2 } from 'lucide-react';
import { defineProFeature } from '../types';

export const companyLoops = defineProFeature({
  id: 'company-loops',
  group: 'practice',
  icon: Building2,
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
      title: 'Exact company data',
      body: 'Sort problems by how often and how recently a company asks them.',
    },
    {
      title: 'Tech Prep drills',
      body: 'Timed interview drills and incident answers beyond the first for each skill.',
    },
  ],
  steps: [
    'Open Practice and choose a company.',
    'Set the level you are interviewing for.',
    'Mark rounds done as you prepare for them.',
  ],
  open: { page: 'plans', label: 'Choose a company' },
  links: [{ page: 'tech', label: 'Open Tech Prep drills' }],
});
