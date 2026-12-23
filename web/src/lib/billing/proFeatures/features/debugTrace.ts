import { BugIcon } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

export const debugTrace = defineProFeature({
  id: 'debug-trace',
  group: 'code',
  icon: BugIcon,
  title: 'Debug Trace',
  tagline: 'Step through your own code line by line and watch each value change.',
  entitlement: { kind: 'flag', key: 'debug_trace' },
  free: 'Run results with expected and actual output for each case.',
  pro: (facts) =>
    `${sentence(
      quota(facts.pro('debug_traces'), ['hosted trace', 'hosted traces'], 'hosted debug traces'),
    )}.`,
  details: [
    {
      title: 'Move in both directions',
      body: 'Step forward, step back, scrub the timeline, or play it at half speed up to four times speed.',
    },
    {
      title: 'Follow one line',
      body: 'Filter the trace to every visit of a single line to see how its values change.',
    },
    {
      title: 'Trace any case',
      body: 'Record a sample case or the custom input that breaks your solution.',
    },
  ],
  steps: [
    'Open a problem and write or paste your solution.',
    'Open the menu next to Run, choose Debug, pick a test case and choose Record trace.',
    'Step through the recording with the arrow keys or the scrubber.',
  ],
  meters: ['debug_traces'],
  open: { page: 'workspace', label: 'Open Problems' },
  release: ['debug_trace', 'code_runner'],
});
