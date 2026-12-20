import { Snowflake } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

const FREEZES = ['streak freeze', 'streak freezes'] as const;

export const streakFreezes = defineProFeature({
  id: 'streak-freezes',
  group: 'progress',
  icon: Snowflake,
  title: 'Streak freezes',
  tagline: 'Keep your streak when you miss a day.',
  entitlement: { kind: 'allowance', meter: 'streak_freezes' },
  free: (facts) =>
    `${sentence(quota(facts.free('streak_freezes'), FREEZES, 'No streak freezes'))}.`,
  pro: (facts) =>
    `${sentence(quota(facts.pro('streak_freezes'), FREEZES, 'More streak freezes'))}.`,
  details: [
    {
      title: 'Covers a missed day',
      body: 'Use a freeze on the day you missed and your streak carries on from there.',
    },
    {
      title: 'Refills each month',
      body: 'Your allowance resets monthly. Unused freezes do not carry over.',
    },
  ],
  steps: [
    'Open My Learning and find your streak.',
    'Choose the freeze next to it.',
    'Study the next day to keep the streak going.',
  ],
  open: { page: 'learn', label: 'Open My Learning' },
  links: [{ page: 'analytics', label: 'See your streak in analytics' }],
});
