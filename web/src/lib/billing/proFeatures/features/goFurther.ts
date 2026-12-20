import { Gauge } from 'lucide-react';
import { defineProFeature } from '../types';

export const goFurther = defineProFeature({
  id: 'go-further',
  group: 'code',
  icon: Gauge,
  title: 'Go further',
  tagline: 'Answer the follow-up an interviewer would ask, then measure how your code scales.',
  entitlement: { kind: 'flag', key: 'code_execution' },
  free: 'The follow-up questions, the complexity estimate and the post-solve checklist.',
  pro: 'Check my twist on follow-ups, and Performance Lab on your own solution.',
  details: [
    {
      title: 'Check my twist',
      body: 'Edit your solution for the follow-up and run it against cases written for that change.',
    },
    {
      title: 'Performance Lab',
      body: 'Time your Java, Python, JavaScript or TypeScript solution on growing inputs and see the growth curve it fits.',
    },
  ],
  steps: [
    'Pass every case on a problem.',
    'Open Go further under your result.',
    'Pick a follow-up, or run Performance Lab.',
  ],
  meters: ['sandbox_runs'],
  open: { page: 'workspace', label: 'Open Problems' },
});
