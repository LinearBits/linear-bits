import { GaugeIcon } from 'lucide-react';
import { defineProFeature } from '../types';

export const goFurther = defineProFeature({
  id: 'go-further',
  group: 'code',
  icon: GaugeIcon,
  title: 'Go further',
  tagline: 'Answer the follow-up an interviewer would ask, then measure how your code scales.',
  entitlement: { kind: 'flag', key: 'code_execution' },
  free: 'The follow-up questions, the complexity estimate and the post-solve checklist. Check my twist and Performance Lab each spend a hosted run.',
  pro: 'More hosted runs for Check my twist and Performance Lab.',
  details: [
    {
      title: 'Check my twist',
      body: 'Edit your solution for the follow-up and run it against cases written for that change.',
    },
    {
      title: 'Performance Lab',
      body: 'Time your Java, Python, JavaScript or TypeScript solution on growing inputs and see the growth curve it fits. It works on problems with a single function.',
    },
  ],
  steps: [
    'Pass every case on a problem.',
    'Open Go further under your result.',
    'Choose Interviewer follow-ups or Measure growth.',
  ],
  freeMeter: 'sandbox_runs',
  meters: ['sandbox_runs'],
  open: { page: 'workspace', label: 'Open Problems' },
  release: ['code_runner'],
});
