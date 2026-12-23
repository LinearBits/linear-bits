import { SnowflakeIcon } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

const FREEZES = ['streak freeze', 'streak freezes'] as const;

export const streakFreezes = defineProFeature({
  id: 'streak-freezes',
  group: 'progress',
  icon: SnowflakeIcon,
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
      body: 'Spend a freeze on a day you missed, up to 14 days back, and your streak carries on.',
    },
    {
      title: 'Refills each month',
      body: 'Your allowance resets monthly. Unused freezes do not carry over.',
    },
  ],
  steps: [
    'Open Learning Analytics and find Streak Freeze Shield.',
    'Pick the day you missed and choose Activate Shield.',
    'Study today to keep the streak going.',
  ],
  open: { page: 'analytics', label: 'Open Learning Analytics' },
});
