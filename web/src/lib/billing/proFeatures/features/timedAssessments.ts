import { TimerIcon } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

export const timedAssessments = defineProFeature({
  id: 'timed-assessments',
  group: 'practice',
  icon: TimerIcon,
  title: 'Timed assessments',
  tagline: 'Sit a multi-problem mock on one clock, scored by the judge.',
  entitlement: { kind: 'flag', key: 'timed_assessments' },
  free: 'Untimed practice on every problem.',
  pro: (facts) =>
    `${sentence(
      quota(
        facts.pro('timed_assessment_starts'),
        ['timed assessment', 'timed assessments'],
        'timed assessments',
      ),
    )}, drawn from your practice plans.`,
  details: [
    {
      title: 'One clock for the whole set',
      body: 'You decide how to split the time between problems, as you would in a real round.',
    },
    {
      title: 'Only problems that can be graded',
      body: 'Each problem has runnable tests, so your score reflects your code.',
    },
    {
      title: 'Results after you submit',
      body: 'Your score, time per problem and topics to review appear when you submit or time runs out.',
    },
  ],
  steps: [
    'Open Practice and choose Sessions.',
    'In Practice tools, choose a practice set and select Start mock.',
    'Submit, then review each problem you missed.',
  ],
  meters: ['timed_assessment_starts'],
  open: { page: 'plans', to: '?practiceView=sessions', label: 'Open sessions' },
  release: ['code_runner'],
});
