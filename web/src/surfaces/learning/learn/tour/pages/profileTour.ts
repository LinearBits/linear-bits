import type { PageTour } from '../tourScript';
import { TOUR_ANCHORS } from '../tourAnchors';

export const PROFILE_TOUR: PageTour = {
  surface: 'profile',
  name: 'Profile',
  steps: [
    {
      id: 'profile-sections',
      route: 'profile',
      anchor: TOUR_ANCHORS.profileSections,
      side: 'right',
      kicker: 'Profile',
      title: 'Every setting has its tab',
      body: [
        'Account, notifications, billing, support and the rest each get one tab. A tab only shows when its feature is open to your account.',
        'Support is also where you export your data or close your account.',
      ],
    },
    {
      id: 'profile-identity',
      route: 'profile',
      anchor: TOUR_ANCHORS.profileIdentity,
      side: 'bottom',
      kicker: 'Account',
      title: 'Your name and character',
      body: [
        'The pencil renames you; clicking the character picks a different one as your picture. Your level, total XP and when you joined sit underneath.',
      ],
    },
    {
      id: 'profile-momentum',
      route: 'profile',
      anchor: TOUR_ANCHORS.profileMomentum,
      side: 'bottom',
      kicker: 'Learning momentum',
      title: 'XP to your next level',
      body: [
        'How far you are into the current level and how much XP the next one needs. Continue practicing switches to the Interview toolkit tab.',
      ],
    },
    {
      id: 'profile-sign-out',
      route: 'profile',
      anchor: TOUR_ANCHORS.profileSignOut,
      side: 'right',
      kicker: 'Leaving',
      title: 'Sign out without losing work',
      body: [
        'Signing out sends this browser’s unsynced changes first. If that fails you are told, and can sign out anyway — whatever did not land is sent the next time you sign in.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
