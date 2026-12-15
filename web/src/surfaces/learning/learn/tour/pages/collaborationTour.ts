import type { PageTour } from '../tourScript';
import { TOUR_ANCHORS } from '../tourAnchors';

export const COLLABORATION_TOUR: PageTour = {
  surface: 'interviews',
  name: 'Collaboration',
  steps: [
    {
      id: 'collaboration-create',
      route: 'interviews',
      anchor: TOUR_ANCHORS.collaborationCreate,
      side: 'bottom',
      kicker: 'Collaboration',
      title: 'Start a board here',
      body: [
        'Name a board and press Create board, or tap a suggested topic to make one in a click. The new board opens straight away.',
        'Boards are shared with classmates, so they need an account. Signed out, this row is a sign-in button instead.',
      ],
    },
    {
      id: 'collaboration-launch',
      route: 'interviews',
      anchor: TOUR_ANCHORS.collaborationLaunch,
      side: 'bottom',
      kicker: 'Jump straight in',
      title: 'Open the board or its tools',
      body: [
        'Open collaboration board goes to the one shared canvas — solo work, live rooms and interviews all happen on it. Session tools opens its toolkit: planning poker, polls, a timer, a retro and more.',
      ],
    },
    {
      id: 'collaboration-schedule',
      route: 'interviews',
      anchor: TOUR_ANCHORS.collaborationSchedule,
      side: 'bottom',
      kicker: 'Plan and rehearse',
      title: 'Schedule or practice',
      body: [
        'Schedule opens scheduling: the availability you share for interviews and the sessions booked against it. Practice starts a solo practice interview on the board, with a debrief at the end.',
      ],
    },
    {
      id: 'collaboration-filters',
      route: 'interviews',
      anchor: TOUR_ANCHORS.collaborationFilters,
      side: 'bottom',
      kicker: 'Your rooms',
      title: 'Find any room again',
      body: [
        'Every board and interview room you have is listed below. Narrow it to study boards or interviews, filter by status, or search by board, candidate or role.',
        'Archived rooms leave the working list but stay readable, and can be restored any time.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
