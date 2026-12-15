/**
 * `data-tour` anchors for the Profile page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `profile.<part>`.
 */
export const PROFILE_TOUR_ANCHORS = {
  /** ProfilePage — the section tablist (Account, Interview toolkit, Billing, Support…). */
  profileSections: 'profile.sections',
  /** IdentityCard — avatar, display name, level, XP and member-since; Account tab only. */
  profileIdentity: 'profile.identity',
  /** IdentityCard — the Learning momentum panel: XP to next level; Account tab only. */
  profileMomentum: 'profile.momentum',
  /** ProfilePage — the Sign out control under the section menu. */
  profileSignOut: 'profile.signOut',
} as const;
