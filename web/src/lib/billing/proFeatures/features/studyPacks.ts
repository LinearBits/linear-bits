import { PrinterIcon } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

export const studyPacks = defineProFeature({
  id: 'study-packs',
  group: 'practice',
  icon: PrinterIcon,
  title: 'Printable study packs',
  tagline: 'Turn a practice plan into paper, or a PDF to read offline.',
  entitlement: { kind: 'flag', key: 'printable_packs' },
  free: 'The Free Practice Plan and every problem on screen.',
  pro: (facts) =>
    `${sentence(
      quota(
        facts.pro('printable_pack_exports'),
        ['study pack', 'study packs'],
        'printable study packs',
      ),
    )}, to print or save as PDF.`,
  details: [
    {
      title: 'Three packs for each plan',
      body: 'A study plan with checkboxes, problem sheets with room to work, and a cheat sheet with patterns, complexity and code.',
    },
    {
      title: 'Made for paper',
      body: 'Packs use a light page layout with no app controls on it.',
    },
  ],
  steps: [
    'Open your sessions in Practice and choose a plan.',
    'Choose Study plan, Problems or Cheat sheet.',
    'Choose Print / Save as PDF.',
  ],
  meters: ['printable_pack_exports'],
  open: { page: 'plans', to: '?practiceView=sessions', label: 'Open sessions' },
});
