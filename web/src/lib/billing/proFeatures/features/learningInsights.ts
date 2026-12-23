import { ChartNoAxesCombinedIcon } from 'lucide-react';
import { defineProFeature } from '../types';

export const learningInsights = defineProFeature({
  id: 'learning-insights',
  group: 'progress',
  icon: ChartNoAxesCombinedIcon,
  title: 'Mistake Journal & insights',
  tagline: 'Record why an attempt failed, and review it before it happens again.',
  entitlement: { kind: 'flag', key: 'personalization' },
  free: 'Your streak, weekly goal and solved counts in Learning Analytics.',
  pro: 'Mistake Journal, mastery calibration and ML insights, saved to your account.',
  details: [
    {
      title: 'Root causes',
      body: 'Tag each mistake as an edge case, a complexity slip, a logic bug or a pattern mismatch.',
    },
    {
      title: 'Spaced reviews',
      body: 'Each entry returns on a schedule until you mark it resolved.',
    },
    {
      title: 'What to practice next',
      body: 'Insights use your history to point at the patterns that need work.',
    },
  ],
  steps: [
    'Log a mistake on My Learning after a failed attempt or a mock.',
    'Write the takeaway in your own words.',
    'Clear the entries that are due each time you study.',
  ],
  open: { page: 'learn', label: 'Open My Learning' },
  links: [{ page: 'analytics', label: 'See insights in analytics' }],
});
