/** Ready reasons for the console's audited actions. Each says what happened, so the log still reads later. */
export const REFERRAL_DISABLE_REASONS = [
  'Many claims from one email domain in a short time.',
  'The same person claimed the reward from several accounts.',
  'The code was posted on a public coupon site.',
  'The code was shared in paid ads, which the rules do not allow.',
  'The code owner asked us to turn it off.',
  'The code owner’s account is closed or suspended.',
] as const;

export const REFERRAL_RULE_REASONS = [
  'Start of a planned referral campaign.',
  'End of a referral campaign; back to the usual rewards.',
  'Lower rewards to cut abuse of the program.',
  'Higher rewards to test whether more people share.',
  'Tighter limits after a rise in duplicate accounts.',
  'Clearer share message; the rewards stay the same.',
] as const;

export const COMP_NOTES = [
  'Thank you for the detailed bug report. This is on us.',
  'Sorry for the trouble you had. We hope this makes up for some of it.',
  'Thank you for testing new features with us.',
  'Congratulations on winning our community challenge.',
  'Thank you for speaking at our event.',
  'Here is access for your class. Enjoy the course.',
] as const;

export const GRANT_REASONS = [
  'Goodwill after a service problem.',
  'Access was missing after a confirmed payment.',
  'Replaces access removed by mistake.',
  'Reviewer or press access.',
  'Team member testing.',
  'Agreed in a support ticket.',
] as const;

export const CREDIT_REASONS = [
  'Goodwill after a service problem.',
  'Refund for a run that failed.',
  'Correction of a counting error.',
  'Promotion that did not apply at checkout.',
  'Agreed in a support ticket.',
  'Added by mistake; taking it back.',
] as const;

export const GRANT_REVOKE_REASONS = [
  'Granted to the wrong account.',
  'The agreed access period has ended.',
  'The person asked us to remove it.',
  'The payment behind it was refunded.',
  'Replaced by a paid plan.',
  'Used against the terms of service.',
] as const;

export const SCENE_PUBLISH_REASONS = [
  'Reviewed: the art, the story and the rule agree.',
  'New art replaces an unclear picture.',
  'Fixed after a learner report and checked again.',
  'Released with its problem.',
] as const;

export const SCENE_UNPUBLISH_REASONS = [
  'The picture teaches the wrong rule.',
  'The art or text has a mistake that needs a fix.',
  'Learners reported that it is confusing.',
  'A better scene replaces it.',
  'Paused while the problem is rewritten.',
  'There is a question about rights to the art.',
] as const;

export const ROOM_RESET_REASONS = [
  'The custom version is out of date with the problem.',
  'An edit broke the scene; the default works.',
  'The override was only for a test.',
] as const;

export const SCENE_EDIT_REASONS = [
  'Corrected the rule or the wording.',
  'Replaced the art with a clearer picture.',
  'Added alternative text and captions.',
  'First version of this scene.',
  'Changed after a learner report.',
] as const;
