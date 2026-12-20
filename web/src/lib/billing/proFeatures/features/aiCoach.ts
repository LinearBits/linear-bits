import { Sparkles } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

export const aiCoach = defineProFeature({
  id: 'ai-coach',
  group: 'code',
  icon: Sparkles,
  title: 'AI Coach',
  tagline: 'Get a hint, an explanation or a review that fits the problem you are on.',
  entitlement: { kind: 'allowance', meter: 'ai_requests' },
  free: 'Every authored hint, lesson and Python solution, plus your own AI key (BYOK).',
  pro: (facts) =>
    `${sentence(
      quota(
        facts.pro('ai_requests'),
        ['AI Coach request', 'AI Coach requests'],
        'AI Coach help (when enabled)',
      ),
    )}, including AI review of your solution.`,
  details: [
    {
      title: 'Hints before answers',
      body: 'Ask for a nudge, an edge case to try, or why your output was wrong.',
    },
    {
      title: 'Solution review',
      body: 'After a pass, get an interviewer-style read on missed edge cases, cost and a stronger approach.',
    },
    {
      title: 'Saved replies',
      body: 'Coach replies you save are kept in your library under Learning Analytics.',
    },
  ],
  steps: [
    'Open a problem and start on it.',
    'Open the AI Coach and choose the kind of help you want.',
    'Save the replies you want to come back to.',
  ],
  meters: ['ai_requests'],
  open: { page: 'workspace', label: 'Open Problems' },
  links: [{ page: 'analytics', label: 'See saved replies' }],
  release: ['ai_coach'],
  rollout: 'ai_coach_customers',
});
