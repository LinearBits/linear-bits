import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const PRACTICE_TOUR: PageTour = {
  surface: 'plans',
  name: 'Practice',
  steps: [
    {
      id: 'practice-header',
      route: 'plans',
      anchor: TOUR_ANCHORS.practiceHeader,
      side: 'bottom',
      kicker: 'Practice',
      title: 'Choose what to practice',
      body: [
        'Start with a company, pick a curated problem set, or build a session around the time you have.',
      ],
    },
    {
      id: 'practice-companies',
      route: 'plans',
      anchor: TOUR_ANCHORS.practiceCompanies,
      side: 'bottom',
      kicker: 'Companies',
      title: 'Pick a company to see its problems',
      body: [
        'With Pro, open a reported interview problem directly, or create a plan for the whole set.',
        'Open the playbook to see what to expect in each interview round. Junior playbooks are free.',
      ],
    },
    {
      id: 'practice-sets',
      route: 'plans',
      anchor: TOUR_ANCHORS.practiceSets,
      side: 'bottom',
      kicker: 'Problem sets',
      title: 'Start with a ready-made set',
      body: [
        'Free Practice is open to everyone. With Pro, choose a curated set by topic, difficulty and estimated time.',
      ],
    },
    {
      id: 'practice-session',
      route: 'plans',
      anchor: TOUR_ANCHORS.practiceSession,
      side: 'bottom',
      kicker: 'Sessions',
      title: 'Build a session or resume a plan',
      body: [
        'Choose how long to practice and which topics to focus on. You can also resume saved sessions or try a timed assessment. Sessions and assessments come with Pro.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
