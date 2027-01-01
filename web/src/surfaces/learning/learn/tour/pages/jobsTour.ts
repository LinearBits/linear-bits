import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const JOBS_TOUR: PageTour = {
  surface: 'jobs',
  name: 'Jobs',
  steps: [
    {
      id: 'jobs-nav',
      route: 'jobs',
      anchor: TOUR_ANCHORS.jobsNav,
      side: 'bottom',
      kicker: 'Jobs Studio',
      title: 'Find your way around',
      body: [
        'Choose Home, Pipeline, Find jobs, Apply Kit or Hiring from the navigation menu. Use the tabs below the header to move between pages in an area. Open the gear menu in the header for Jobs settings.',
      ],
    },
    {
      id: 'jobs-next',
      route: 'jobs',
      anchor: TOUR_ANCHORS.jobsNext,
      side: 'bottom',
      kicker: 'Next best actions',
      title: 'Up to three things to do now',
      body: [
        'Picked from your tracker, interviews, inbox and résumé, such as an interview to prepare for or a reply that is due.',
      ],
    },
    {
      id: 'jobs-cards',
      route: 'jobs',
      anchor: TOUR_ANCHORS.jobsCards,
      side: 'top',
      kicker: 'At a glance',
      title: 'Follow-ups and pipeline',
      body: [
        'Who to chase today, and where every application stands. Job Companion adds the jobs you open in Chrome.',
      ],
    },
    {
      id: 'jobs-section',
      route: 'jobs',
      anchor: TOUR_ANCHORS.jobsSection,
      side: 'bottom',
      kicker: 'This page',
      title: 'Every page has its own bar',
      body: ['The page’s title, views and actions sit on one bar like this one.'],
    },
    {
      id: 'jobs-prefs',
      route: 'jobs',
      anchor: TOUR_ANCHORS.jobsPrefs,
      side: 'right',
      kicker: 'Settings',
      title: 'Jobs settings, one gear away',
      body: [
        'The gear menu opens Jobs settings: AI keys, notifications, your apply inbox and your data. It also has the Companion, row density and keyboard shortcuts.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
