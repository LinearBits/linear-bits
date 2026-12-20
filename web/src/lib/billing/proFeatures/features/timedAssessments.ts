import { Timer } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

export const timedAssessments = defineProFeature({
  id: 'timed-assessments',
  group: 'practice',
  icon: Timer,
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
      body: 'Each problem has a full test suite, so your score reflects your code.',
    },
    {
      title: 'Review after you submit',
      body: 'Solutions and explanations stay closed until the assessment ends.',
    },
  ],
  steps: [
    'Open Practice and choose Custom sessions.',
    'Start a timed assessment from a plan.',
    'Submit, then review each problem you missed.',
  ],
  meters: ['timed_assessment_starts'],
  open: { page: 'plans', to: '?practiceView=sessions', label: 'Open sessions' },
});
