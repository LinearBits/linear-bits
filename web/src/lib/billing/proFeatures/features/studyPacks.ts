import { Printer } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

export const studyPacks = defineProFeature({
  id: 'study-packs',
  group: 'practice',
  icon: Printer,
  title: 'Printable study packs',
  tagline: 'Turn a practice plan into paper, or a PDF to read offline.',
  entitlement: { kind: 'flag', key: 'printable_packs' },
  free: 'The same plans and problems on screen.',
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
      title: 'The whole plan in one document',
      body: 'Each step prints with its statement, approach and complexity.',
    },
    {
      title: 'Made for paper',
      body: 'Packs use a light page layout with no app controls on it.',
    },
  ],
  steps: [
    'Open your sessions in Practice and choose a plan.',
    'Choose Print, then wait for the preview.',
    'Print it, or save it as a PDF from the print window.',
  ],
  meters: ['printable_pack_exports'],
  open: { page: 'plans', to: '?practiceView=sessions', label: 'Open sessions' },
});
