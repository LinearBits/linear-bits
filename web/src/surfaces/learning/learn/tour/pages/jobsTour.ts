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
      title: 'Jobs beside the rail',
      body: [
        "Your Jobs workspaces sit in the LinearBits rail on the left; beside it this bar keeps the open workspace's pages, your role search, Jump, credits, notifications and the gear menu. On a phone, or with the rail hidden, the bar lists every page: Home and Market, Pipeline, AI Apply, Résumés and Writing Kit. Alt+J (⌥J on a Mac) jumps anywhere, and ? lists every shortcut.",
      ],
    },
    {
      id: 'jobs-search',
      route: 'jobs',
      anchor: TOUR_ANCHORS.jobsSearch,
      side: 'bottom',
      kicker: 'Home',
      title: 'Start a search here',
      body: [
        'Type a role, stack or company, add a US city or state, or switch on Remote. Search opens Find jobs with those filters already set; Companies, next to it, lists every employer that is hiring.',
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
        'Picked from your tracker, saved searches, interviews, inbox and résumé: an interview to prepare for, a reply that is due, new matches for a saved search.',
      ],
    },
    {
      id: 'jobs-cards',
      route: 'jobs',
      anchor: TOUR_ANCHORS.jobsCards,
      side: 'top',
      kicker: 'At a glance',
      title: 'Tracker, alerts, interviews, résumé',
      body: [
        'Where your applications stand, new matches for saved searches, the interviews coming up, and your résumé with its top matches. Each card links to its full page.',
      ],
    },
    {
      id: 'jobs-section',
      route: 'jobs',
      anchor: TOUR_ANCHORS.jobsSection,
      side: 'bottom',
      kicker: 'This page',
      title: 'Every page has its own bar',
      body: [
        'Each Jobs page opens on one bar like this: its title, live counts you can click to filter, its views — on Find jobs, the search itself — and the page’s own actions at the end.',
      ],
    },
    {
      id: 'jobs-prefs',
      route: 'jobs',
      anchor: TOUR_ANCHORS.jobsPrefs,
      side: 'right',
      kicker: 'Settings',
      title: 'Jobs settings, one gear away',
      body: [
        'The gear menu opens Jobs settings — AI keys, notifications, your apply inbox, Telegram, connected assistants and your data — and holds the browser Companion, the right dock, density and keyboard shortcuts. Board defaults and your plan live in Profile with the rest of your account.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
