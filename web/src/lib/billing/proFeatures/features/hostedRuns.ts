import { PlayIcon } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

const RUNS = ['hosted run', 'hosted runs'] as const;

export const hostedRuns = defineProFeature({
  id: 'hosted-runs',
  group: 'code',
  icon: PlayIcon,
  title: 'Hosted runs',
  tagline: 'Run your code on the hosted judge and save verified results.',
  entitlement: { kind: 'flag', key: 'code_execution' },
  free: (facts) => {
    const runs = facts.free('sandbox_runs');
    return runs && runs.limit !== 0
      ? `Browser-local runs where supported, plus ${quota(runs, RUNS, '')} on the hosted runner.`
      : 'Browser-local runs where supported.';
  },
  pro: (facts) =>
    `${sentence(quota(facts.pro('sandbox_runs'), RUNS, 'hosted runs'))}, with verified submissions.`,
  details: [
    {
      title: 'Go, Python and Java',
      body: 'These run on the hosted judge. JavaScript runs in your browser in My Scratch on any plan.',
    },
    {
      title: 'Verified submissions',
      body: 'Submit against the full judge. A pass is recorded as verified on supported problems.',
    },
    {
      title: 'Your own inputs',
      body: 'Run the sample cases or type a custom one, then compare expected and actual output.',
    },
  ],
  steps: [
    'Open a problem and write your solution in the code stage.',
    'Run the sample cases to check your output.',
    'Submit to verify it against the full judge.',
  ],
  freeMeter: 'sandbox_runs',
  meters: ['sandbox_runs'],
  open: { page: 'workspace', label: 'Open Problems' },
  release: ['code_runner'],
});
