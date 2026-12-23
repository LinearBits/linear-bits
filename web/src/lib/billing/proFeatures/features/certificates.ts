import { AwardIcon } from 'lucide-react';
import { quota, sentence } from '../facts';
import { defineProFeature } from '../types';

const CLAIMS = ['verified certificate claim', 'verified certificate claims'] as const;

export const certificates = defineProFeature({
  id: 'certificates',
  group: 'career',
  icon: AwardIcon,
  title: 'Verified certificates',
  tagline: 'Claim a signed award for a track you have finished.',
  entitlement: { kind: 'allowance', meter: 'certificate_claims' },
  free: (facts) => {
    const claims = facts.free('certificate_claims');
    const tracks = 'practice every certification track and see your progress';
    return claims && claims.limit !== 0
      ? `${sentence(quota(claims, CLAIMS, ''))}. You can ${tracks}.`
      : `${sentence(tracks)}.`;
  },
  pro: (facts) =>
    `${sentence(quota(facts.pro('certificate_claims'), CLAIMS, 'verified certificate claims'))}.`,
  details: [
    {
      title: 'Earned from real work',
      body: 'Tracks count solves, courses, streaks, daily challenges and reviews. Every requirement must be met.',
    },
    {
      title: 'Anyone can check it',
      body: 'Each award has a public page that confirms it is yours and still valid.',
    },
  ],
  steps: [
    'Open Certifications and choose a track.',
    'Meet each requirement.',
    'Claim the award and share its link.',
  ],
  meters: ['certificate_claims'],
  open: { page: 'certifications', label: 'Open Certifications' },
  release: ['run_attestation'],
});
