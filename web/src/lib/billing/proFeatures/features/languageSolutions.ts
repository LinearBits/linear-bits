import { LanguagesIcon } from 'lucide-react';
import { defineProFeature } from '../types';

export const languageSolutions = defineProFeature({
  id: 'language-solutions',
  group: 'code',
  icon: LanguagesIcon,
  title: 'Go & Java solutions',
  tagline: 'Read and replay each reference solution in the language you interview in.',
  entitlement: { kind: 'flag', key: 'extra_solutions' },
  free: 'Every Python reference solution.',
  pro: 'Go and Java reference solutions, plus TypeScript on a few core algorithms, with Type-along in each language.',
  details: [
    {
      title: 'The same approach in each language',
      body: 'Switch language without losing your place, so you compare syntax and not strategy.',
    },
    {
      title: 'Type-along',
      body: 'Type the solution back line by line in the language you picked.',
    },
  ],
  steps: [
    'Open a problem and go to its solution.',
    'Switch the language at the top of the code.',
    'Use Type-along until you can write it unaided.',
  ],
  open: { page: 'workspace', label: 'Open Problems' },
});
