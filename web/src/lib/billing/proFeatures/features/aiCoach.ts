import { SparklesIcon } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

const REQUESTS = ['AI Coach request', 'AI Coach requests'] as const;

export const aiCoach = defineProFeature({
  id: 'ai-coach',
  group: 'code',
  icon: SparklesIcon,
  title: 'AI Coach',
  tagline: 'Get a hint, an explanation or a review that fits the problem you are on.',
  entitlement: { kind: 'allowance', meter: 'ai_requests' },
  free: (facts) => {
    const requests = facts.free('ai_requests');
    const authored = 'every authored hint, lesson and Python solution';
    return requests && requests.limit !== 0
      ? `${sentence(quota(requests, REQUESTS, ''))}, plus ${authored}.`
      : `${sentence(authored)}.`;
  },
  pro: (facts) =>
    `${sentence(
      quota(facts.pro('ai_requests'), REQUESTS, 'AI Coach help (when enabled)'),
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
      body: 'Coach replies save to your account. Reopen them under Saved guidance in the coach.',
    },
  ],
  steps: [
    'Open a problem and start on it.',
    'Open the AI Coach and choose the kind of help you want.',
    'Reopen past replies under Saved guidance, or save one to My Scratch.',
  ],
  meters: ['ai_requests'],
  open: { page: 'workspace', label: 'Open Problems' },
  links: [{ page: 'analytics', label: 'See recent coach replies' }],
  release: ['ai_coach'],
  rollout: 'ai_coach_customers',
});
