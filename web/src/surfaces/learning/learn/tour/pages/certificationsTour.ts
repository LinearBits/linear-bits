import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const CERTIFICATIONS_TOUR: PageTour = {
  surface: 'certifications',
  name: 'Certifications',
  steps: [
    {
      id: 'certifications-progress',
      route: 'certifications',
      anchor: TOUR_ANCHORS.certificationsProgress,
      side: 'left',
      kicker: 'Certifications',
      title: 'Your standing on the ladder',
      body: [
        'Overall progress across the tracks, how many awards you have claimed or can claim now, how many requirements you have met, and the rules version you are measured against.',
        'Each rung of the ladder jumps to its track card.',
      ],
    },
    {
      id: 'certifications-next',
      route: 'certifications',
      anchor: TOUR_ANCHORS.certificationsNext,
      side: 'bottom',
      kicker: 'Up next',
      title: 'The award closest to you',
      body: [
        'This picks the next track you have not claimed, preferring one that is ready to claim, and lists what is left on it, closest requirement first. Each chip takes you to where that requirement is earned: Practice, the course map, or My Learning.',
      ],
    },
    {
      id: 'certifications-tracks',
      route: 'certifications',
      anchor: TOUR_ANCHORS.certificationsTracks,
      side: 'bottom',
      kicker: 'Tracks',
      title: 'One card per rung',
      body: [
        'Each card lists its requirements with your count against the target; an unmet one links to where you earn it.',
        'Meet them all to claim the award from the card’s footer, then open, preview or share the certificate. The tabs filter cards by state.',
      ],
    },
    {
      id: 'certifications-compare',
      route: 'certifications',
      anchor: TOUR_ANCHORS.certificationsCompare,
      side: 'top',
      kicker: 'Side by side',
      title: 'Compare the thresholds',
      body: [
        'One row per requirement: your current count in the You column, then the target each rung sets, with a check where you already clear it.',
      ],
    },
    {
      id: 'certifications-verify',
      route: 'certifications',
      anchor: TOUR_ANCHORS.certificationsVerify,
      side: 'top',
      kicker: 'Verification',
      title: 'Estimated here, checked on claim',
      body: [
        'Standing on this page is estimated on this device. Claiming re-checks the same published rules against evidence stored on the server, and the award is signed.',
        'Its share link opens a public page anyone can check without signing in.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
